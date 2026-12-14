import { Response } from "express";
import { ZodError, z } from "zod";
import { AuthRequest } from "../../middleware/authMiddleware";
import {
  approveMiniAdminWorker,
  approveMiniAdminPartnerDocument,
  approveMiniAdminPartnerSubmission,
  cancelMiniAdminBooking,
  forceCompleteMiniAdminBooking,
  getMiniAdminBooking,
  getMiniAdminBookings,
  getMiniAdminDashboard,
  getMiniAdminComplaints,
  getMiniAdminPartnerDetails,
  getMiniAdminPartners,
  getMiniAdminReplacementCandidates,
  getMiniAdminRequirement,
  getMiniAdminRequirements,
  getMiniAdminWorker,
  getMiniAdminWorkers,
  generateMiniAdminRequirementMatches,
  buildMiniAdminAssignmentPool,
  assignMiniAdminRequirementWorker,
  requestMiniAdminAssignmentReplacement,
  cancelMiniAdminAssignmentReplacement,
  MiniAdminError,
  reactivateMiniAdminWorker,
  rejectMiniAdminWorker,
  rejectMiniAdminPartnerDocument,
  rejectMiniAdminPartnerSubmission,
  suspendMiniAdminWorker,
  reassignMiniAdminBooking,
  updateMiniAdminPartnerStatus,
  updateMiniAdminComplaint,
  designateMiniAdminRequirementCandidate,
  verifyMiniAdminRequirementCandidate,
  transitionMiniAdminRequirementDuty,
} from "./mini-admin.service";
import { miniAdminPartnerStatusSchema } from "./mini-admin.validation";

const errorResponse = (res: Response, error: unknown) => {
  const status = error instanceof MiniAdminError ? error.statusCode : error instanceof ZodError ? 400 : 500;
  const message = error instanceof MiniAdminError
    ? error.message
    : error instanceof ZodError
      ? error.issues[0]?.message || "Invalid request."
      : "Unable to complete Mini Admin request.";
  return res.status(status).json({ success: false, message });
};

export const getMiniAdminDashboardHandler = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    return res.json({ success: true, data: await getMiniAdminDashboard(userId) });
  } catch (error) {
    const status = error instanceof MiniAdminError ? error.statusCode : 500;
    return res.status(status).json({
      success: false,
      message: error instanceof MiniAdminError ? error.message : "Unable to load Mini Admin dashboard.",
    });
  }
};

const requireMiniAdminId = (req: AuthRequest, res: Response) => {
  const userId = req.user?.userId;
  if (!userId) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return null;
  }
  return userId;
};

