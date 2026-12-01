import express from "express";
import { authMiddleware } from "../../middleware/authMiddleware";
import { authorizeRoles } from "../../middleware/roleMiddleware";
import {
  createCategoryHandler,
  createSubCategoryHandler,
  getAdminCategories,
  updateCategoryHandler,
  updateSubCategoryHandler,
} from "../categories/category.controller";

import {
  pendingPartners, allPartners, approvePartnerHandler, rejectPartnerHandler,
  suspendPartnerHandler, reactivatePartnerHandler, partnerVerificationDetails,
  approvePartnerSubmissionHandler, rejectPartnerSubmissionHandler,
  approvePartnerDocumentHandler, rejectPartnerDocumentHandler,
  pendingWorkers, approveWorkerHandler, rejectWorkerHandler,
  suspendWorkerHandler, reactivateWorkerHandler,
  bookings, analytics,
  reassignBookingHandler, forceCancelBookingHandler, forceCompleteBookingHandler,
  replacementCandidates,
  getPaymentInfo, updatePaymentInfo,
  workerWallets, settleWallet, workerWalletDetail,
  miniAdminAuditLogs,
} from "./admin.controller";
import {
  createTerritoryHandler,
  createMiniAdminHandler,
  deactivateMiniAdminHandler,
  getMiniAdminTerritories,
  getMiniAdmins,
  setTerritoryActiveHandler,
  updateMiniAdminTerritoriesHandler,
} from "./mini-admin.controller";

const router = express.Router();

router.use(authMiddleware, authorizeRoles("ADMIN"));

// Mini Admin accounts
router.get("/mini-admins/territories", getMiniAdminTerritories);
router.post("/mini-admins/territories", createTerritoryHandler);
router.patch("/mini-admins/territories/:territoryId/status", setTerritoryActiveHandler);
router.get("/mini-admins", getMiniAdmins);
router.post("/mini-admins", createMiniAdminHandler);
router.put("/mini-admins/:userId/territories", updateMiniAdminTerritoriesHandler);
router.patch("/mini-admins/:userId/deactivate", deactivateMiniAdminHandler);
router.get("/activity-logs/mini-admins", miniAdminAuditLogs);

// Categories
router.get("/categories", getAdminCategories);
router.post("/categories", createCategoryHandler);
router.patch("/categories/:id", updateCategoryHandler);
router.post("/categories/:categoryId/subcategories", createSubCategoryHandler);
router.patch("/subcategories/:id", updateSubCategoryHandler);

// Partners
router.get("/partners", allPartners);
router.get("/partners/pending", pendingPartners);
router.patch("/partners/:partnerProfileId/approve", approvePartnerHandler);
router.patch("/partners/:partnerProfileId/reject", rejectPartnerHandler);
router.patch("/partners/:partnerProfileId/suspend", suspendPartnerHandler);
router.patch("/partners/:partnerProfileId/reactivate", reactivatePartnerHandler);
router.get("/partners/:partnerProfileId/verification", partnerVerificationDetails);
router.patch(
  "/partners/:partnerProfileId/submissions/:submissionId/approve",
  approvePartnerSubmissionHandler
);
router.patch(
  "/partners/:partnerProfileId/submissions/:submissionId/reject",
  rejectPartnerSubmissionHandler
);
router.patch(
  "/partners/:partnerProfileId/documents/:documentId/approve",
  approvePartnerDocumentHandler
);
router.patch(
  "/partners/:partnerProfileId/documents/:documentId/reject",
  rejectPartnerDocumentHandler
);

// Workers
router.get("/workers/pending", pendingWorkers);
router.patch("/workers/:userId/approve", approveWorkerHandler);
router.patch("/workers/:userId/reject", rejectWorkerHandler);
router.patch("/workers/:userId/suspend", suspendWorkerHandler);
router.patch("/workers/:userId/reactivate", reactivateWorkerHandler);

// Bookings
router.get("/bookings", bookings);
router.patch("/bookings/:id/complete", forceCompleteBookingHandler);
router.patch("/bookings/:id/cancel", forceCancelBookingHandler);
router.patch("/bookings/:id/reassign", reassignBookingHandler);
router.get("/bookings/:id/replacement-candidates", replacementCandidates);

// Analytics
router.get("/analytics", analytics);

// Payment Info
router.get("/payment-info", getPaymentInfo);
router.put("/payment-info", updatePaymentInfo);

// Wallets
router.get("/wallets", workerWallets);
router.get("/wallets/:workerProfileId", workerWalletDetail);
router.patch("/wallets/:workerProfileId/settle", settleWallet);

export default router;
