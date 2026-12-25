import prisma from "../../config/prisma";
import { generateRequirementMatches } from "../matching/matching.service";
import { releaseWorkerAvailabilityIfIdle } from "../matching/assignment.service";
import { customerWorkerSelect } from "../worker/worker.public";
import {
  assertRequirementOwner,
  getRequirementActor,
} from "./requirement.access";
import type {
  CreateRequirementInput,
  UpdateRequirementInput,
} from "./requirement.validation";
import { createRequirementSchema } from "./requirement.validation";
import { recordRequirementActivity } from "../audit/activity-log.service";

const REGULAR_EMPLOYMENT_TYPES = new Set([
  "PERMANENT",
  "CONTRACT",
  "TEMPORARY",
  "FULL_TIME",
  "PART_TIME",
]);

const BULK_EMPLOYMENT_TYPES = new Set([
  "PERMANENT",
  "CONTRACT",
  "TEMPORARY",
]);

const CUSTOMER_VISIBLE_CANDIDATE_STATUSES = new Set([
  "PRIMARY",
  "BACKUP",
  "CUSTOMER_ACCEPTED",
  "FINAL_CONFIRMED",
  "ASSIGNED",
  "JOINED",
  "ACTIVE_DUTY",
  "COMPLETED",
]);

const filterCustomerRequirementCandidates = <T extends { candidates: Array<{ status: string }>; replacementRequests?: unknown[] }>(requirement: T) => {
  const replacementRequests = requirement.replacementRequests?.map((request) => {
    const { reason: _reason, requestedBy: _requestedBy, ...customerSafeRequest } = request as Record<string, unknown>;
    return customerSafeRequest;
  });
  return {
    ...requirement,
    candidates: requirement.candidates.filter((candidate) => CUSTOMER_VISIBLE_CANDIDATE_STATUSES.has(candidate.status)),
    ...(replacementRequests ? { replacementRequests } : {}),
  };
};

const assertBulkRequirement = (requirement: {
  requiredWorkerCount: number;
  assignmentMode: string;
  employmentTypes: string[];
  shiftTiming?: string | null;
  city: string;
  joiningDate: string;
  preferredWorkerProfileId?: string | null;
}) => {
  if (!Number.isInteger(requirement.requiredWorkerCount) || requirement.requiredWorkerCount <= 1) {
    throw new Error("Bulk Manpower requires at least two workers");
  }
  if (requirement.assignmentMode !== "BULK_WORKFORCE") {
    throw new Error("Bulk Manpower must use the bulk workforce assignment pool");
  }
  if (requirement.employmentTypes.length !== 1 || !BULK_EMPLOYMENT_TYPES.has(requirement.employmentTypes[0])) {
    throw new Error("Choose one valid Bulk Manpower employment arrangement");
  }
  if (!requirement.shiftTiming) throw new Error("Choose the common shift for all workers");
  if (requirement.city.trim().length < 2) throw new Error("Enter a valid work city");
  if (requirement.preferredWorkerProfileId) {
    throw new Error("Bulk Manpower uses the shared matching pool, not a preferred single worker");
  }
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(requirement.joiningDate);
  if (!dateMatch) throw new Error("Enter a valid joining date");
  const [, year, month, day] = dateMatch;
  const joiningDate = new Date(0);
  joiningDate.setUTCHours(0, 0, 0, 0);
  joiningDate.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  if (joiningDate.toISOString().slice(0, 10) !== requirement.joiningDate) {
    throw new Error("Enter a valid joining date");
  }
};