export const getMiniAdminWorkersHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminWorkers(userId, req.query.status ?? "all");
    return res.json({ success: true, count: data.length, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const getMiniAdminPendingWorkersHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminWorkers(userId, "pending");
    return res.json({ success: true, count: data.length, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const getMiniAdminWorkerHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminWorker(userId, String(req.params.userId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const approveMiniAdminWorkerHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await approveMiniAdminWorker(userId, String(req.params.userId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const rejectMiniAdminWorkerHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await rejectMiniAdminWorker(userId, String(req.params.userId), req.body);
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const suspendMiniAdminWorkerHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await suspendMiniAdminWorker(userId, String(req.params.userId), req.body);
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const reactivateMiniAdminWorkerHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await reactivateMiniAdminWorker(userId, String(req.params.userId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const getMiniAdminPartnersHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminPartners(userId);
    return res.json({ success: true, count: data.length, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const getMiniAdminPartnerDetailsHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminPartnerDetails(userId, String(req.params.partnerProfileId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const updateMiniAdminPartnerStatusHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const { action } = miniAdminPartnerStatusSchema.parse(req.body);
    const data = await updateMiniAdminPartnerStatus(userId, String(req.params.partnerProfileId), action);
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const approveMiniAdminPartnerSubmissionHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await approveMiniAdminPartnerSubmission(userId, String(req.params.partnerProfileId), String(req.params.submissionId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const rejectMiniAdminPartnerSubmissionHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await rejectMiniAdminPartnerSubmission(userId, String(req.params.partnerProfileId), String(req.params.submissionId), req.body);
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const approveMiniAdminPartnerDocumentHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await approveMiniAdminPartnerDocument(userId, String(req.params.partnerProfileId), String(req.params.documentId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const rejectMiniAdminPartnerDocumentHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await rejectMiniAdminPartnerDocument(userId, String(req.params.partnerProfileId), String(req.params.documentId), req.body);
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const getMiniAdminComplaintsHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminComplaints(userId);
    return res.json({ success: true, count: data.length, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

const updateComplaintHandler = async (req: AuthRequest, res: Response, action: "resolve" | "reject") => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await updateMiniAdminComplaint(userId, String(req.params.complaintId), action, req.body);
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const resolveMiniAdminComplaintHandler = (req: AuthRequest, res: Response) => updateComplaintHandler(req, res, "resolve");
export const rejectMiniAdminComplaintHandler = (req: AuthRequest, res: Response) => updateComplaintHandler(req, res, "reject");

export const getMiniAdminBookingsHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminBookings(userId);
    return res.json({ success: true, count: data.length, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const getMiniAdminBookingHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminBooking(userId, String(req.params.bookingId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const forceCompleteMiniAdminBookingHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await forceCompleteMiniAdminBooking(userId, String(req.params.bookingId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const cancelMiniAdminBookingHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await cancelMiniAdminBooking(userId, String(req.params.bookingId), req.body?.reason);
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const getMiniAdminReplacementCandidatesHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminReplacementCandidates(userId, String(req.params.bookingId));
    return res.json({ success: true, count: data.length, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const reassignMiniAdminBookingHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await reassignMiniAdminBooking(userId, String(req.params.bookingId), req.body);
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const getMiniAdminRequirementsHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminRequirements(userId);
    return res.json({ success: true, count: data.length, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const getMiniAdminRequirementHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await getMiniAdminRequirement(userId, String(req.params.requirementId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

const runMiniAdminRequirementAction = async (
  req: AuthRequest,
  res: Response,
  operation: (userId: string, requirementId: string) => Promise<unknown>
) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await operation(userId, String(req.params.requirementId));
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const generateMiniAdminRequirementMatchesHandler = (req: AuthRequest, res: Response) =>
  runMiniAdminRequirementAction(req, res, generateMiniAdminRequirementMatches);

export const buildMiniAdminAssignmentPoolHandler = (req: AuthRequest, res: Response) =>
  runMiniAdminRequirementAction(req, res, buildMiniAdminAssignmentPool);

export const assignMiniAdminRequirementWorkerHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await assignMiniAdminRequirementWorker(userId, String(req.params.requirementId), req.body);
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const requestMiniAdminAssignmentReplacementHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await requestMiniAdminAssignmentReplacement(
      userId,
      String(req.params.requirementId),
      String(req.params.candidateId),
      req.body
    );
    return res.status(201).json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const cancelMiniAdminAssignmentReplacementHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await cancelMiniAdminAssignmentReplacement(
      userId,
      String(req.params.requirementId),
      String(req.params.replacementRequestId)
    );
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const verifyMiniAdminRequirementCandidateHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const data = await verifyMiniAdminRequirementCandidate(
      userId,
      String(req.params.requirementId),
      String(req.params.candidateId),
    );
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const designateMiniAdminRequirementCandidateHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const input = z.object({ designation: z.enum(["PRIMARY", "BACKUP"]) }).strict().parse(req.body);
    const data = await designateMiniAdminRequirementCandidate(
      userId,
      String(req.params.requirementId),
      String(req.params.candidateId),
      input.designation,
    );
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};

export const transitionMiniAdminRequirementDutyHandler = async (req: AuthRequest, res: Response) => {
  const userId = requireMiniAdminId(req, res);
  if (!userId) return;
  try {
    const input = z.object({
      status: z.enum(["JOINED", "ACTIVE_DUTY", "COMPLETED"]),
      reason: z.string().trim().max(1000).optional(),
      nextFollowUpAt: z.string().datetime().optional(),
    }).strict().parse(req.body);
    const data = await transitionMiniAdminRequirementDuty(
      userId,
      String(req.params.requirementId),
      String(req.params.candidateId),
      input.status,
      input,
    );
    return res.json({ success: true, data });
  } catch (error) {
    return errorResponse(res, error);
  }
};
