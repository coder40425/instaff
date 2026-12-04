import { Response } from "express";
import { AuthRequest } from "../../middleware/authMiddleware";

import {
  getPendingPartners, getAllPartners, approvePartner, rejectPartner, suspendPartner, reactivatePartner,
  getPartnerVerificationDetails, approvePartnerVerificationSubmission,
  rejectPartnerVerificationSubmission,
  approvePartnerDocument as approvePartnerDocumentReview,
  rejectPartnerDocument as rejectPartnerDocumentReview,
  getPendingWorkers, approveWorker, rejectWorker, suspendWorker, reactivateWorker,
  getAllBookings, getAnalytics, reassignBooking, forceCompleteBooking, forceCancelBooking,
  getReplacementCandidates, getMiniAdminAuditLogs,
  getPlatformPaymentInfo, upsertPlatformPaymentInfo,
  getAllWorkerWallets, settleWorkerWallet, getWorkerWalletById,
} from "./admin.service";
import { verificationRejectionSchema } from "../partner/partner.validation";

export const pendingPartners = async (_req: AuthRequest, res: Response) => {
  try {
    const partners = await getPendingPartners();
    return res.json({ success: true, count: partners.length, data: partners });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const allPartners = async (_req: AuthRequest, res: Response) => {
  try {
    const partners = await getAllPartners();
    return res.json({ success: true, count: partners.length, data: partners });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const approvePartnerHandler = async (req: AuthRequest, res: Response) => {
  try {
    const partner = await approvePartner(String(req.params.partnerProfileId));
    return res.json({ success: true, data: partner });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const rejectPartnerHandler = async (req: AuthRequest, res: Response) => {
  try {
    const partner = await rejectPartner(String(req.params.partnerProfileId));
    return res.json({ success: true, data: partner });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const suspendPartnerHandler = async (req: AuthRequest, res: Response) => {
  try {
    const partner = await suspendPartner(String(req.params.partnerProfileId));
    return res.json({ success: true, data: partner });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const reactivatePartnerHandler = async (req: AuthRequest, res: Response) => {
  try {
    const partner = await reactivatePartner(String(req.params.partnerProfileId));
    return res.json({ success: true, data: partner });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const partnerVerificationDetails = async (req: AuthRequest, res: Response) => {
  try {
    const details = await getPartnerVerificationDetails(String(req.params.partnerProfileId));
    return res.json({ success: true, data: details });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const approvePartnerSubmissionHandler = async (req: AuthRequest, res: Response) => {
  try {
    const result = await approvePartnerVerificationSubmission(
      String(req.params.partnerProfileId),
      String(req.params.submissionId),
      req.user!.userId
    );
    return res.json({ success: true, data: result });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const rejectPartnerSubmissionHandler = async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = verificationRejectionSchema.parse(req.body);
    const result = await rejectPartnerVerificationSubmission(
      String(req.params.partnerProfileId),
      String(req.params.submissionId),
      req.user!.userId,
      reason
    );
    return res.json({ success: true, data: result });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const approvePartnerDocumentHandler = async (req: AuthRequest, res: Response) => {
  try {
    const result = await approvePartnerDocumentReview(
      String(req.params.partnerProfileId),
      String(req.params.documentId),
      req.user!.userId
    );
    return res.json({ success: true, data: result });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const rejectPartnerDocumentHandler = async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = verificationRejectionSchema.parse(req.body);
    const result = await rejectPartnerDocumentReview(
      String(req.params.partnerProfileId),
      String(req.params.documentId),
      req.user!.userId,
      reason
    );
    return res.json({ success: true, data: result });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const pendingWorkers = async (req: AuthRequest, res: Response) => {
  try {
    const workers = await getPendingWorkers();
    res.json({ success: true, count: workers.length, data: workers });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const approveWorkerHandler = async (req: AuthRequest, res: Response) => {
  try {
    const worker = await approveWorker(String(req.params.userId), req.user!.userId);
    res.json({ success: true, data: worker });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const rejectWorkerHandler = async (req: AuthRequest, res: Response) => {
  try {
    const worker = await rejectWorker(String(req.params.userId), req.body.reason);
    res.json({ success: true, data: worker });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const suspendWorkerHandler = async (req: AuthRequest, res: Response) => {
  try {
    const worker = await suspendWorker(String(req.params.userId), req.body.reason);
    res.json({ success: true, data: worker });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const reactivateWorkerHandler = async (req: AuthRequest, res: Response) => {
  try {
    const worker = await reactivateWorker(String(req.params.userId));
    res.json({ success: true, data: worker });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const bookings = async (req: AuthRequest, res: Response) => {
  try {
    const result = await getAllBookings();
    res.json({ success: true, count: result.length, data: result });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const analytics = async (req: AuthRequest, res: Response) => {
  try {
    const result = await getAnalytics();
    res.json({ success: true, data: result });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const miniAdminAuditLogs = async (req: AuthRequest, res: Response) => {
  const readText = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : undefined;
  const pageValue = req.query.page === undefined ? 1 : Number(req.query.page);
  const limitValue = req.query.limit === undefined ? 50 : Number(req.query.limit);
  if (!Number.isInteger(pageValue) || pageValue < 1 || !Number.isInteger(limitValue) || limitValue < 1 || limitValue > 100) {
    return res.status(400).json({ success: false, message: "Invalid audit log pagination." });
  }

  try {
    const data = await getMiniAdminAuditLogs({
      miniAdminId: readText(req.query.miniAdminId),
      action: readText(req.query.action),
      entityType: readText(req.query.entityType),
      dateFrom: readText(req.query.dateFrom),
      dateTo: readText(req.query.dateTo),
      page: pageValue,
      limit: limitValue,
    });
    return res.json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load Mini Admin activity.";
    return res.status(400).json({ success: false, message });
  }
};

export const forceCompleteBookingHandler = async (req: AuthRequest, res: Response) => {
  try {
    const booking = await forceCompleteBooking(String(req.params.id));
    res.json({ success: true, data: booking });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const forceCancelBookingHandler = async (req: AuthRequest, res: Response) => {
  try {
    const booking = await forceCancelBooking(String(req.params.id), req.body?.reason);
    res.json({ success: true, data: booking });
  } catch (error: any) { res.status(error.statusCode || 400).json({ success: false, message: error.message }); }
};

export const reassignBookingHandler = async (req: AuthRequest, res: Response) => {
  try {
    const booking = await reassignBooking(String(req.params.id), req.body.newWorkerId);
    res.json({ success: true, data: booking });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const replacementCandidates = async (req: AuthRequest, res: Response) => {
  try {
    const workers = await getReplacementCandidates(String(req.params.id));
    res.json({ success: true, count: workers.length, data: workers });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

// ── Payment Info ──────────────────────────────────────────────────────────────

export const getPaymentInfo = async (req: AuthRequest, res: Response) => {
  try {
    const info = await getPlatformPaymentInfo();
    res.json({ success: true, data: info });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const updatePaymentInfo = async (req: AuthRequest, res: Response) => {
  try {
    const { upiId, upiName, qrImageUrl } = req.body;
    if (!upiId || !upiName) {
      return res.status(400).json({ success: false, message: "upiId and upiName are required" });
    }
    const info = await upsertPlatformPaymentInfo(req.user!.userId, { upiId, upiName, qrImageUrl });
    res.json({ success: true, data: info });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

// ── Wallets ───────────────────────────────────────────────────────────────────

export const workerWallets = async (req: AuthRequest, res: Response) => {
  try {
    const wallets = await getAllWorkerWallets();
    res.json({ success: true, data: wallets });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const settleWallet = async (req: AuthRequest, res: Response) => {
  try {
    const result = await settleWorkerWallet(String(req.params.workerProfileId), req.user!.userId, req.body.note);
    res.json({ success: true, data: result });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};

export const workerWalletDetail = async (req: AuthRequest, res: Response) => {
  try {
    const wallet = await getWorkerWalletById(String(req.params.workerProfileId));
    res.json({ success: true, data: wallet });
  } catch (error: any) { res.status(400).json({ success: false, message: error.message }); }
};
