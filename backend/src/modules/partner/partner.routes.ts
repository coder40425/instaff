import express from "express";
import { authMiddleware } from "../../middleware/authMiddleware";
import { authorizeRoles } from "../../middleware/roleMiddleware";
import {
  associatedWorkers,
  dashboardSummary,
  deleteAssociatedWorker,
  ownProfile,
  updateOwnProfile,
  inviteWorker,
  revokeWorkerInvitation,
  workerInvitations,
} from "./partner.controller";
import { requireApprovedPartner } from "../../middleware/partnerMiddleware";

const router = express.Router();

router.use(authMiddleware, authorizeRoles("PARTNER"));

// Pending Partners can view their own approval status.
router.get("/profile", ownProfile);
router.put("/profile", updateOwnProfile);

// Worker association is an operational capability and requires approval.
router.get("/dashboard-summary", requireApprovedPartner, dashboardSummary);
router.get("/workers", requireApprovedPartner, associatedWorkers);
router.get("/worker-invitations", requireApprovedPartner, workerInvitations);
router.post("/worker-invitations", requireApprovedPartner, inviteWorker);
router.post("/worker-invitations/:invitationId/revoke", requireApprovedPartner, revokeWorkerInvitation);
router.delete(
  "/workers/:workerProfileId",
  requireApprovedPartner,
  deleteAssociatedWorker
);

export default router;
