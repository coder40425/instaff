import express from "express";
import {
  login,
  register,
  validateMiniAdminInvitation,
  acceptMiniAdminInvitationHandler,
} from "./auth.controller";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/mini-admin/invitations/validate", validateMiniAdminInvitation);
router.post("/mini-admin/invitations/accept", acceptMiniAdminInvitationHandler);

export default router;
