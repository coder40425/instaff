import express from "express";

import { authMiddleware } from "../../middleware/authMiddleware";
import { authorizeRoles } from "../../middleware/roleMiddleware";

import {
  getCrmOverviewHandler,
  getCrmRequirementsHandler,
  getCrmRequirementByIdHandler,
  getCrmRequirementPipelineHandler,
  generateCrmMatchesHandler,
  buildCrmAssignmentPoolHandler,
  verifyCrmRequirementCandidateHandler,
  designateCrmRequirementCandidateHandler,
  transitionCrmRequirementDutyHandler,
} from "./crm.controller";

const router = express.Router();

/* =========================================================
   CRM ACCESS
   CRM is an ADMIN operational module.
========================================================= */

router.use(
  authMiddleware,
  authorizeRoles("ADMIN")
);

/* =========================================================
   OVERVIEW
========================================================= */

router.get(
  "/overview",
  getCrmOverviewHandler
);

/* =========================================================
   REQUIREMENTS
========================================================= */

router.get(
  "/requirements",
  getCrmRequirementsHandler
);

router.get(
  "/requirements/:id",
  getCrmRequirementByIdHandler
);

router.get(
  "/requirements/:id/pipeline",
  getCrmRequirementPipelineHandler
);

/* =========================================================
   MATCHING
========================================================= */

router.post(
  "/requirements/:id/match",
  generateCrmMatchesHandler
);

/* =========================================================
   ASSIGNMENT
========================================================= */

router.post(
  "/requirements/:id/assignment-pool",
  buildCrmAssignmentPoolHandler
);

router.patch("/requirements/:id/candidates/:candidateId/verify", verifyCrmRequirementCandidateHandler);
router.patch("/requirements/:id/candidates/:candidateId/designation", designateCrmRequirementCandidateHandler);
router.patch("/requirements/:id/candidates/:candidateId/duty", transitionCrmRequirementDutyHandler);

export default router;
