import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { customerWorkerSelect } from "../worker/worker.public";
import { workerMatchesRequirementLocation } from "../../utils/workerLocation";
import { assertRequirementOwner } from "../requirement/requirement.access";
import { recordMiniAdminAction, recordRequirementActivity } from "../audit/activity-log.service";
import {
  findMatchingWorkers,
  getRequirementMatchingExclusionSummary,
} from "./matching.service";

const ACTIVE_REQUIREMENT_STATUSES = ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"] as const;
const ASSIGNABLE_CANDIDATE_STATUSES = [
  "PRIMARY",
  "BACKUP",
] as const;

type MiniAdminRequirementScope = {
  requirementScope: Prisma.RequirementWhereInput;
  workerScope: Prisma.WorkerProfileWhereInput;
  actorId: string;
};

export const releaseWorkerAvailabilityIfIdle = async (
  tx: Prisma.TransactionClient,
  workerUserId: string
) => {
  const worker = await tx.workerProfile.findUnique({
    where: { userId: workerUserId },
    select: { id: true },
  });
  if (!worker) return;

  // Availability claims and releases share this row lock. This prevents a
  // completion/cancellation from setting a worker online after a new claim.
  await tx.workerProfile.updateMany({
    where: { id: worker.id },
    data: { updatedAt: new Date() },
  });

  const [activeBooking, activeRequirementAssignment] = await Promise.all([
    tx.booking.findFirst({
      where: {
        workerId: workerUserId,
        status: { in: ["ACCEPTED", "IN_PROGRESS"] },
      },
      select: { id: true },
    }),
    tx.requirementCandidate.findFirst({
      where: {
        workerProfileId: worker.id,
        status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
        requirement: { status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"] } },
      },
      select: { id: true },
    }),
  ]);

  if (!activeBooking && !activeRequirementAssignment) {
    await tx.workerProfile.updateMany({
      where: { id: worker.id },
      data: { isAvailable: true },
    });
  }
};

// ── Build Assignment Pool ────────────────────────────────────────────────────

export const buildAssignmentPool = async (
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
    !["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"].includes(requirement.status)
  ) {
    throw new Error(
      "Requirement is no longer available"
    );
  }

  const occupiedPositions = await prisma.requirementCandidate.count({
    where: {
      requirementId,
      status: { in: ["CUSTOMER_ACCEPTED", "FINAL_CONFIRMED", "ASSIGNED", "JOINED", "ACTIVE_DUTY", "COMPLETED"] },
    },
  });
  const remainingPrimaryPositions = Math.max(0, requirement.requiredWorkerCount - occupiedPositions);
  const requiresMultiplePrimaries = requirement.assignmentMode === "BULK_WORKFORCE" ||
    (requirement.businessModel === "GIG_WORK" && requirement.requiredWorkerCount > 1);
  if (remainingPrimaryPositions === 0) {
    throw new Error("All requested worker positions are already accepted or assigned");
  }

  const currentlyEligibleWorkers = await findMatchingWorkers(requirement);
  if (currentlyEligibleWorkers.length === 0) {
    if (requiresMultiplePrimaries) {
      const requiredPoolSize = remainingPrimaryPositions + requirement.backupPoolSize;
      throw new Error(`Insufficient candidates: 0 of ${requiredPoolSize} requested workers and backups are currently eligible.`);
    }
    throw new Error(await getRequirementMatchingExclusionSummary(requirement));
  }

  const candidates =
    await prisma.requirementCandidate.findMany({
    where: {
        requirementId,
      ...(miniAdminScope ? {
        requirement: miniAdminScope.requirementScope,
        ...(miniAdminScope.workerScope ? { workerProfile: miniAdminScope.workerScope } : {}),
      } : {}),
        workerProfileId: {
          in: currentlyEligibleWorkers.map((worker) => worker.workerProfileId),
        },

        status: { in: ["SHORTLISTED", "PRIMARY", "BACKUP"] },
      },

      orderBy: [
        {
          rank: "asc",
        },
        {
          matchScore: "desc",
        },
      ],
    });

  if (candidates.length === 0) {
    if (requiresMultiplePrimaries) {
      const requiredPoolSize = remainingPrimaryPositions + requirement.backupPoolSize;
      throw new Error(`The assignment pool needs ${requiredPoolSize} eligible candidates (${remainingPrimaryPositions} remaining workers plus ${requirement.backupPoolSize} backups), but none are in the recommendation pool. Generate matches and try again.`);
    }
    throw new Error(
      "Workers currently meet the matching criteria, but none has an unassigned candidate in the recommendation pool. Run matching again to refresh candidates."
    );
  }

  if (requiresMultiplePrimaries) {
    const requiredPoolSize = remainingPrimaryPositions + requirement.backupPoolSize;
    if (candidates.length < requiredPoolSize) {
      throw new Error(`Insufficient candidates for this requirement: ${candidates.length} of ${requiredPoolSize} requested workers and backups are available. Generate more matches or reduce the worker/backup counts before building the pool.`);
    }
  }

  // Preferred single:
  // only one worker should be PRIMARY.
  if (requirement.assignmentMode === "PREFERRED_SINGLE") {
    const preferredWorkerProfileId = requirement.preferredWorkerProfileId;
    if (!preferredWorkerProfileId) {
      throw new Error(
        "Preferred worker is required for preferred single assignment"
      );
    }

    const preferredCandidate =
      candidates.find(
        (candidate) =>
          candidate.workerProfileId === preferredWorkerProfileId
      );

    if (!preferredCandidate) {
      throw new Error(
        "Preferred worker is not available in the matching candidates"
      );
    }

    await prisma.$transaction(async (tx) => {
      const locked = await tx.requirement.updateMany({
        where: {
          AND: [
            { id: requirementId, status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"] } },
            ...(miniAdminScope ? [miniAdminScope.requirementScope] : []),
          ],
        },
        data: { updatedAt: new Date() },
      });
      if (locked.count !== 1) throw new Error("Requirement is no longer available in the assigned territory");

      const relationScope = miniAdminScope ? {
        requirement: miniAdminScope.requirementScope,
        ...(miniAdminScope.workerScope ? { workerProfile: miniAdminScope.workerScope } : {}),
      } : {};
      await tx.requirementCandidate.updateMany({
        where: {
          requirementId,
          ...relationScope,
          status: { in: ["PRIMARY", "BACKUP"] },
          workerProfileId: { not: preferredWorkerProfileId },
        },
        data: { status: "SHORTLISTED" },
      });

      const preferredUpdated = await tx.requirementCandidate.updateMany({
        where: { id: preferredCandidate.id, requirementId, ...relationScope },
        data: { status: "PRIMARY" },
      });
      if (preferredUpdated.count !== 1) throw new Error("Preferred worker candidate is no longer available");

      if (requirement.status !== "IN_PROGRESS") {
        await tx.requirement.update({ where: { id: requirementId }, data: { status: "CUSTOMER_REVIEW" } });
      }

      if (miniAdminScope) {
        await recordMiniAdminAction(tx, miniAdminScope.actorId, "REQUIREMENT_ASSIGNMENT_POOL_BUILT", "REQUIREMENT", requirementId, null, {
          before: { primaryCount: candidates.filter((candidate) => candidate.status === "PRIMARY").length, backupCount: candidates.filter((candidate) => candidate.status === "BACKUP").length },
          after: { primaryCount: 1, backupCount: 0, assignmentMode: requirement.assignmentMode },
        });
      } else if (userId) {
        await recordRequirementActivity(tx, {
          actorId: userId,
          actorRole: isAdmin ? "ADMIN" : requirementActor?.role ?? "ADMIN",
          action: "REQUIREMENT_ASSIGNMENT_POOL_BUILT",
          requirementId,
          previousStatus: requirement.status,
          newStatus: requirement.status === "IN_PROGRESS" ? "IN_PROGRESS" : "CUSTOMER_REVIEW",
          metadata: { primaryCount: 1, backupCount: 0, assignmentMode: requirement.assignmentMode },
        });
      }
    });
  } else {
    // Single-with-backup:
    // 1 PRIMARY + backupPoolSize BACKUP workers.
    //
    // Bulk workforce and multi-provider gig work use the requested number of
    // PRIMARY workers plus the configured backup pool.

    const primaryCount = requiresMultiplePrimaries
      ? remainingPrimaryPositions
      : Math.min(remainingPrimaryPositions, 1);

    const selectedCandidates =
      candidates.slice(
        0,
        primaryCount + requirement.backupPoolSize
      );

    const primaryCandidates =
      selectedCandidates.slice(0, primaryCount);

    const backupCandidates =
      selectedCandidates.slice(
        primaryCount,
        primaryCount + requirement.backupPoolSize
      );

    const selectedIds = new Set(
      selectedCandidates.map(
        (candidate) => candidate.id
      )
    );

    await prisma.$transaction(async (tx) => {
      const locked = await tx.requirement.updateMany({
        where: {
          AND: [
            { id: requirementId, status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"] } },
            ...(miniAdminScope ? [miniAdminScope.requirementScope] : []),
          ],
        },
        data: { updatedAt: new Date() },
      });
      if (locked.count !== 1) throw new Error("Requirement is no longer available in the assigned territory");
      const relationScope = miniAdminScope ? {
        requirement: miniAdminScope.requirementScope,
        ...(miniAdminScope.workerScope ? { workerProfile: miniAdminScope.workerScope } : {}),
      } : {};

      // Reset previous pool candidates that are
      // not part of the newly calculated pool.
      await tx.requirementCandidate.updateMany({
        where: {
          requirementId,
          ...relationScope,
          status: {
            in: [
              "PRIMARY",
              "BACKUP",
            ],
          },
          id: {
            notIn: Array.from(selectedIds),
          },
        },
        data: { status: "SHORTLISTED" },
      });

      if (primaryCandidates.length > 0) {
        await tx.requirementCandidate.updateMany({
          where: {
            requirementId,
            ...relationScope,
            id: {
              in: primaryCandidates.map(
                (candidate) => candidate.id
              ),
            },
          },
          data: {
            status: "PRIMARY",
          },
        });
      }

      if (backupCandidates.length > 0) {
        await tx.requirementCandidate.updateMany({
          where: {
            requirementId,
            ...relationScope,
            id: {
              in: backupCandidates.map(
                (candidate) => candidate.id
              ),
            },
          },
          data: {
            status: "BACKUP",
          },
        });
      }

      if (requirement.status !== "IN_PROGRESS") {
        await tx.requirement.update({ where: { id: requirementId }, data: { status: "CUSTOMER_REVIEW" } });
      }

      if (miniAdminScope) {
        await recordMiniAdminAction(tx, miniAdminScope.actorId, "REQUIREMENT_ASSIGNMENT_POOL_BUILT", "REQUIREMENT", requirementId, null, {
          before: { primaryCount: candidates.filter((candidate) => candidate.status === "PRIMARY").length, backupCount: candidates.filter((candidate) => candidate.status === "BACKUP").length },
          after: { primaryCount: primaryCandidates.length, backupCount: backupCandidates.length, assignmentMode: requirement.assignmentMode },
        });
      } else if (userId) {
        await recordRequirementActivity(tx, {
          actorId: userId,
          actorRole: isAdmin ? "ADMIN" : requirementActor?.role ?? "ADMIN",
          action: "REQUIREMENT_ASSIGNMENT_POOL_BUILT",
          requirementId,
          previousStatus: requirement.status,
          newStatus: requirement.status === "IN_PROGRESS" ? "IN_PROGRESS" : "CUSTOMER_REVIEW",
          metadata: { primaryCount: primaryCandidates.length, backupCount: backupCandidates.length, assignmentMode: requirement.assignmentMode },
        });
      }
    });
  }

  return prisma.requirementCandidate.findMany({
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
    offeredAt: true,
    acceptedAt: true,
    assignedAt: true,
    createdAt: true,
    updatedAt: true,

    workerProfile: {
      select: customerWorkerSelect,
    },
  },

  orderBy: [
    {
      status: "asc",
    },
    {
      rank: "asc",
    },
  ],
});
};

// ── Assign Requirement Worker ─────────────────────────────────────────────────

export const assignRequirementWorker = async (
  requirementId: string,
  workerProfileId: string,
  userId: string,
  isAdmin = false,
  replacementRequestId?: string,
  miniAdminScope?: MiniAdminRequirementScope
) => {
  if (miniAdminScope && (!miniAdminScope.actorId || !miniAdminScope.workerScope)) {
    throw new Error("Requirement scope, worker scope, and audit actor are required.");
  }
  const isReplacement = Boolean(replacementRequestId);
  if (!isReplacement) {
    throw new Error("Requirements are assigned after customer acceptance and worker confirmation");
  }
  const requirement = miniAdminScope
    ? await prisma.requirement.findFirst({ where: { AND: [{ id: requirementId }, miniAdminScope.requirementScope] } })
    : await prisma.requirement.findUnique({ where: { id: requirementId } });

  if (!requirement) {
    throw new Error("Requirement not found");
  }

  await assertRequirementOwner(userId, requirement, isAdmin);

  const allowedRequirementStatuses = isReplacement
    ? ACTIVE_REQUIREMENT_STATUSES
    : (["OPEN", "MATCHING"] as const);
  if (!allowedRequirementStatuses.includes(requirement.status as never)) {
    throw new Error(
      "Requirement is no longer available for assignment"
    );
  }

  // Preferred-single can ONLY assign
  // the explicitly selected worker.
  if (
    requirement.assignmentMode === "PREFERRED_SINGLE" &&
    requirement.preferredWorkerProfileId !==
      workerProfileId
  ) {
    throw new Error(
      "Only the preferred worker can be assigned to this requirement"
    );
  }

  const candidateInclude = {
    workerProfile: {
      include: {
        user: { select: { id: true, name: true, phone: true } },
        locations: { orderBy: [{ isPrimary: "desc" }, { city: "asc" }] },
      },
    },
  } satisfies Prisma.RequirementCandidateInclude;
  const candidate = miniAdminScope
    ? await prisma.requirementCandidate.findFirst({
        where: {
          AND: [
            { requirementId, workerProfileId },
            { requirement: miniAdminScope.requirementScope },
            { workerProfile: miniAdminScope.workerScope },
          ],
        },
        include: candidateInclude,
      })
    : await prisma.requirementCandidate.findUnique({
        where: { requirementId_workerProfileId: { requirementId, workerProfileId } },
        include: candidateInclude,
      });

  if (!candidate) {
    throw new Error(
      "Worker is not a candidate for this requirement"
    );
  }

  if (candidate.status === "ASSIGNED") {
    throw new Error(
      "Worker is already assigned to this requirement"
    );
  }

  if (candidate.status === "OFFERED") {
    throw new Error("Worker already has a pending offer");
  }

  if (
    requirement.assignmentMode === "BULK_WORKFORCE" &&
    candidate.status !== "PRIMARY" &&
    candidate.status !== "BACKUP"
  ) {
    throw new Error("Build the complete bulk assignment pool before sending offers");
  }

  if (!ASSIGNABLE_CANDIDATE_STATUSES.includes(candidate.status as never)) {
    throw new Error(
      "Worker is not eligible for assignment"
    );
  }

  const worker = candidate.workerProfile;

  if (!worker.isVerified) {
    throw new Error(
      "Worker is not verified"
    );
  }

  if (worker.isSuspended) {
    throw new Error(
      "Worker is suspended"
    );
  }

  if (!worker.isAvailable) {
    throw new Error(
      "Worker is currently unavailable"
    );
  }

  if (
    worker.experience <
    requirement.minExperience
  ) {
    throw new Error(
      "Worker does not meet the experience requirement"
    );
  }

  if (!workerMatchesRequirementLocation(worker, requirement)) {
    throw new Error("Worker no longer works in the required location");
  }

  const owningPartner =
    requirement.source === "PARTNER_CLIENT"
      ? await prisma.partnerProfile.findUnique({
          where: { userId: requirement.createdById },
          select: { id: true },
        })
      : null;

  const result = await prisma.$transaction(async (tx) => {
    // Lock the requirement row so concurrent offer and acceptance requests
    // see the same active-slot count.
    const locked = await tx.requirement.updateMany({
      where: miniAdminScope
        ? { AND: [{ id: requirementId, status: { in: [...allowedRequirementStatuses] } }, miniAdminScope.requirementScope] }
        : { id: requirementId, status: { in: [...allowedRequirementStatuses] } },
      data: { updatedAt: new Date() },
    });
    if (locked.count !== 1) {
      throw new Error("Requirement is no longer available for assignment");
    }

    const freshCandidate = miniAdminScope
      ? await tx.requirementCandidate.findFirst({
          where: {
            AND: [
              { id: candidate.id },
              { requirement: miniAdminScope.requirementScope },
              { workerProfile: miniAdminScope.workerScope },
            ],
          },
        })
      : await tx.requirementCandidate.findUnique({ where: { id: candidate.id } });
    if (
      !freshCandidate ||
      !ASSIGNABLE_CANDIDATE_STATUSES.includes(freshCandidate.status as never)
    ) {
      throw new Error("Worker is not eligible for assignment");
    }
    if (
      requirement.assignmentMode === "BULK_WORKFORCE" &&
      freshCandidate.status !== "PRIMARY" &&
      freshCandidate.status !== "BACKUP"
    ) {
      throw new Error("Build the complete bulk assignment pool before sending offers");
    }

    // Recheck and lock the candidate worker inside the same transaction so
    // an offer cannot be sent after another workflow has claimed the worker.
    const workerLockWhere: Prisma.WorkerProfileWhereInput = {
      id: freshCandidate.workerProfileId,
      isVerified: true,
      isSuspended: false,
      isAvailable: true,
    };
    const workerLock = await tx.workerProfile.updateMany({
      where: miniAdminScope
        ? { AND: [workerLockWhere, miniAdminScope.workerScope] }
        : workerLockWhere,
      data: { updatedAt: new Date() },
    });
    if (workerLock.count !== 1) {
      throw new Error("Worker is currently unavailable");
    }

    const [activeBooking, activeRequirementAssignment] = await Promise.all([
      tx.booking.findFirst({
        where: {
          workerId: worker.userId,
          status: { in: ["ACCEPTED", "IN_PROGRESS"] },
        },
        select: { id: true },
      }),
      tx.requirementCandidate.findFirst({
        where: {
          workerProfileId: freshCandidate.workerProfileId,
          status: "ASSIGNED",
          replacementRequestsCurrent: { none: { status: "RESOLVED" } },
          requirement: { status: { in: [...ACTIVE_REQUIREMENT_STATUSES] } },
        },
        select: { id: true },
      }),
    ]);
    if (activeBooking || activeRequirementAssignment) {
      throw new Error("Worker already has an active assignment");
    }

    let replacementRequest = null;
    if (replacementRequestId) {
      replacementRequest = await tx.replacementRequest.findFirst({
        where: {
          id: replacementRequestId,
          requirementId,
          status: "OPEN",
          replacementCandidateId: null,
          currentAssignmentCandidate: {
            status: "ASSIGNED",
            ...(miniAdminScope ? { workerProfile: miniAdminScope.workerScope } : {}),
            replacementRequestsCurrent: {
              none: { status: "RESOLVED" },
            },
          },
        },
        include: {
          currentAssignmentCandidate: {
            select: { id: true },
          },
        },
      });
      if (!replacementRequest) {
        throw new Error("Replacement request is no longer open");
      }
    }

    const activeAssignments = await tx.requirementCandidate.findMany({
      where: {
        requirementId,
        status: "ASSIGNED",
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
        ...(miniAdminScope ? { requirement: miniAdminScope.requirementScope, workerProfile: miniAdminScope.workerScope } : {}),
      },
      select: { id: true },
    });
    if (!isReplacement && activeAssignments.length >= requirement.requiredWorkerCount) {
      throw new Error("Required worker count has already been filled");
    }
    if (activeAssignments.length > requirement.requiredWorkerCount) {
      throw new Error("Requirement already has more assignments than required");
    }

    const updated = await tx.requirementCandidate.updateMany({
      where: {
        id: freshCandidate.id,
        status: { in: [...ASSIGNABLE_CANDIDATE_STATUSES] },
        ...(miniAdminScope ? { requirement: miniAdminScope.requirementScope, workerProfile: miniAdminScope.workerScope } : {}),
      },
      data: {
        status: "OFFERED",
        offeredAt: new Date(),
        ...(freshCandidate.partnerId
          ? {}
          : {
              partnerId: owningPartner?.id ?? worker.partnerId ?? null,
            }),
      },
    });
    if (updated.count !== 1) {
      throw new Error("Worker is no longer eligible for assignment");
    }

    if (replacementRequest) {
      const requestUpdated = await tx.replacementRequest.updateMany({
        where: {
          id: replacementRequest.id,
          status: "OPEN",
          replacementCandidateId: null,
        },
        data: {
          status: "OFFERED",
          replacementCandidateId: freshCandidate.id,
        },
      });
      if (requestUpdated.count !== 1) {
        throw new Error("Replacement request is no longer open");
      }
    }

    if (miniAdminScope) {
      await recordMiniAdminAction(
        tx,
        miniAdminScope.actorId,
        "REQUIREMENT_WORKER_OFFERED",
        "REQUIREMENT_CANDIDATE",
        freshCandidate.id,
        null,
        {
          requirementId,
          workerProfileId: freshCandidate.workerProfileId,
          before: { candidateStatus: freshCandidate.status },
          after: { candidateStatus: "OFFERED" },
          ...(replacementRequestId ? { replacementRequestId } : {}),
        }
      );
    }

    return freshCandidate.id;
  });

  const candidateScope = miniAdminScope
    ? { AND: [{ id: result }, { requirement: miniAdminScope.requirementScope }, { workerProfile: miniAdminScope.workerScope }] }
    : { id: result };
  return prisma.requirementCandidate.findFirst({
    where: candidateScope,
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
      createdAt: true,
      updatedAt: true,
      workerProfile: { select: customerWorkerSelect },
    },
  });
};