const requirementInclude = {
  category: true,
  subCategory: true,
  customer: { select: { id: true, name: true, phone: true } },

  candidates: {
    select: {
      id: true,
      requirementId: true,
      workerProfileId: true,
      status: true,
      matchScore: true,
      matchReason: true,
      rank: true,
      offeredAt: true,
      acceptedAt: true,
      assignedAt: true,
      notifiedAt: true,
      interestedAt: true,
      availabilityConfirmedAt: true,
      shortlistedAt: true,
      customerAcceptedAt: true,
      finalConfirmedAt: true,
      joinedAt: true,
      startedAt: true,
      completedAt: true,
      createdAt: true,
      updatedAt: true,

      workerProfile: {
        select: customerWorkerSelect,
      },
    },

    orderBy: {
      rank: "asc" as const,
    },
  },

  replacementRequests: {
    orderBy: { createdAt: "desc" as const },
    include: {
      currentAssignmentCandidate: {
        select: {
          id: true,
          workerProfile: {
            select: { id: true, user: { select: { name: true } } },
          },
        },
      },
      replacementCandidate: {
        select: {
          id: true,
          status: true,
          workerProfile: {
            select: { id: true, user: { select: { name: true } } },
          },
        },
      },
      requestedBy: { select: { id: true, name: true, role: true } },
    },
  },
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Helpers                                                                    */
/* ────────────────────────────────────────────────────────────────────────── */

const validatePreferredWorker = async (
  preferredWorkerProfileId: string,
  subCategoryId: string,
  partnerId?: string | null
) => {
  const worker = await prisma.workerProfile.findUnique({
    where: {
      id: preferredWorkerProfileId,
    },

    include: {
      skills: true,
    },
  });

  if (!worker) {
    throw new Error("Preferred worker not found");
  }

  if (!worker.isVerified) {
    throw new Error("Preferred worker is not verified");
  }

  if (worker.isSuspended) {
    throw new Error("Preferred worker is suspended");
  }

  if (partnerId && worker.partnerId !== partnerId) {
    throw new Error("Partner requirements can only select workers in the Partner's workforce");
  }

  const hasSkill = worker.skills.some(
    (skill) => skill.subCategoryId === subCategoryId
  );

  if (!hasSkill) {
    throw new Error(
      "Preferred worker does not offer this work type"
    );
  }

  return worker;
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Create Requirement                                                         */
/* ────────────────────────────────────────────────────────────────────────── */

export const createRequirement = async (
  userId: string,
  data: CreateRequirementInput
) => {
  const businessModel = data.businessModel ?? "REGULAR_EMPLOYMENT";
  if (businessModel === "REGULAR_EMPLOYMENT") {
    if (data.requiredWorkerCount !== undefined && data.requiredWorkerCount !== 1) {
      throw new Error("Regular Employment requirements must request one worker");
    }
    if (data.assignmentMode === "BULK_WORKFORCE") {
      throw new Error("Regular Employment requirements cannot use bulk assignment");
    }
    if (data.employmentTypes.some((type) => !REGULAR_EMPLOYMENT_TYPES.has(type))) {
      throw new Error("Choose a valid employment type for Regular Employment");
    }
  } else if (businessModel === "BULK_MANPOWER") {
    assertBulkRequirement({
      requiredWorkerCount: data.requiredWorkerCount,
      assignmentMode: data.assignmentMode,
      employmentTypes: data.employmentTypes,
      shiftTiming: data.shiftTiming,
      city: data.city,
      joiningDate: data.joiningDate,
      preferredWorkerProfileId: data.preferredWorkerProfileId,
    });
  } else {
    if (businessModel === "LIVE_IN_24_HOURS" && data.requiredWorkerCount !== undefined && data.requiredWorkerCount !== 1) {
      throw new Error("Live-in 24 Hours requirements must request one worker");
    }
    if (data.assignmentMode === "BULK_WORKFORCE") {
      throw new Error("This requirement model cannot use bulk assignment");
    }
    if (businessModel === "LIVE_IN_24_HOURS" && data.shiftTiming && data.shiftTiming !== "LIVE_IN_24_HOURS") {
      throw new Error("Live-in 24 Hours requirements must use the 24-hour shift");
    }
  }

  const actor = await getRequirementActor(userId);

  const category = await prisma.category.findUnique({
    where: {
      id: data.categoryId,
    },
  });

  if (!category) {
    throw new Error("Category not found");
  }

  const subCategory = await prisma.subCategory.findFirst({
    where: {
      id: data.subCategoryId,
      categoryId: data.categoryId,
    },
  });

  if (!subCategory) {
    throw new Error(
      "Sub-category does not belong to the selected category"
    );
  }

  if (actor.role === "CUSTOMER" && (!category.isVisible || !subCategory.isVisible)) {
    throw new Error("This category or sub-category is not currently available");
  }

  /* Preferred Single validation */
  if (
    data.assignmentMode === "PREFERRED_SINGLE" &&
    !data.preferredWorkerProfileId
  ) {
    throw new Error(
      "Preferred worker is required for preferred single assignment"
    );
  }

  if (data.preferredWorkerProfileId) {
    await validatePreferredWorker(
      data.preferredWorkerProfileId,
      data.subCategoryId,
      actor.partnerId
    );
  }

  return prisma.$transaction(async (tx) => {
    const requirement = await tx.requirement.create({
    data: {
      businessModel,
      createdById: userId,
      customerId: actor.role === "CUSTOMER" ? userId : null,

      categoryId: data.categoryId,
      subCategoryId: data.subCategoryId,

      city: data.city,
      state: data.state,
      area: data.area,
      address: data.address,
      pinCode: data.pinCode,
      customerWhatsAppNumber: data.customerWhatsAppNumber,
      customerType: data.customerType,

      shiftTiming: businessModel === "LIVE_IN_24_HOURS" ? "LIVE_IN_24_HOURS" : data.shiftTiming,
      salaryBudget: data.salaryBudget,
      minBudget: data.minBudget,
      maxBudget: data.maxBudget,
      minExperience: data.minExperience ?? 0,
      preferredWorkerGender: data.preferredWorkerGender,
      minWorkerAge: data.minWorkerAge,
      maxWorkerAge: data.maxWorkerAge,

      joiningDate: new Date(data.joiningDate),
      requiredWorkerCount: data.requiredWorkerCount ?? 1,

      employmentTypes: data.employmentTypes ?? [],
      workMode: data.workMode,
      workGeography: data.workGeography,
      preferredCountries: data.preferredCountries ?? [],

      assignmentMode:
        data.assignmentMode ?? "SINGLE_WITH_BACKUP",

      backupPoolSize:
        data.backupPoolSize ?? (businessModel === "BULK_MANPOWER" ? 0 : 10),

      preferredWorkerProfileId:
        data.preferredWorkerProfileId ?? null,

      details: data.details ? JSON.parse(JSON.stringify(data.details)) : undefined,

      // Prisma default is DRAFT.
      status: "DRAFT",
      source:
        actor.role === "PARTNER"
          ? "PARTNER_CLIENT"
          : "NEARPASSWAY_CUSTOMER",
    },

    include: {
      category: true,
      subCategory: true,
    },
    });
    await recordRequirementActivity(tx, {
      actorId: userId,
      actorRole: actor.role,
      action: "REQUIREMENT_CREATED",
      requirementId: requirement.id,
      newStatus: requirement.status,
    });
    return requirement;
  });
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Get My Requirements                                                        */
/* ────────────────────────────────────────────────────────────────────────── */

export const getMyRequirements = async (
  userId: string
) => {
  await getRequirementActor(userId);

  const requirements = await prisma.requirement.findMany({
    where: {
      createdById: userId,
    },

    include: requirementInclude,

    orderBy: {
      createdAt: "desc",
    },
  });
  const logs = await prisma.activityLog.findMany({
    where: { entityType: "REQUIREMENT", entityId: { in: requirements.map(({ id }) => id) } },
    select: { id: true, entityId: true, action: true, previousStatus: true, newStatus: true, actorRole: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  const activityByRequirement = new Map<string, typeof logs>();
  for (const log of logs) activityByRequirement.set(log.entityId, [...(activityByRequirement.get(log.entityId) ?? []), log]);
  return requirements.map((requirement) => filterCustomerRequirementCandidates({
    ...requirement,
    activity: (activityByRequirement.get(requirement.id) ?? []).map(({ entityId: _entityId, ...activity }) => activity),
  }));
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Get Requirement                                                            */
/* ────────────────────────────────────────────────────────────────────────── */

export const getRequirementById = async (
  requirementId: string,
  userId: string
) => {
  const requirement =
    await prisma.requirement.findUnique({
      where: {
        id: requirementId,
      },

      include: requirementInclude,
    });

  if (!requirement) {
    throw new Error("Requirement not found");
  }

  await assertRequirementOwner(userId, requirement);
  const activity = await prisma.activityLog.findMany({
    where: { entityType: "REQUIREMENT", entityId: requirementId },
    select: { id: true, action: true, previousStatus: true, newStatus: true, actorRole: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  return filterCustomerRequirementCandidates({ ...requirement, activity });
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Update Requirement                                                         */
/* ────────────────────────────────────────────────────────────────────────── */

export const updateRequirement = async (
  requirementId: string,
  userId: string,
  data: UpdateRequirementInput
) => {
  const requirement =
    await prisma.requirement.findUnique({
      where: {
        id: requirementId,
      },
    });

  if (!requirement) {
    throw new Error("Requirement not found");
  }

  const actor = await assertRequirementOwner(userId, requirement);

  if (data.businessModel !== undefined && data.businessModel !== requirement.businessModel) {
    throw new Error("A requirement's business model cannot be changed");
  }

  // Requirements can only be edited while still being a draft.
  if (requirement.status !== "DRAFT") {
    throw new Error(
      "Only draft requirements can be edited"
    );
  }

  /*
   * Determine the final values after applying the update.
   * This is important because updateRequirementSchema is partial.
   */
  const categoryId =
    data.categoryId ?? requirement.categoryId;

  const subCategoryId =
    data.subCategoryId ?? requirement.subCategoryId;

  const assignmentMode =
    data.assignmentMode ??
    requirement.assignmentMode;

  const requiredWorkerCount =
    data.requiredWorkerCount ?? requirement.requiredWorkerCount;

  if (requirement.businessModel === "REGULAR_EMPLOYMENT") {
    if (requiredWorkerCount !== 1) {
      throw new Error("Regular Employment requirements must request one worker");
    }
    if (assignmentMode === "BULK_WORKFORCE") {
      throw new Error("Regular Employment requirements cannot use bulk assignment");
    }
    if (data.employmentTypes?.some((type) => !REGULAR_EMPLOYMENT_TYPES.has(type))) {
      throw new Error("Choose a valid employment type for Regular Employment");
    }
  } else if (requirement.businessModel === "BULK_MANPOWER") {
    assertBulkRequirement({
      requiredWorkerCount,
      assignmentMode,
      employmentTypes: data.employmentTypes ?? requirement.employmentTypes,
      shiftTiming: data.shiftTiming ?? requirement.shiftTiming,
      city: data.city ?? requirement.city,
      joiningDate: data.joiningDate ?? requirement.joiningDate.toISOString().slice(0, 10),
      preferredWorkerProfileId: data.preferredWorkerProfileId !== undefined
        ? data.preferredWorkerProfileId
        : requirement.preferredWorkerProfileId,
    });
  } else {
    if (requirement.businessModel === "LIVE_IN_24_HOURS" && requiredWorkerCount !== 1) throw new Error("Live-in 24 Hours requirements must request one worker");
    if (assignmentMode === "BULK_WORKFORCE") throw new Error("This requirement model cannot use bulk assignment");
    if (requirement.businessModel === "LIVE_IN_24_HOURS" && data.shiftTiming && data.shiftTiming !== "LIVE_IN_24_HOURS") {
      throw new Error("Live-in 24 Hours requirements must use the 24-hour shift");
    }
  }

  const preferredWorkerProfileId =
    data.preferredWorkerProfileId !== undefined
      ? data.preferredWorkerProfileId
      : requirement.preferredWorkerProfileId;

  /* Validate category */
  const category = await prisma.category.findUnique({
    where: {
      id: categoryId,
    },
  });

  if (!category) {
    throw new Error("Category not found");
  }

  /* Validate sub-category belongs to category */
  const subCategory =
    await prisma.subCategory.findFirst({
      where: {
        id: subCategoryId,
        categoryId,
      },
    });

  if (!subCategory) {
    throw new Error(
      "Sub-category does not belong to the selected category"
    );
  }

  const categorySelectionChanged =
    data.categoryId !== undefined || data.subCategoryId !== undefined;
  if (
    actor?.role === "CUSTOMER" &&
    categorySelectionChanged &&
    (!category.isVisible || !subCategory.isVisible)
  ) {
    throw new Error("This category or sub-category is not currently available");
  }

  /* Preferred Single must have a worker */
  if (
    assignmentMode === "PREFERRED_SINGLE" &&
    !preferredWorkerProfileId
  ) {
    throw new Error(
      "Preferred worker is required for preferred single assignment"
    );
  }

  /*
   * If a preferred worker exists, make sure the worker
   * is still valid for the selected work type.
   */
  if (preferredWorkerProfileId) {
    await validatePreferredWorker(
      preferredWorkerProfileId,
      subCategoryId,
      actor?.partnerId
    );
  }

  /*
   * If the assignment mode is changed away from
   * PREFERRED_SINGLE and the caller did not explicitly
   * provide a worker, remove the old preferred worker.
   */
  const finalPreferredWorker =
    assignmentMode === "PREFERRED_SINGLE"
      ? preferredWorkerProfileId
      : data.preferredWorkerProfileId !== undefined
        ? data.preferredWorkerProfileId
        : null;

  const finalJoiningDate = data.joiningDate ?? requirement.joiningDate.toISOString().slice(0, 10);
  const finalDetails = data.details !== undefined
    ? data.details
    : (requirement.details && typeof requirement.details === "object" && !Array.isArray(requirement.details)
      ? requirement.details as Record<string, unknown>
      : undefined);
  const finalEmploymentTypes = data.employmentTypes ?? requirement.employmentTypes;
  const final = createRequirementSchema.safeParse({
    businessModel: requirement.businessModel,
    categoryId,
    subCategoryId,
    city: data.city ?? requirement.city,
    state: data.state ?? requirement.state ?? undefined,
    area: data.area ?? requirement.area ?? undefined,
    address: data.address ?? requirement.address ?? undefined,
    pinCode: data.pinCode ?? requirement.pinCode ?? undefined,
    customerWhatsAppNumber: data.customerWhatsAppNumber ?? requirement.customerWhatsAppNumber ?? undefined,
    customerType: data.customerType ?? requirement.customerType ?? undefined,
    shiftTiming: data.shiftTiming ?? requirement.shiftTiming ?? undefined,
    salaryBudget: data.salaryBudget ?? requirement.salaryBudget ?? undefined,
    minBudget: data.minBudget ?? requirement.minBudget ?? undefined,
    maxBudget: data.maxBudget ?? requirement.maxBudget ?? undefined,
    minExperience: data.minExperience ?? requirement.minExperience,
    preferredWorkerGender: data.preferredWorkerGender ?? requirement.preferredWorkerGender ?? undefined,
    minWorkerAge: data.minWorkerAge ?? requirement.minWorkerAge ?? undefined,
    maxWorkerAge: data.maxWorkerAge ?? requirement.maxWorkerAge ?? undefined,
    joiningDate: finalJoiningDate,
    requiredWorkerCount,
    employmentTypes: finalEmploymentTypes,
    workMode: data.workMode ?? requirement.workMode ?? undefined,
    workGeography: data.workGeography ?? requirement.workGeography ?? undefined,
    preferredCountries: data.preferredCountries ?? requirement.preferredCountries,
    assignmentMode,
    backupPoolSize: data.backupPoolSize ?? requirement.backupPoolSize,
    preferredWorkerProfileId: finalPreferredWorker ?? undefined,
    details: finalDetails,
  });
  if (!final.success) throw new Error(final.error.issues.map((issue) => issue.message).join(", "));

  const updateData: any = {
    categoryId,
    subCategoryId,

    ...(data.city !== undefined && {
      city: data.city,
    }),

    ...(data.state !== undefined && {
      state: data.state,
    }),

    ...(data.area !== undefined && { area: data.area }),

    ...(data.address !== undefined && {
      address: data.address,
    }),

    ...(data.pinCode !== undefined && { pinCode: data.pinCode }),
    ...(data.customerWhatsAppNumber !== undefined && { customerWhatsAppNumber: data.customerWhatsAppNumber }),
    ...(data.customerType !== undefined && { customerType: data.customerType }),

    ...(data.shiftTiming !== undefined && {
      shiftTiming: data.shiftTiming,
    }),

    ...(data.salaryBudget !== undefined && {
      salaryBudget: data.salaryBudget,
    }),

    ...(data.minBudget !== undefined && { minBudget: data.minBudget }),
    ...(data.maxBudget !== undefined && { maxBudget: data.maxBudget }),

    ...(data.minExperience !== undefined && {
      minExperience: data.minExperience,
    }),

    ...(data.preferredWorkerGender !== undefined && { preferredWorkerGender: data.preferredWorkerGender }),
    ...(data.minWorkerAge !== undefined && { minWorkerAge: data.minWorkerAge }),
    ...(data.maxWorkerAge !== undefined && { maxWorkerAge: data.maxWorkerAge }),

    ...(data.joiningDate !== undefined && {
      joiningDate: new Date(data.joiningDate),
    }),

    ...(data.requiredWorkerCount !== undefined && {
      requiredWorkerCount: data.requiredWorkerCount,
    }),

    ...(data.employmentTypes !== undefined && {
      employmentTypes: data.employmentTypes,
    }),

    ...(data.workMode !== undefined && {
      workMode: data.workMode,
    }),

    ...(data.workGeography !== undefined && {
      workGeography: data.workGeography,
    }),

    ...(data.preferredCountries !== undefined && {
      preferredCountries: data.preferredCountries,
    }),

    assignmentMode,

    ...(data.backupPoolSize !== undefined && {
      backupPoolSize: data.backupPoolSize,
    }),

    preferredWorkerProfileId:
      finalPreferredWorker,

    ...(data.details !== undefined && { details: JSON.parse(JSON.stringify(data.details)) }),
  };

  return prisma.requirement.update({
    where: {
      id: requirementId,
    },

    data: updateData,

    include: {
      category: true,
      subCategory: true,
    },
  });
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Open Requirement                                                           */
/* ────────────────────────────────────────────────────────────────────────── */

export const openRequirement = async (
  requirementId: string,
  userId: string
) => {
  const requirement =
    await prisma.requirement.findUnique({
      where: {
        id: requirementId,
      },
    });

  if (!requirement) {
    throw new Error("Requirement not found");
  }

  const actor = await assertRequirementOwner(userId, requirement);

  if (requirement.status !== "DRAFT") {
    throw new Error(
      "Only draft requirements can be opened"
    );
  }

  /*
   * Final preferred-worker validation before matching.
   * This protects against data becoming invalid between
   * requirement creation/edit and opening.
   */
  if (
    requirement.assignmentMode === "PREFERRED_SINGLE"
  ) {
    if (!requirement.preferredWorkerProfileId) {
      throw new Error(
        "Preferred worker is required for preferred single assignment"
      );
    }

    await validatePreferredWorker(
      requirement.preferredWorkerProfileId,
      requirement.subCategoryId,
      actor?.partnerId
    );
  }

  // Only one caller may open a draft requirement.
  const opened = await prisma.requirement.updateMany({
    where: { id: requirementId, status: "DRAFT" },
    data: { status: "OPEN", openedAt: new Date() },
  });
  if (opened.count !== 1) {
    throw new Error("Only draft requirements can be opened");
  }

  if (actor) {
    await prisma.$transaction((tx) => recordRequirementActivity(tx, {
      actorId: userId,
      actorRole: actor.role,
      action: "REQUIREMENT_OPENED",
      requirementId,
      previousStatus: "DRAFT",
      newStatus: "OPEN",
    }));
  }

  // Generate initial matching candidates.
  await generateRequirementMatches(
  requirementId,
  userId
);

  // Return complete requirement + candidates.
  const openedRequirement = await prisma.requirement.findUnique({
    where: {
      id: requirementId,
    },

    include: requirementInclude,
  });
  return openedRequirement ? filterCustomerRequirementCandidates(openedRequirement) : null;
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Cancel Requirement                                                         */
/* ────────────────────────────────────────────────────────────────────────── */

export const cancelRequirement = async (
  requirementId: string,
  userId: string
) => {
  const requirement =
    await prisma.requirement.findUnique({
      where: {
        id: requirementId,
      },
    });

  if (!requirement) {
    throw new Error("Requirement not found");
  }

  const actor = await assertRequirementOwner(userId, requirement);

  if (
    requirement.status === "FILLED" ||
    requirement.status === "COMPLETED" ||
    requirement.status === "CANCELLED"
  ) {
    throw new Error(
      "Requirement can no longer be cancelled"
    );
  }

  return prisma.$transaction(async (tx) => {
    const cancelled = await tx.requirement.updateMany({
      where: {
        id: requirementId,
        status: { in: ["DRAFT", "OPEN", "MATCHING", "CUSTOMER_REVIEW", "EXPIRED"] },
      },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    if (cancelled.count !== 1) {
      throw new Error("Requirement can no longer be cancelled");
    }

    const activeAssignment = await tx.requirementCandidate.findFirst({
      where: { requirementId, status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] } },
      select: { id: true },
    });
    if (activeAssignment) {
      throw new Error("A requirement with confirmed assignments cannot be cancelled; complete or replace its workers first");
    }

    await tx.requirementCandidate.updateMany({
      where: {
        requirementId,
        status: { in: ["RECOMMENDED", "INTERESTED", "AVAILABILITY_CONFIRMED", "SHORTLISTED", "PRIMARY", "BACKUP", "CUSTOMER_ACCEPTED", "FINAL_CONFIRMED", "OFFERED"] },
      },
      data: { status: "EXPIRED", expiredAt: new Date() },
    });

    await tx.replacementRequest.updateMany({
      where: {
        requirementId,
        status: { in: ["OPEN", "OFFERED"] },
      },
      data: { status: "CANCELLED" },
    });

    const assignedWorkers = await tx.requirementCandidate.findMany({
      where: { requirementId, status: "ASSIGNED" },
      select: { workerProfile: { select: { userId: true } } },
    });
    const workerIds = Array.from(
      new Set(assignedWorkers.map(({ workerProfile }) => workerProfile.userId))
    );
    for (const workerId of workerIds) {
      await releaseWorkerAvailabilityIfIdle(tx, workerId);
    }

    if (actor) {
      await recordRequirementActivity(tx, {
        actorId: userId,
        actorRole: actor.role,
        action: "REQUIREMENT_CANCELLED",
        requirementId,
        previousStatus: requirement.status,
        newStatus: "CANCELLED",
      });
    }

    return tx.requirement.findUnique({
      where: { id: requirementId },
      include: requirementInclude,
    });
  });
};
