import prisma from "../../config/prisma";
import type { Prisma, WorkerEmploymentPreferenceType } from "@prisma/client";
import { customerWorkerSelect } from "../worker/worker.public";
import { assertRequirementOwner } from "../requirement/requirement.access";
import {
  workerLocationWhere,
  workerLocationMatchType,
  compareWorkerLocationPriority,
  type WorkerLocationMatchType,
} from "../../utils/workerLocation";
import { recordMiniAdminAction, recordRequirementActivity } from "../audit/activity-log.service";

type MiniAdminRequirementScope = {
  requirementScope: Prisma.RequirementWhereInput;
  workerScope?: Prisma.WorkerProfileWhereInput;
  actorId: string;
};

type RequirementForMatching = {
  id: string;
  categoryId: string;
  subCategoryId: string;
  city: string;
  state: string | null;
  businessModel?: "REGULAR_EMPLOYMENT" | "GIG_WORK" | "BULK_MANPOWER" | "LIVE_IN_24_HOURS";
  source: "NEARPASSWAY_CUSTOMER" | "PARTNER_CLIENT" | "MINI_ADMIN";
  createdById: string;
  shiftTiming?: string | null;
  salaryBudget: number | null;
  minBudget?: number | null;
  maxBudget?: number | null;
  minExperience: number;
  preferredWorkerGender?: string | null;
  minWorkerAge?: number | null;
  maxWorkerAge?: number | null;
  employmentTypes: string[];
  workMode: string | null;
  workGeography: string | null;
  preferredCountries: string[];

  assignmentMode:
    | "PREFERRED_SINGLE"
    | "SINGLE_WITH_BACKUP"
    | "BULK_WORKFORCE";

  preferredWorkerProfileId: string | null;
  details?: unknown;
};

type MatchResult = {
  workerProfileId: string;
  partnerId: string | null;
  score: number;
  reason: string;
};

const workerInclude = {
  user: {
    select: {
      id: true,
      name: true,
    },
  },

  skills: {
    include: {
      subCategory: {
        include: {
          category: true,
        },
      },
    },
  },

  locations: true,
  employmentPreferences: {
    select: {
      type: true,
      priority: true,
      selectedOptions: true,
      employmentTypes: true,
      shiftPreferences: true,
      expectedMonthlySalary: true,
      regularRates: { select: { dutyHours: true, monthlySalary: true } },
      gigRates: { select: { serviceType: true, rate: true, rateUnit: true } },
      details: true,
    },
  },
} as const;

const employmentPreferenceTypeForRequirement = (requirement: RequirementForMatching): WorkerEmploymentPreferenceType =>
  requirement.shiftTiming === "LIVE_IN_24_HOURS"
    ? "LIVE_IN"
    : requirement.businessModel === "GIG_WORK"
      ? "GIG_WORK"
      : "REGULAR_EMPLOYMENT";

const employmentPreferenceEligibilityWhere = (requirement: RequirementForMatching): Prisma.WorkerProfileWhereInput => ({
  OR: [
    // Workers without preference rows are legacy profiles and keep the old
    // matching path. Once a worker has preference rows, the required model
    // must be one they explicitly selected.
    { employmentPreferences: { none: {} } },
    { employmentPreferences: { some: { type: employmentPreferenceTypeForRequirement(requirement) } } },
  ],
});

// ── Find Matching Workers ────────────────────────────────────────────────────