export const requestAssignmentReplacement = async (
  requirementId: string,
  candidateId: string,
  userId: string,
  reason: string,
  isAdmin = false,
  miniAdminScope?: MiniAdminRequirementScope
) => {
  if (miniAdminScope && (!miniAdminScope.actorId || !miniAdminScope.workerScope)) {
    throw new Error("Requirement scope, worker scope, and audit actor are required.");
  }
  const requirement = miniAdminScope
    ? await prisma.requirement.findFirst({ where: { AND: [{ id: requirementId }, miniAdminScope.requirementScope] } })
    : await prisma.requirement.findUnique({ where: { id: requirementId } });
  if (!requirement) throw new Error("Requirement not found");
  await assertRequirementOwner(userId, requirement, isAdmin);

  const normalizedReason = reason.trim();
  if (normalizedReason.length < 3) {
    throw new Error("Replacement reason is required");
  }

  return prisma.$transaction(async (tx) => {
    const locked = await tx.requirement.updateMany({
      where: miniAdminScope
        ? { AND: [{ id: requirementId, status: { in: [...ACTIVE_REQUIREMENT_STATUSES] } }, miniAdminScope.requirementScope] }
        : { id: requirementId, status: { in: [...ACTIVE_REQUIREMENT_STATUSES] } },
      data: { updatedAt: new Date() },
    });
    if (locked.count !== 1) {
      throw new Error("Requirement is no longer active");
    }

    const currentAssignment = await tx.requirementCandidate.findFirst({
      where: {
        id: candidateId,
        requirementId,
        ...(miniAdminScope ? { requirement: miniAdminScope.requirementScope, workerProfile: miniAdminScope.workerScope } : {}),
        status: "ASSIGNED",
        replacementRequestsCurrent: {
          none: { status: { in: ["OPEN", "OFFERED", "RESOLVED"] } },
        },
      },
      select: { id: true },
    });
    if (!currentAssignment) {
      throw new Error("Only an active confirmed assignment can be replaced");
    }

    const request = await tx.replacementRequest.create({
      data: {
        requirementId,
        currentAssignmentCandidateId: currentAssignment.id,
        requestedById: userId,
        reason: normalizedReason,
      },
      include: {
        currentAssignmentCandidate: {
          select: {
            id: true,
            workerProfile: { select: customerWorkerSelect },
          },
        },
      },
    });
    if (miniAdminScope) {
      await recordMiniAdminAction(
        tx,
        miniAdminScope.actorId,
        "ASSIGNMENT_REPLACEMENT_REQUESTED",
        "REPLACEMENT_REQUEST",
        request.id,
        normalizedReason,
        { requirementId, currentAssignmentCandidateId: currentAssignment.id, after: { status: "OPEN" } }
      );
    }
    return request;
  });
};

