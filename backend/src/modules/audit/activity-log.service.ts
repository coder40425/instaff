import { Prisma } from "@prisma/client";

export type RequirementActivityInput = {
  actorId: string;
  actorRole: string;
  action: string;
  requirementId: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  reason?: string | null;
  nextFollowUpAt?: Date | null;
  metadata?: Prisma.InputJsonObject;
};

export const recordRequirementActivity = (
  tx: Prisma.TransactionClient,
  input: RequirementActivityInput
) => tx.activityLog.create({
  data: {
    actorId: input.actorId,
    actorRole: input.actorRole,
    action: input.action,
    entityType: "REQUIREMENT",
    entityId: input.requirementId,
    previousStatus: input.previousStatus ?? null,
    newStatus: input.newStatus ?? null,
    reason: input.reason ?? null,
    nextFollowUpAt: input.nextFollowUpAt ?? null,
    metadata: input.metadata,
  },
});

export const recordMiniAdminAction = (
  tx: Prisma.TransactionClient,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
  reason: string | null,
  metadata: Prisma.InputJsonObject
) => tx.activityLog.create({
  data: {
    actorId,
    actorRole: "MINI_ADMIN",
    action,
    entityType,
    entityId,
    reason,
    previousStatus: typeof metadata.before === "object" && metadata.before && "status" in metadata.before
      ? String(metadata.before.status)
      : null,
    newStatus: typeof metadata.after === "object" && metadata.after && "status" in metadata.after
      ? String(metadata.after.status)
      : null,
    nextFollowUpAt: null,
    metadata,
  },
});
