import express from "express";
import { authMiddleware } from "../../middleware/authMiddleware";
import { authorizeRoles } from "../../middleware/roleMiddleware";
import {
  approveMiniAdminWorkerHandler,
  approveMiniAdminPartnerDocumentHandler,
  approveMiniAdminPartnerSubmissionHandler,
  cancelMiniAdminBookingHandler,
  forceCompleteMiniAdminBookingHandler,
  getMiniAdminComplaintsHandler,
  getMiniAdminBookingHandler,
  getMiniAdminBookingsHandler,
  getMiniAdminDashboardHandler,
  getMiniAdminRequirementHandler,
  getMiniAdminRequirementsHandler,
  getMiniAdminPendingWorkersHandler,
  getMiniAdminPartnerDetailsHandler,
  getMiniAdminPartnersHandler,
  getMiniAdminReplacementCandidatesHandler,
  getMiniAdminWorkerHandler,
  getMiniAdminWorkersHandler,
  generateMiniAdminRequirementMatchesHandler,
  buildMiniAdminAssignmentPoolHandler,
  assignMiniAdminRequirementWorkerHandler,
  requestMiniAdminAssignmentReplacementHandler,
  cancelMiniAdminAssignmentReplacementHandler,
  reactivateMiniAdminWorkerHandler,
  rejectMiniAdminPartnerDocumentHandler,
  rejectMiniAdminPartnerSubmissionHandler,
  reassignMiniAdminBookingHandler,
  rejectMiniAdminComplaintHandler,
  resolveMiniAdminComplaintHandler,
  rejectMiniAdminWorkerHandler,
  suspendMiniAdminWorkerHandler,
  updateMiniAdminPartnerStatusHandler,
  designateMiniAdminRequirementCandidateHandler,
  verifyMiniAdminRequirementCandidateHandler,
  transitionMiniAdminRequirementDutyHandler,
} from "./mini-admin.controller";

const router = express.Router();

router.use(authMiddleware, authorizeRoles("MINI_ADMIN"));
router.get("/me", getMiniAdminDashboardHandler);
router.get("/workers/pending", getMiniAdminPendingWorkersHandler);
router.get("/workers", getMiniAdminWorkersHandler);
router.get("/workers/:userId", getMiniAdminWorkerHandler);
router.patch("/workers/:userId/approve", approveMiniAdminWorkerHandler);
router.patch("/workers/:userId/reject", rejectMiniAdminWorkerHandler);
router.patch("/workers/:userId/suspend", suspendMiniAdminWorkerHandler);
router.patch("/workers/:userId/reactivate", reactivateMiniAdminWorkerHandler);
router.get("/partners", getMiniAdminPartnersHandler);
router.get("/partners/:partnerProfileId/verification", getMiniAdminPartnerDetailsHandler);
router.patch("/partners/:partnerProfileId/status", updateMiniAdminPartnerStatusHandler);
router.patch("/partners/:partnerProfileId/submissions/:submissionId/approve", approveMiniAdminPartnerSubmissionHandler);
router.patch("/partners/:partnerProfileId/submissions/:submissionId/reject", rejectMiniAdminPartnerSubmissionHandler);
router.patch("/partners/:partnerProfileId/documents/:documentId/approve", approveMiniAdminPartnerDocumentHandler);
router.patch("/partners/:partnerProfileId/documents/:documentId/reject", rejectMiniAdminPartnerDocumentHandler);
router.get("/complaints", getMiniAdminComplaintsHandler);
router.patch("/complaints/:complaintId/resolve", resolveMiniAdminComplaintHandler);
router.patch("/complaints/:complaintId/reject", rejectMiniAdminComplaintHandler);
router.get("/bookings", getMiniAdminBookingsHandler);
router.get("/bookings/:bookingId", getMiniAdminBookingHandler);
router.get("/bookings/:bookingId/replacement-candidates", getMiniAdminReplacementCandidatesHandler);
router.patch("/bookings/:bookingId/complete", forceCompleteMiniAdminBookingHandler);
router.patch("/bookings/:bookingId/cancel", cancelMiniAdminBookingHandler);
router.patch("/bookings/:bookingId/reassign", reassignMiniAdminBookingHandler);
router.get("/requirements", getMiniAdminRequirementsHandler);
router.post("/requirements/:requirementId/match", generateMiniAdminRequirementMatchesHandler);
router.post("/requirements/:requirementId/assignment-pool", buildMiniAdminAssignmentPoolHandler);
router.post("/requirements/:requirementId/assign", assignMiniAdminRequirementWorkerHandler);
router.post("/requirements/:requirementId/candidates/:candidateId/replacements", requestMiniAdminAssignmentReplacementHandler);
router.patch("/requirements/:requirementId/candidates/:candidateId/verify", verifyMiniAdminRequirementCandidateHandler);
router.patch("/requirements/:requirementId/candidates/:candidateId/designation", designateMiniAdminRequirementCandidateHandler);
router.patch("/requirements/:requirementId/candidates/:candidateId/duty", transitionMiniAdminRequirementDutyHandler);
router.patch("/requirements/:requirementId/replacements/:replacementRequestId/cancel", cancelMiniAdminAssignmentReplacementHandler);
router.get("/requirements/:requirementId", getMiniAdminRequirementHandler);

export default router;
