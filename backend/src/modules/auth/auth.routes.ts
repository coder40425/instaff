import express from "express";
import {
  login,
  register,
  validateMiniAdminInvitation,
  acceptMiniAdminInvitationHandler,
  validatePartnerWorkerInvitation,
  acceptPartnerWorkerInvitationHandler,
} from "./auth.controller";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/mini-admin/invitations/validate", validateMiniAdminInvitation);
router.post("/mini-admin/invitations/accept", acceptMiniAdminInvitationHandler);
router.post("/partner/worker-invitations/validate", validatePartnerWorkerInvitation);
router.post("/partner/worker-invitations/accept", acceptPartnerWorkerInvitationHandler);

export default router;