export const findMatchingWorkers = async (
  requirement: RequirementForMatching
): Promise<MatchResult[]> => {
  const partnerWorkerScope = requirement.source === "PARTNER_CLIENT"
    ? await prisma.partnerProfile.findUnique({
        where: { userId: requirement.createdById },
        select: { id: true },
      })
    : null;
  const partnerWorkerFilter = requirement.source === "PARTNER_CLIENT"
    ? { partnerId: partnerWorkerScope?.id ?? "__no_partner__" }
    : {};
  const workers = await prisma.workerProfile.findMany({
    where: {
      ...partnerWorkerFilter,
      experience: {
        gte: requirement.minExperience,
      },
      ...(requirement.preferredWorkerGender ? { gender: requirement.preferredWorkerGender as any } : {}),
      ...((requirement.minWorkerAge !== null && requirement.minWorkerAge !== undefined) ||
      (requirement.maxWorkerAge !== null && requirement.maxWorkerAge !== undefined)
        ? { age: {
            ...(requirement.minWorkerAge !== null && requirement.minWorkerAge !== undefined ? { gte: requirement.minWorkerAge } : {}),
            ...(requirement.maxWorkerAge !== null && requirement.maxWorkerAge !== undefined ? { lte: requirement.maxWorkerAge } : {}),
          } }
        : {}),

      skills: {
        some: {
          subCategoryId: requirement.subCategoryId,
        },
      },

      // Preferred single means ONLY the selected worker
      // can be matched.
      ...(requirement.assignmentMode === "PREFERRED_SINGLE" &&
      requirement.preferredWorkerProfileId
        ? {
            id: requirement.preferredWorkerProfileId,
          }
        : {}),

      AND: [
        workerLocationWhere(requirement.city, requirement.state),
        employmentPreferenceEligibilityWhere(requirement),
      ],
    },

    include: workerInclude,
  });

  const [activeBookings, activeAssignments] = await Promise.all([
    prisma.booking.findMany({
      where: {
        workerId: { in: workers.map((worker) => worker.userId) },
        status: { in: ["ACCEPTED", "IN_PROGRESS"] },
      },
      select: { workerId: true },
    }),
    prisma.requirementCandidate.findMany({
      where: {
        workerProfileId: { in: workers.map((worker) => worker.id) },
        status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
        requirement: { status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"] } },
      },
      select: { workerProfileId: true },
    }),
  ]);
  const activeBookingWorkerIds = new Set(
    activeBookings.map((booking) => booking.workerId)
  );
  const activeRequirementAssignmentIds = new Set(
    activeAssignments.map((assignment) => assignment.workerProfileId)
  );
  const eligibleWorkers = workers.filter(
    (worker) =>
      worker.isVerified &&
      !worker.isSuspended &&
      worker.isAvailable &&
      !activeBookingWorkerIds.has(worker.userId) &&
      !activeRequirementAssignmentIds.has(worker.id)
  );

  const requiredPreferenceType = employmentPreferenceTypeForRequirement(requirement);
  const requirementDetails = requirement.details && typeof requirement.details === "object" && !Array.isArray(requirement.details)
    ? requirement.details as Record<string, unknown>
    : {};
  const matchedPreferences = new Map<string, (typeof eligibleWorkers)[number]["employmentPreferences"][number]>();
  const preferencePriorities = new Map<string, number>();
  for (const worker of eligibleWorkers) {
    const preferences = worker.employmentPreferences ?? [];
    if (preferences.length === 0) continue;
    const preference = preferences.find((item) => item.type === requiredPreferenceType);
    if (!preference) continue;
    matchedPreferences.set(worker.id, preference);
    preferencePriorities.set(worker.id, preference.priority);
  }

  const matches: MatchResult[] = [];
  const locationMatchTypes = new Map<string, WorkerLocationMatchType>();

  for (const worker of eligibleWorkers) {
    const savedPreferences = worker.employmentPreferences ?? [];
    const matchedPreference = matchedPreferences.get(worker.id);
    if (savedPreferences.length > 0 && !matchedPreference) continue;
    const requiredServiceType = typeof requirementDetails.serviceType === "string" ? requirementDetails.serviceType : null;
    if (matchedPreference?.type === "GIG_WORK" && requiredServiceType &&
      !matchedPreference.selectedOptions.includes(requiredServiceType)) continue;

    let score = 0;
    const reasons: string[] = [];

    // Required skill
    score += 40;
    reasons.push("Required work type matched");

    if (matchedPreference) {
      reasons.push(`Employment preference matched (priority ${matchedPreference.priority})`);
    }

    // Location classification uses every matching saved row. Any matching
    // primary row makes this a primary match, independent of row order.
    const locationMatchType = workerLocationMatchType(worker, requirement);
    locationMatchTypes.set(worker.id, locationMatchType);
    if (locationMatchType !== "NONE") {
      score += 20;
      reasons.push(
        locationMatchType === "PRIMARY"
          ? "Primary work location matched"
          : locationMatchType === "SECONDARY"
            ? "Secondary work location matched"
            : "Legacy city matched",
      );
      if (requirement.state?.trim()) {
        score += 5;
        reasons.push("State matched");
      }
    }

    // Experience
    if (worker.experience >= requirement.minExperience) {
      score += 15;
      reasons.push("Experience requirement met");
    }

    // Salary
    const preferenceSalary = matchedPreference?.type === "LIVE_IN"
      ? matchedPreference.expectedMonthlySalary ?? worker.expectedSalary
      : matchedPreference?.type === "REGULAR_EMPLOYMENT" && matchedPreference.regularRates.length > 0
        ? Math.min(...matchedPreference.regularRates.map((rate) => rate.monthlySalary))
        : worker.expectedSalary;
    const maximumBudget = requirement.maxBudget ?? requirement.salaryBudget;
    if (maximumBudget !== null && maximumBudget !== undefined) {
      if (preferenceSalary <= maximumBudget) {
        score += 10;
        reasons.push("Salary budget matched");
      } else {
        score += 3;
        reasons.push("Salary expectation above budget");
      }
    }
    if (requirement.minBudget !== null && requirement.minBudget !== undefined) {
      if (preferenceSalary >= requirement.minBudget) {
        score += 3;
        reasons.push("Minimum budget range matched");
      } else {
        score -= 2;
        reasons.push("Worker expectation is below the minimum budget range");
      }
    }

    // Employment type
    if (
      requirement.employmentTypes.length > 0 &&
      (matchedPreference?.type === "REGULAR_EMPLOYMENT"
        ? matchedPreference.employmentTypes
        : worker.employmentTypes).some((type) =>
        requirement.employmentTypes.includes(type)
      )
    ) {
      score += 10;
      reasons.push("Employment type matched");
    }

    const requiredShifts = Array.isArray(requirementDetails.shiftPreferences)
      ? requirementDetails.shiftPreferences.filter((value): value is string => typeof value === "string")
      : requirement.shiftTiming ? [requirement.shiftTiming] : [];
    if (matchedPreference?.type === "REGULAR_EMPLOYMENT" && requiredShifts.some((shift) => matchedPreference.shiftPreferences?.includes(shift))) {
      score += 5;
      reasons.push("Preferred shift matched");
    }

    // Work mode
    if (
      requirement.workMode &&
      worker.workMode === requirement.workMode
    ) {
      score += 5;
      reasons.push("Work mode matched");
    }

    // Work geography
    if (
      requirement.workGeography &&
      (requirement.workGeography === "BOTH"
        ? ["DOMESTIC", "INTERNATIONAL", "BOTH"].includes(worker.workGeography ?? "")
        : worker.workGeography === requirement.workGeography || worker.workGeography === "BOTH")
    ) {
      score += 5;
      reasons.push("Work geography matched");
    }

    // International preferred country
    if (
      requirement.workGeography === "INTERNATIONAL" &&
      requirement.preferredCountries.length > 0
    ) {
      const workerCountries =
        worker.preferredCountries.map((country) =>
          country.toLowerCase()
        );

      const matchingCountry =
        requirement.preferredCountries.some((country) =>
          workerCountries.includes(country.toLowerCase())
        );

      if (matchingCountry) {
        score += 5;
        reasons.push("Preferred country matched");
      }
    }

    // Preferred worker priority
    if (
      requirement.assignmentMode === "PREFERRED_SINGLE" &&
      requirement.preferredWorkerProfileId === worker.id
    ) {
      score += 100;
      reasons.push("Preferred worker selected");
    }

    matches.push({
      workerProfileId: worker.id,
      partnerId: worker.partnerId,
      score,
      reason: reasons.join(", "),
    });
  }

  const workerRatings = new Map(
    eligibleWorkers.map((worker) => [
      worker.id,
      worker.rating ?? 0,
    ])
  );

  matches.sort((a, b) => {
    const locationPriority = compareWorkerLocationPriority(
      locationMatchTypes.get(a.workerProfileId) ?? "NONE",
      locationMatchTypes.get(b.workerProfileId) ?? "NONE",
    );
    if (locationPriority !== 0) return locationPriority;

    if (b.score !== a.score) {
      return b.score - a.score;
    }

    // Preserve the score scale and use worker priority only when existing
    // matching factors are equal. Legacy profiles retain eligibility and use
    // the final fallback tier for ties with explicitly configured workers.
    const aPreferencePriority = preferencePriorities.get(a.workerProfileId) ?? 4;
    const bPreferencePriority = preferencePriorities.get(b.workerProfileId) ?? 4;
    if (aPreferencePriority !== bPreferencePriority) {
      return aPreferencePriority - bPreferencePriority;
    }

    return (
      (workerRatings.get(b.workerProfileId) ?? 0) -
      (workerRatings.get(a.workerProfileId) ?? 0)
    );
  });

  return matches;
};

export const getRequirementMatchingExclusionSummary = async (
  requirement: RequirementForMatching
) => {
  const partnerWorkerScope = requirement.source === "PARTNER_CLIENT"
    ? await prisma.partnerProfile.findUnique({ where: { userId: requirement.createdById }, select: { id: true } })
    : null;
  const workers = await prisma.workerProfile.findMany({
    where: {
      ...(requirement.source === "PARTNER_CLIENT" ? { partnerId: partnerWorkerScope?.id ?? "__no_partner__" } : {}),
      experience: { gte: requirement.minExperience },
      ...(requirement.preferredWorkerGender ? { gender: requirement.preferredWorkerGender as any } : {}),
      ...((requirement.minWorkerAge !== null && requirement.minWorkerAge !== undefined) ||
      (requirement.maxWorkerAge !== null && requirement.maxWorkerAge !== undefined)
        ? { age: {
            ...(requirement.minWorkerAge !== null && requirement.minWorkerAge !== undefined ? { gte: requirement.minWorkerAge } : {}),
            ...(requirement.maxWorkerAge !== null && requirement.maxWorkerAge !== undefined ? { lte: requirement.maxWorkerAge } : {}),
          } }
        : {}),
      skills: { some: { subCategoryId: requirement.subCategoryId } },
      ...(requirement.assignmentMode === "PREFERRED_SINGLE" &&
      requirement.preferredWorkerProfileId
        ? { id: requirement.preferredWorkerProfileId }
        : {}),
      AND: [
        workerLocationWhere(requirement.city, requirement.state),
        employmentPreferenceEligibilityWhere(requirement),
      ],
    },
    select: {
      id: true,
      userId: true,
      isVerified: true,
      isSuspended: true,
      isAvailable: true,
    },
  });

  if (!workers.length) {
    return "No workers meet the requirement's subcategory, minimum experience, city/work-location and preferred-worker criteria.";
  }

  const [activeBookings, activeAssignments] = await Promise.all([
    prisma.booking.findMany({
      where: {
        workerId: { in: workers.map((worker) => worker.userId) },
        status: { in: ["ACCEPTED", "IN_PROGRESS"] },
      },
      select: { workerId: true },
    }),
    prisma.requirementCandidate.findMany({
      where: {
        workerProfileId: { in: workers.map((worker) => worker.id) },
        status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
        requirement: { status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"] } },
      },
      select: { workerProfileId: true },
    }),
  ]);
  const activeBookingIds = new Set(activeBookings.map(({ workerId }) => workerId));
  const activeAssignmentIds = new Set(
    activeAssignments.map(({ workerProfileId }) => workerProfileId)
  );
  const reasons: string[] = [];
  const bookedCount = workers.filter((worker) => activeBookingIds.has(worker.userId)).length;
  const assignedCount = workers.filter((worker) => activeAssignmentIds.has(worker.id)).length;
  const unverifiedCount = workers.filter((worker) => !worker.isVerified).length;
  const suspendedCount = workers.filter((worker) => worker.isSuspended).length;
  const unavailableCount = workers.filter((worker) => !worker.isAvailable).length;

  if (bookedCount) {
    reasons.push(
      `${bookedCount} potential worker(s) have an active booking in ACCEPTED or IN_PROGRESS status; scheduled dates do not automatically clear it`
    );
  }
  if (assignedCount) {
    reasons.push(`${assignedCount} potential worker(s) have an active requirement assignment`);
  }
  if (unverifiedCount) reasons.push(`${unverifiedCount} potential worker(s) are not verified`);
  if (suspendedCount) reasons.push(`${suspendedCount} potential worker(s) are suspended`);
  if (unavailableCount) reasons.push(`${unavailableCount} potential worker(s) are marked unavailable`);

  return reasons.length
    ? `No eligible workers remain: ${reasons.join("; ")}.`
    : "No eligible workers remain in the current matching pool.";
};

// ── Generate Requirement Matches ─────────────────────────────────────────────

export const generateRequirementMatches = async (
  requirementId: string,
  userId: string,
  isAdmin = false,
  miniAdminScope?: MiniAdminRequirementScope
) => {
  if (miniAdminScope && !miniAdminScope.actorId) throw new Error("A Mini Admin audit actor is required.");
  const requirement = miniAdminScope
    ? await prisma.requirement.findFirst({ where: { AND: [{ id: requirementId }, miniAdminScope.requirementScope] } })
    : await prisma.requirement.findUnique({ where: { id: requirementId } });

  if (!requirement) {
    throw new Error("Requirement not found");
  }

  const requirementActor = await assertRequirementOwner(userId, requirement, isAdmin);

  if (
    requirement.status !== "OPEN" &&
    requirement.status !== "MATCHING" &&
    requirement.status !== "IN_PROGRESS"
  ) {
    throw new Error(
      "Only open requirements can be matched"
    );
  }

  if (
    requirement.assignmentMode === "PREFERRED_SINGLE" &&
    !requirement.preferredWorkerProfileId
  ) {
    throw new Error(
      "Preferred worker is required for preferred single assignment"
    );
  }

  const allMatches = await findMatchingWorkers(requirement);
  const permittedWorkerIds = miniAdminScope?.workerScope
    ? new Set((await prisma.workerProfile.findMany({
        where: { AND: [{ id: { in: allMatches.map((match) => match.workerProfileId) } }, miniAdminScope.workerScope] },
        select: { id: true },
      })).map((worker) => worker.id))
    : null;
  const matches = permittedWorkerIds
    ? allMatches.filter((match) => permittedWorkerIds.has(match.workerProfileId))
    : allMatches;

  return prisma.$transaction(async (tx) => {
    // Serialize matching against cancellation and assignment transitions.
    const matching = await tx.requirement.updateMany({
      where: {
        AND: [
          { id: requirementId, status: { in: ["OPEN", "MATCHING", "IN_PROGRESS"] } },
          ...(miniAdminScope ? [miniAdminScope.requirementScope] : []),
        ],
      },
      data: { status: requirement.status === "IN_PROGRESS" ? "IN_PROGRESS" : "MATCHING" },
    });
    if (matching.count !== 1) {
      throw new Error("Only open requirements can be matched");
    }

    const existingCandidates = await tx.requirementCandidate.findMany({
      where: {
        requirementId,
        ...(miniAdminScope ? {
          requirement: miniAdminScope.requirementScope,
          ...(miniAdminScope.workerScope ? { workerProfile: miniAdminScope.workerScope } : {}),
        } : {}),
      },
      select: { workerProfileId: true, status: true },
    });
    const existingStatus = new Map(
      existingCandidates.map((candidate) => [
        candidate.workerProfileId,
        candidate.status,
      ])
    );

    for (let index = 0; index < matches.length; index++) {
      const match = matches[index];
      const previousStatus = existingStatus.get(match.workerProfileId);

      // Never destroy a candidate's progress when matching runs again.
      const shouldPreserveStatus =
        previousStatus === "INTERESTED" ||
        previousStatus === "AVAILABILITY_CONFIRMED" ||
        previousStatus === "SHORTLISTED" ||
        previousStatus === "PRIMARY" ||
        previousStatus === "BACKUP" ||
        previousStatus === "OFFERED" ||
        previousStatus === "CUSTOMER_ACCEPTED" ||
        previousStatus === "FINAL_CONFIRMED" ||
        previousStatus === "ASSIGNED" ||
        previousStatus === "JOINED" ||
        previousStatus === "ACTIVE_DUTY" ||
        previousStatus === "COMPLETED" ||
        previousStatus === "REJECTED" ||
        previousStatus === "EXPIRED";

      await tx.requirementCandidate.upsert({
        where: {
          requirementId_workerProfileId: {
            requirementId,
            workerProfileId: match.workerProfileId,
          },
        },
        create: {
          requirementId,
          workerProfileId: match.workerProfileId,
          status: "RECOMMENDED",
          matchScore: match.score,
          matchReason: match.reason,
          rank: index + 1,
          partnerId: match.partnerId,
          notifiedAt: new Date(),
        },
        update: {
          matchScore: match.score,
          matchReason: match.reason,
          rank: index + 1,
          ...(shouldPreserveStatus ? {} : { status: "RECOMMENDED" }),
        },
      });
    }

    if (miniAdminScope) {
      await recordMiniAdminAction(
        tx,
        miniAdminScope.actorId,
        "REQUIREMENT_MATCHES_GENERATED",
        "REQUIREMENT",
        requirementId,
        null,
        { before: { status: requirement.status }, after: { status: requirement.status === "IN_PROGRESS" ? "IN_PROGRESS" : "MATCHING", candidateCount: matches.length } }
      );
    } else if (userId) {
      await recordRequirementActivity(tx, {
        actorId: userId,
        actorRole: isAdmin ? "ADMIN" : requirementActor?.role ?? "ADMIN",
        action: "REQUIREMENT_MATCHES_GENERATED",
        requirementId,
        previousStatus: requirement.status,
        newStatus: requirement.status === "IN_PROGRESS" ? "IN_PROGRESS" : "MATCHING",
        metadata: { candidateCount: matches.length },
      });
    }

    return tx.requirementCandidate.findMany({
      where: {
        requirementId,
        ...(miniAdminScope ? {
          requirement: miniAdminScope.requirementScope,
          ...(miniAdminScope.workerScope ? { workerProfile: miniAdminScope.workerScope } : {}),
        } : {}),
      },
      select: {
        id: true,
        requirementId: true,
        workerProfileId: true,
        status: true,
        matchScore: true,
        matchReason: true,
        rank: true,
        assignedAt: true,
        createdAt: true,
        updatedAt: true,
        workerProfile: { select: customerWorkerSelect },
      },
      orderBy: { rank: "asc" },
    });
  });
};