export const cancelAssignmentReplacement = async (
  requirementId: string,
  replacementRequestId: string,
  userId: string,
  isAdmin = false,
  miniAdminScope?: MiniAdminRequirementScope
) => {
  if (miniAdminScope && (!miniAdminScope.actorId || !miniAdminScope.workerScope)) {
    throw new Error("Requirement scope, worker scope, and audit actor are required.");
  }
  const requirement = miniAdminScope
    ? await prisma.requirement.findFirst({ where: { AND: [{ id: requirementId }, miniAdminScope.requirementScope] } })
    : await prisma.requirement.findUnique({ where: { id: requirementId } });
  if (!requirement) throw new Error("Requirement not found");
  await assertRequirementOwner(userId, requirement, isAdmin);

  return prisma.$transaction(async (tx) => {
    const locked = await tx.requirement.updateMany({
      where: miniAdminScope
        ? { AND: [{ id: requirementId, status: { in: [...ACTIVE_REQUIREMENT_STATUSES] } }, miniAdminScope.requirementScope] }
        : { id: requirementId, status: { in: [...ACTIVE_REQUIREMENT_STATUSES] } },
      data: { updatedAt: new Date() },
    });
    if (locked.count !== 1) {
      throw new Error("Requirement is no longer active");
    }

    const request = await tx.replacementRequest.findFirst({
      where: {
        id: replacementRequestId,
        requirementId,
        status: { in: ["OPEN", "OFFERED"] },
        ...(miniAdminScope ? {
          requirement: miniAdminScope.requirementScope,
          currentAssignmentCandidate: { workerProfile: miniAdminScope.workerScope },
          OR: [
            { replacementCandidateId: null },
            { replacementCandidate: { workerProfile: miniAdminScope.workerScope } },
          ],
        } : {}),
      },
      select: { id: true, replacementCandidateId: true, status: true },
    });
    if (!request) throw new Error("Replacement request is no longer open");

    const updated = await tx.replacementRequest.updateMany({
      where: {
        id: request.id,
        status: { in: ["OPEN", "OFFERED"] },
        ...(miniAdminScope ? {
          requirement: miniAdminScope.requirementScope,
          currentAssignmentCandidate: { workerProfile: miniAdminScope.workerScope },
          OR: [
            { replacementCandidateId: null },
            { replacementCandidate: { workerProfile: miniAdminScope.workerScope } },
          ],
        } : {}),
      },
      data: { status: "CANCELLED" },
    });
    if (updated.count !== 1) {
      throw new Error("Replacement request is no longer open");
    }

    if (request.replacementCandidateId) {
      await tx.requirementCandidate.updateMany({
        where: {
          id: request.replacementCandidateId,
          status: "OFFERED",
          ...(miniAdminScope ? {
            requirement: miniAdminScope.requirementScope,
            workerProfile: miniAdminScope.workerScope,
          } : {}),
        },
        data: { status: "EXPIRED", expiredAt: new Date() },
      });
    }

    if (miniAdminScope) {
      await recordMiniAdminAction(
        tx,
        miniAdminScope.actorId,
        "ASSIGNMENT_REPLACEMENT_CANCELLED",
        "REPLACEMENT_REQUEST",
        request.id,
        null,
        { requirementId, replacementCandidateId: request.replacementCandidateId, before: { status: request.status }, after: { status: "CANCELLED" } }
      );
    }

    return tx.replacementRequest.findUnique({
      where: { id: request.id },
      include: {
        currentAssignmentCandidate: {
          select: { id: true, workerProfile: { select: customerWorkerSelect } },
        },
        replacementCandidate: {
          select: { id: true, workerProfile: { select: customerWorkerSelect } },
        },
      },
    });
  });
};
