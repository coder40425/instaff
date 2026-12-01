import { Prisma } from "@prisma/client";

export const recordMiniAdminAction = (
  tx: Prisma.TransactionClient,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
  reason: string | null,
  metadata: Prisma.InputJsonObject
) => tx.activityLog.create({
  data: { actorId, actorRole: "MINI_ADMIN", action, entityType, entityId, reason, metadata },
});
