import express from "express";
import { authMiddleware } from "../../middleware/authMiddleware";
import { authorizeRoles } from "../../middleware/roleMiddleware";

import {
  createProfile,
  earnings,
  getCategories,
  getPlatformPaymentInfoHandler,
  getProfile,
  getWallet,
  updateProfile,
  updateWorkerLocation,
  toggleAvailability,
  getWorkerLocationsHandler,
addWorkerLocationHandler,
deleteWorkerLocationHandler,
setPrimaryWorkerLocationHandler,
getWorkerRequirementOffersHandler,
acceptWorkerRequirementOfferHandler,
rejectWorkerRequirementOfferHandler,
getWorkerPartnerAssociationHandler,
updateWorkerRequirementProgressHandler,
confirmWorkerRequirementCandidateHandler,
} from "./worker.controller";

const router = express.Router();

// ── Public ────────────────────────────────────────────────────────────────────
router.get("/categories", getCategories);

// ── Worker-authenticated ──────────────────────────────────────────────────────
router.use(authMiddleware, authorizeRoles("WORKER"));

router.post("/profile", createProfile);
router.get("/profile", getProfile);
router.put("/profile", updateProfile);
router.patch("/availability", toggleAvailability);
router.patch("/location", updateWorkerLocation);
router.get("/earnings", earnings);
router.get("/wallet", getWallet);
router.get("/payment-info", getPlatformPaymentInfoHandler);

router.get(
  "/locations",
  getWorkerLocationsHandler
);

router.post(
  "/locations",
  addWorkerLocationHandler
);

router.delete(
  "/locations/:locationId",
  deleteWorkerLocationHandler
);

router.patch(
  "/locations/:locationId/primary",
  setPrimaryWorkerLocationHandler
);

router.get(
  "/requirements/offers",
  getWorkerRequirementOffersHandler
);

router.get(
  "/partner",
  getWorkerPartnerAssociationHandler
);

router.post(
  "/requirements/offers/:candidateId/accept",
  acceptWorkerRequirementOfferHandler
);

router.post(
  "/requirements/offers/:candidateId/final-confirm",
  confirmWorkerRequirementCandidateHandler
);

router.post(
  "/requirements/offers/:candidateId/reject",
  rejectWorkerRequirementOfferHandler
);

router.post("/requirements/offers/:candidateId/interest", (req, _res, next) => {
  req.params.action = "INTERESTED";
  next();
}, updateWorkerRequirementProgressHandler);

router.post("/requirements/offers/:candidateId/availability-confirmation", (req, _res, next) => {
  req.params.action = "AVAILABILITY_CONFIRMED";
  next();
}, updateWorkerRequirementProgressHandler);

export default router;
