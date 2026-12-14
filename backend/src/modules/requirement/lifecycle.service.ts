import { Prisma, RequirementStatus } from "@prisma/client";
import prisma from "../../config/prisma";
import { workerMatchesRequirementLocation } from "../../utils/workerLocation";
import { recordRequirementActivity } from "../audit/activity-log.service";
import { releaseWorkerAvailabilityIfIdle } from "../matching/assignment.service";
import { assertRequirementOwner } from "./requirement.access";

type MiniAdminRequirementScope = {
  requirementScope: Prisma.RequirementWhereInput;
  workerScope?: Prisma.WorkerProfileWhereInput;
  actorId: string;
};

const logTransition = async (
  tx: Prisma.TransactionClient,
  input: {
    actorId: string;
    actorRole: string;
    requirementId: string;
    candidateId: string;
    workerProfileId: string;
    action: string;
    previousStatus: string;
    newStatus: string;
    reason?: string | null;
    nextFollowUpAt?: Date | null;
  },
) => recordRequirementActivity(tx, {
  ...input,
  metadata: {
    candidateId: input.candidateId,
    workerProfileId: input.workerProfileId,
  },
});

export const updateWorkerRequirementProgress = async (
  userId: string,
  candidateId: string,
  action: "INTERESTED" | "AVAILABILITY_CONFIRMED" | "REJECTED",
) => {
  const profile = await prisma.workerProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw new Error("Worker profile not found");

  return prisma.$transaction(async (tx) => {
    const candidate = await tx.requirementCandidate.findFirst({
      where: { id: candidateId, workerProfileId: profile.id },
      include: { requirement: true, workerProfile: { select: { isAvailable: true, isVerified: true, isSuspended: true } } },
    });
    if (!candidate) throw new Error("Requirement opportunity not found");
    if (!["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"].includes(candidate.requirement.status)) {
      throw new Error("Requirement opportunity is no longer available");
    }
    const expectedStatus = action === "INTERESTED"
      ? "RECOMMENDED"
      : action === "AVAILABILITY_CONFIRMED"
        ? "INTERESTED"
        : candidate.status;
    if (action === "REJECTED") {
      if (!["RECOMMENDED", "INTERESTED", "AVAILABILITY_CONFIRMED", "SHORTLISTED", "PRIMARY", "BACKUP", "CUSTOMER_ACCEPTED"].includes(candidate.status)) {
        throw new Error("This requirement opportunity can no longer be declined");
      }
    } else if (candidate.status !== expectedStatus) {
      throw new Error("Requirement opportunity has already been updated");
    }
    if (!candidate.workerProfile.isVerified) throw new Error("Worker is not verified");
    if (candidate.workerProfile.isSuspended) throw new Error("Worker is suspended");
    if (!candidate.workerProfile.isAvailable) throw new Error("Worker is currently unavailable");

    const locked = await tx.requirement.updateMany({
      where: { id: candidate.requirementId, status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"] } },
      data: { updatedAt: new Date() },
    });
    if (locked.count !== 1) throw new Error("Requirement opportunity is no longer available");

    const now = new Date();
    const data = action === "INTERESTED"
      ? { status: "INTERESTED" as const, interestedAt: now }
      : action === "AVAILABILITY_CONFIRMED"
        ? { status: "AVAILABILITY_CONFIRMED" as const, availabilityConfirmedAt: now }
        : { status: "REJECTED" as const, rejectedAt: now };
    const changed = await tx.requirementCandidate.updateMany({
      where: { id: candidateId, workerProfileId: profile.id, status: candidate.status },
      data,
    });
    if (changed.count !== 1) throw new Error("Requirement opportunity has already been updated");
    await logTransition(tx, {
      actorId: userId,
      actorRole: "WORKER",
      requirementId: candidate.requirementId,
      candidateId,
      workerProfileId: profile.id,
      action: action === "REJECTED" ? "WORKER_DECLINED_REQUIREMENT" : `WORKER_${action}`,
      previousStatus: candidate.status,
      newStatus: data.status,
    });
    return tx.requirementCandidate.findUniqueOrThrow({ where: { id: candidateId } });
  });
};

export const verifyRequirementCandidate = async (
  actorId: string,
  requirementId: string,
  candidateId: string,
  miniAdminScope?: MiniAdminRequirementScope,
) => prisma.$transaction(async (tx) => {
  const candidate = await tx.requirementCandidate.findFirst({
    where: {
      AND: [
        { id: candidateId, requirementId },
        ...(miniAdminScope ? [
          { requirement: miniAdminScope.requirementScope },
          ...(miniAdminScope.workerScope ? [{ workerProfile: miniAdminScope.workerScope }] : []),
        ] : []),
      ],
    },
    include: {
      requirement: true,
      workerProfile: {
        include: { skills: true, locations: true, user: { select: { id: true } } },
      },
    },
  });
  if (!candidate) throw new Error("Requirement candidate not found in the assigned territory");
  if (candidate.status !== "AVAILABILITY_CONFIRMED") throw new Error("Only workers who confirmed availability can be verified");
  if (!["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"].includes(candidate.requirement.status)) throw new Error("Requirement is no longer open for review");

  const { workerProfile: worker, requirement } = candidate;
  if (!worker.isVerified) throw new Error("Worker is not verified");
  if (worker.isSuspended) throw new Error("Worker is suspended");
  if (!worker.isAvailable) throw new Error("Worker is currently unavailable");
  if (worker.experience < requirement.minExperience) throw new Error("Worker does not meet the experience requirement");
  if (!worker.skills.some((skill) => skill.subCategoryId === requirement.subCategoryId)) throw new Error("Worker no longer offers this work type");
  if (!workerMatchesRequirementLocation(worker, requirement)) throw new Error("Worker no longer works in the required location");
  if (requirement.source === "PARTNER_CLIENT") {
    const owningPartner = await tx.partnerProfile.findUnique({ where: { userId: requirement.createdById }, select: { id: true } });
    if (!owningPartner || worker.partnerId !== owningPartner.id) throw new Error("Partner requirement candidate is outside the Partner's workforce");
  }

  const [activeBooking, activeAssignment] = await Promise.all([
    tx.booking.findFirst({ where: { workerId: worker.userId, status: { in: ["ACCEPTED", "IN_PROGRESS"] } }, select: { id: true } }),
    tx.requirementCandidate.findFirst({
      where: {
        workerProfileId: worker.id,
        status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
        requirementId: { not: requirementId },
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
        requirement: { status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"] } },
      },
      select: { id: true },
    }),
  ]);
  if (activeBooking || activeAssignment) throw new Error("Worker already has an active assignment");

  const locked = await tx.requirement.updateMany({
    where: {
      AND: [
      { id: requirementId, status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"] } },
        ...(miniAdminScope ? [miniAdminScope.requirementScope] : []),
      ],
    },
    data: { updatedAt: new Date() },
  });
  if (locked.count !== 1) throw new Error("Requirement is no longer open for review");

  const now = new Date();
  const updated = await tx.requirementCandidate.updateMany({
    where: { id: candidateId, requirementId, status: "AVAILABILITY_CONFIRMED" },
    data: { status: "SHORTLISTED", shortlistedAt: now },
  });
  if (updated.count !== 1) throw new Error("Candidate status changed; refresh and try again");
  await logTransition(tx, {
    actorId: miniAdminScope?.actorId ?? actorId,
    actorRole: miniAdminScope ? "MINI_ADMIN" : "ADMIN",
    requirementId,
    candidateId,
    workerProfileId: worker.id,
    action: "ADMIN_VERIFIED_CANDIDATE",
    previousStatus: candidate.status,
    newStatus: "SHORTLISTED",
  });
  return tx.requirementCandidate.findUniqueOrThrow({ where: { id: candidateId } });
});

export const designateRequirementCandidate = async (
  actorId: string,
  requirementId: string,
  candidateId: string,
  designation: "PRIMARY" | "BACKUP",
  miniAdminScope?: MiniAdminRequirementScope,
) => prisma.$transaction(async (tx) => {
  const requirement = await tx.requirement.findFirst({
    where: {
      AND: [
        { id: requirementId, status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"] } },
        ...(miniAdminScope ? [miniAdminScope.requirementScope] : []),
      ],
    },
  });
  if (!requirement) throw new Error("Requirement not found in the assigned territory");
  const candidate = await tx.requirementCandidate.findFirst({
    where: {
      AND: [
        { id: candidateId, requirementId, status: { in: ["SHORTLISTED", "PRIMARY", "BACKUP"] } },
        ...(miniAdminScope?.workerScope ? [{ workerProfile: miniAdminScope.workerScope }] : []),
      ],
    },
    include: { workerProfile: { include: { skills: true, locations: true } } },
  });
  if (!candidate) throw new Error("Only admin-verified shortlisted candidates can be selected");
  if (candidate.status === designation) throw new Error(`Candidate is already selected as ${designation}`);
  const worker = candidate.workerProfile;
  if (requirement.assignmentMode === "PREFERRED_SINGLE" && (
    designation !== "PRIMARY" || worker.id !== requirement.preferredWorkerProfileId
  )) throw new Error("Preferred Single requirements can only select the preferred worker as Primary");
  if (!worker.isVerified || worker.isSuspended || !worker.isAvailable) throw new Error("Worker is no longer eligible");
  if (worker.experience < requirement.minExperience || !worker.skills.some((skill) => skill.subCategoryId === requirement.subCategoryId)) {
    throw new Error("Worker no longer meets the experience or skill requirement");
  }
  if (!workerMatchesRequirementLocation(worker, requirement)) throw new Error("Worker no longer works in the required location");
  if (requirement.source === "PARTNER_CLIENT") {
    const partner = await tx.partnerProfile.findUnique({ where: { userId: requirement.createdById }, select: { id: true } });
    if (!partner || worker.partnerId !== partner.id) throw new Error("Partner requirement candidate is outside the Partner's workforce");
  }

  const locked = await tx.requirement.updateMany({
    where: {
      AND: [
        { id: requirementId, status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"] } },
        ...(miniAdminScope ? [miniAdminScope.requirementScope] : []),
      ],
    },
    data: { updatedAt: new Date() },
  });
  if (locked.count !== 1) throw new Error("Requirement is no longer open for shortlisting");

  const [occupied, tierCount] = await Promise.all([
    tx.requirementCandidate.count({
      where: { requirementId, status: { in: ["CUSTOMER_ACCEPTED", "FINAL_CONFIRMED", "ASSIGNED", "JOINED", "ACTIVE_DUTY", "COMPLETED"] } },
    }),
    tx.requirementCandidate.count({ where: { requirementId, status: designation } }),
  ]);
  if (designation === "PRIMARY") {
    const primaryCapacity = Math.max(0, requirement.requiredWorkerCount - occupied);
    if (tierCount >= primaryCapacity) throw new Error("All Primary positions are already selected");
  } else {
    if (requirement.assignmentMode === "PREFERRED_SINGLE") throw new Error("Preferred Single requirements do not use a Backup pool");
    if (tierCount >= requirement.backupPoolSize) throw new Error("The Backup pool is full");
  }

  const changed = await tx.requirementCandidate.updateMany({
    where: { id: candidateId, requirementId, status: candidate.status },
    data: { status: designation },
  });
  if (changed.count !== 1) throw new Error("Candidate status changed; refresh and try again");
  if (requirement.status !== "IN_PROGRESS") {
    await tx.requirement.updateMany({ where: { id: requirementId, status: { in: ["OPEN", "MATCHING"] } }, data: { status: "CUSTOMER_REVIEW" } });
  }
  await recordRequirementActivity(tx, {
    actorId: miniAdminScope?.actorId ?? actorId,
    actorRole: miniAdminScope ? "MINI_ADMIN" : "ADMIN",
    action: `ADMIN_SELECTED_${designation}_CANDIDATE`,
    requirementId,
    previousStatus: candidate.status,
    newStatus: designation,
    metadata: { assignmentMode: requirement.assignmentMode, candidateId, workerProfileId: worker.id },
  });
  return tx.requirementCandidate.findUniqueOrThrow({ where: { id: candidateId } });
});

export const acceptRequirementCandidate = async (
  userId: string,
  requirementId: string,
  candidateId: string,
) => {
  const requirement = await prisma.requirement.findUnique({ where: { id: requirementId } });
  if (!requirement) throw new Error("Requirement not found");
  const actor = await assertRequirementOwner(userId, requirement);
  if (!actor) throw new Error("Unauthorized");

  return prisma.$transaction(async (tx) => {
    const locked = await tx.requirement.updateMany({
      where: { id: requirementId, status: { in: ["CUSTOMER_REVIEW", "MATCHING", "IN_PROGRESS"] } },
      data: { updatedAt: new Date() },
    });
    if (locked.count !== 1) throw new Error("Requirement is not accepting customer choices");
    const candidate = await tx.requirementCandidate.findFirst({
      where: {
        id: candidateId,
        requirementId,
        status: { in: ["PRIMARY", "BACKUP"] },
        ...(requirement.source === "PARTNER_CLIENT" && actor.partnerId
          ? { partnerId: actor.partnerId }
          : {}),
      },
      include: {
        workerProfile: { include: { skills: true, locations: true } },
      },
    });
    if (!candidate) throw new Error("Only an admin-shortlisted primary or backup candidate can be accepted");
    const worker = candidate.workerProfile;
    if (!worker.isVerified) throw new Error("Worker is not verified");
    if (worker.isSuspended) throw new Error("Worker is suspended");
    if (!worker.isAvailable) throw new Error("Worker is currently unavailable");
    if (worker.experience < requirement.minExperience) throw new Error("Worker does not meet the experience requirement");
    if (!worker.skills.some((skill) => skill.subCategoryId === requirement.subCategoryId)) throw new Error("Worker no longer offers this work type");
    if (!workerMatchesRequirementLocation(worker, requirement)) throw new Error("Worker no longer works in the required location");
    if (requirement.source === "PARTNER_CLIENT" && (!actor.partnerId || worker.partnerId !== actor.partnerId)) {
      throw new Error("Partner requirement candidates must belong to the Partner's workforce");
    }
    if (requirement.assignmentMode === "PREFERRED_SINGLE" && worker.id !== requirement.preferredWorkerProfileId) {
      throw new Error("Only the preferred worker can be accepted for this requirement");
    }
    const [activeBooking, activeAssignment] = await Promise.all([
      tx.booking.findFirst({ where: { workerId: worker.userId, status: { in: ["ACCEPTED", "IN_PROGRESS"] } }, select: { id: true } }),
      tx.requirementCandidate.findFirst({
        where: {
          workerProfileId: worker.id,
          status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
          requirementId: { not: requirementId },
          replacementRequestsCurrent: { none: { status: "RESOLVED" } },
          requirement: { status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"] } },
        },
        select: { id: true },
      }),
    ]);
    if (activeBooking || activeAssignment) throw new Error("Worker already has an active assignment");
    const occupied = await tx.requirementCandidate.count({
      where: {
        requirementId,
        status: { in: ["CUSTOMER_ACCEPTED", "FINAL_CONFIRMED", "ASSIGNED", "JOINED", "ACTIVE_DUTY", "COMPLETED"] },
      },
    });
    if (occupied >= requirement.requiredWorkerCount) throw new Error("Required worker count has already been filled");
    const now = new Date();
    const changed = await tx.requirementCandidate.updateMany({
      where: { id: candidateId, status: candidate.status },
      data: { status: "CUSTOMER_ACCEPTED", customerAcceptedAt: now },
    });
    if (changed.count !== 1) throw new Error("Candidate status changed; refresh and try again");
    await logTransition(tx, {
      actorId: userId,
      actorRole: actor.role,
      requirementId,
      candidateId,
      workerProfileId: worker.id,
      action: "CUSTOMER_ACCEPTED_CANDIDATE",
      previousStatus: candidate.status,
      newStatus: "CUSTOMER_ACCEPTED",
    });
    return tx.requirementCandidate.findUniqueOrThrow({ where: { id: candidateId } });
  });
};

export const confirmWorkerRequirementCandidate = async (userId: string, candidateId: string) => {
  const profile = await prisma.workerProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw new Error("Worker profile not found");

  return prisma.$transaction(async (tx) => {
    const candidate = await tx.requirementCandidate.findFirst({
      where: { id: candidateId, workerProfileId: profile.id, status: "CUSTOMER_ACCEPTED" },
      include: { requirement: true, workerProfile: { include: { skills: true, locations: true } } },
    });
    if (!candidate) throw new Error("Customer-accepted requirement was not found");
    if (!["CUSTOMER_REVIEW", "MATCHING", "FILLED", "IN_PROGRESS"].includes(candidate.requirement.status)) throw new Error("Requirement is no longer accepting worker confirmation");
    const { workerProfile: worker, requirement } = candidate;
    if (!worker.isVerified) throw new Error("Worker is not verified");
    if (worker.isSuspended) throw new Error("Worker is suspended");
    if (!worker.isAvailable) throw new Error("Worker is currently unavailable");
    if (worker.experience < requirement.minExperience) throw new Error("Worker does not meet the experience requirement");
    if (!worker.skills.some((skill) => skill.subCategoryId === requirement.subCategoryId)) throw new Error("Worker no longer offers this work type");
    if (!workerMatchesRequirementLocation(worker, requirement)) throw new Error("Worker no longer works in the required location");
    if (requirement.source === "PARTNER_CLIENT") {
      const partner = await tx.partnerProfile.findUnique({ where: { userId: requirement.createdById }, select: { id: true } });
      if (!partner || worker.partnerId !== partner.id) throw new Error("Worker is no longer in this Partner's workforce");
    }

    const lockedRequirement = await tx.requirement.updateMany({
      where: { id: requirement.id, status: { in: ["CUSTOMER_REVIEW", "MATCHING", "FILLED", "IN_PROGRESS"] } },
      data: { updatedAt: new Date() },
    });
    if (lockedRequirement.count !== 1) throw new Error("Requirement is no longer accepting worker confirmation");

    const workerLock = await tx.workerProfile.updateMany({
      where: { id: worker.id, isVerified: true, isSuspended: false, isAvailable: true },
      data: { isAvailable: false },
    });
    if (workerLock.count !== 1) throw new Error("Worker is currently unavailable");
    const [activeBooking, activeAssignment] = await Promise.all([
      tx.booking.findFirst({ where: { workerId: userId, status: { in: ["ACCEPTED", "IN_PROGRESS"] } }, select: { id: true } }),
      tx.requirementCandidate.findFirst({
        where: {
          workerProfileId: worker.id,
          status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
          requirementId: { not: requirement.id },
          replacementRequestsCurrent: { none: { status: "RESOLVED" } },
          requirement: { status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"] } },
        },
        select: { id: true },
      }),
    ]);
    if (activeBooking || activeAssignment) throw new Error("Worker already has an active assignment");

    const filledPositions = await tx.requirementCandidate.count({
      where: { requirementId: requirement.id, status: { in: ["CUSTOMER_ACCEPTED", "FINAL_CONFIRMED", "ASSIGNED", "JOINED", "ACTIVE_DUTY", "COMPLETED"] } },
    });
    if (filledPositions > requirement.requiredWorkerCount) throw new Error("Required worker count has already been filled");

    const now = new Date();
    const finalConfirmed = await tx.requirementCandidate.updateMany({
      where: { id: candidateId, status: "CUSTOMER_ACCEPTED" },
      data: { status: "FINAL_CONFIRMED", finalConfirmedAt: now },
    });
    if (finalConfirmed.count !== 1) throw new Error("Requirement confirmation has already been processed");
    await logTransition(tx, {
      actorId: userId,
      actorRole: "WORKER",
      requirementId: requirement.id,
      candidateId,
      workerProfileId: worker.id,
      action: "WORKER_FINAL_CONFIRMED_REQUIREMENT",
      previousStatus: "CUSTOMER_ACCEPTED",
      newStatus: "FINAL_CONFIRMED",
    });
    const assigned = await tx.requirementCandidate.updateMany({
      where: { id: candidateId, status: "FINAL_CONFIRMED" },
      data: { status: "ASSIGNED", acceptedAt: now, assignedAt: now },
    });
    if (assigned.count !== 1) throw new Error("Requirement could not be assigned");
    await logTransition(tx, {
      actorId: userId,
      actorRole: "WORKER",
      requirementId: requirement.id,
      candidateId,
      workerProfileId: worker.id,
      action: "REQUIREMENT_ASSIGNED",
      previousStatus: "FINAL_CONFIRMED",
      newStatus: "ASSIGNED",
    });

    const confirmedPositions = await tx.requirementCandidate.count({
      where: {
        requirementId: requirement.id,
        status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY", "COMPLETED"] },
      },
    });
    const nextStatus = confirmedPositions >= requirement.requiredWorkerCount && requirement.status !== "IN_PROGRESS"
      ? "FILLED"
      : requirement.status;
    if (nextStatus !== requirement.status) {
      await tx.requirement.update({ where: { id: requirement.id }, data: { status: nextStatus } });
      await recordRequirementActivity(tx, {
        actorId: userId,
        actorRole: "WORKER",
        action: "REQUIREMENT_FILLED",
        requirementId: requirement.id,
        previousStatus: requirement.status,
        newStatus: nextStatus,
        metadata: { candidateId, confirmedPositions },
      });
    }
    return tx.requirementCandidate.findUniqueOrThrow({
      where: { id: candidateId },
      include: { requirement: { select: { id: true, status: true } } },
    });
  });
};

export const transitionRequirementDuty = async (
  actorId: string,
  requirementId: string,
  candidateId: string,
  targetStatus: "JOINED" | "ACTIVE_DUTY" | "COMPLETED",
  input: { reason?: string; nextFollowUpAt?: string },
  miniAdminScope?: MiniAdminRequirementScope,
) => prisma.$transaction(async (tx) => {
  const candidate = await tx.requirementCandidate.findFirst({
    where: {
      AND: [
        { id: candidateId, requirementId },
        ...(miniAdminScope ? [
          { requirement: miniAdminScope.requirementScope },
          ...(miniAdminScope.workerScope ? [{ workerProfile: miniAdminScope.workerScope }] : []),
        ] : []),
      ],
    },
    include: { requirement: { select: { status: true, requiredWorkerCount: true } }, workerProfile: { select: { id: true, userId: true } } },
  });
  if (!candidate) throw new Error("Requirement candidate not found in the assigned territory");
  const expected = targetStatus === "JOINED" ? "ASSIGNED" : targetStatus === "ACTIVE_DUTY" ? "JOINED" : "ACTIVE_DUTY";
  if (candidate.status !== expected) throw new Error(`Candidate must be ${expected.replace(/_/g, " ")} before this transition`);
  const activeRequirementStatuses: RequirementStatus[] = ["FILLED", "CUSTOMER_REVIEW", "IN_PROGRESS"];
  if (!activeRequirementStatuses.includes(candidate.requirement.status)) throw new Error("Requirement is not active");

  const previousRequirementStatus = candidate.requirement.status;
  const nextRequirementStatus = targetStatus === "ACTIVE_DUTY"
    ? "IN_PROGRESS"
    : targetStatus === "COMPLETED"
      ? previousRequirementStatus
      : previousRequirementStatus;
  const locked = await tx.requirement.updateMany({
    where: {
      AND: [
        { id: requirementId, status: { in: activeRequirementStatuses } },
        ...(miniAdminScope ? [miniAdminScope.requirementScope] : []),
      ],
    },
    data: { updatedAt: new Date() },
  });
  if (locked.count !== 1) throw new Error("Requirement is not active");

  const now = new Date();
  const timestampField = targetStatus === "JOINED" ? { joinedAt: now }
    : targetStatus === "ACTIVE_DUTY" ? { startedAt: now }
      : { completedAt: now };
  const changed = await tx.requirementCandidate.updateMany({
    where: { id: candidateId, status: expected },
    data: { status: targetStatus, ...timestampField },
  });
  if (changed.count !== 1) throw new Error("Candidate status changed; refresh and try again");

  if (targetStatus === "ACTIVE_DUTY") {
    await tx.requirement.updateMany({
      where: { id: requirementId, status: { in: ["FILLED", "CUSTOMER_REVIEW"] } },
      data: { status: "IN_PROGRESS" },
    });
  } else if (targetStatus === "COMPLETED") {
    const completedCount = await tx.requirementCandidate.count({
      where: { requirementId, status: "COMPLETED" },
    });
    if (completedCount >= candidate.requirement.requiredWorkerCount) {
      await tx.requirement.updateMany({
        where: { id: requirementId, status: { in: ["FILLED", "IN_PROGRESS"] } },
        data: { status: "COMPLETED", completedAt: now },
      });
    } else if (previousRequirementStatus !== "IN_PROGRESS") {
      await tx.requirement.updateMany({ where: { id: requirementId }, data: { status: "IN_PROGRESS" } });
    }
  }

  await recordRequirementActivity(tx, {
    actorId: miniAdminScope?.actorId ?? actorId,
    actorRole: miniAdminScope ? "MINI_ADMIN" : "ADMIN",
    action: `REQUIREMENT_${targetStatus}`,
    requirementId,
    previousStatus: expected,
    newStatus: targetStatus,
    reason: input.reason?.trim() || null,
    nextFollowUpAt: input.nextFollowUpAt ? new Date(input.nextFollowUpAt) : null,
    metadata: { candidateId, workerProfileId: candidate.workerProfile.id, requirementPreviousStatus: previousRequirementStatus, requirementNewStatus: nextRequirementStatus },
  });
  if (targetStatus === "COMPLETED") await releaseWorkerAvailabilityIfIdle(tx, candidate.workerProfile.userId);
  return tx.requirementCandidate.findUniqueOrThrow({ where: { id: candidateId }, include: { requirement: { select: { id: true, status: true } } } });
});
