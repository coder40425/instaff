import { Response } from "express";
import { PartnerRequest } from "../../middleware/partnerMiddleware";
import {
  getPartnerDashboardSummary,
  getOwnPartnerProfile,
  listAssociatedWorkers,
  removeAssociatedWorker,
  updateOwnPartnerProfile,
} from "./partner.service";
import { partnerProfileUpdateSchema } from "./partner.validation";
import { partnerWorkerInvitationSchema } from "./partner.validation";
import {
  createPartnerWorkerInvitation,
  listPartnerWorkerInvitations,
  revokePartnerWorkerInvitation,
} from "./partner-invitation.service";

export const ownProfile = async (req: PartnerRequest, res: Response) => {
  try {
    const profile = await getOwnPartnerProfile(req.user!.userId);
    return res.json({ success: true, data: profile });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const updateOwnProfile = async (req: PartnerRequest, res: Response) => {
  try {
    const input = partnerProfileUpdateSchema.parse(req.body);
    const profile = await updateOwnPartnerProfile(req.user!.userId, input);
    return res.json({ success: true, data: profile });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const associatedWorkers = async (req: PartnerRequest, res: Response) => {
  try {
    const workers = await listAssociatedWorkers(req.partnerProfileId!);
    return res.json({ success: true, count: workers.length, data: workers });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const dashboardSummary = async (req: PartnerRequest, res: Response) => {
  try {
    const summary = await getPartnerDashboardSummary(
      req.partnerProfileId!,
      req.user!.userId
    );
    return res.json({ success: true, data: summary });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteAssociatedWorker = async (req: PartnerRequest, res: Response) => {
  try {
    const result = await removeAssociatedWorker(
      req.partnerProfileId!,
      String(req.params.workerProfileId)
    );
    return res.json({ success: true, data: result });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const workerInvitations = async (req: PartnerRequest, res: Response) => {
  try {
    const invitations = await listPartnerWorkerInvitations(req.partnerProfileId!);
    return res.json({ success: true, data: invitations });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const inviteWorker = async (req: PartnerRequest, res: Response) => {
  try {
    const input = partnerWorkerInvitationSchema.parse(req.body);
    const invitation = await createPartnerWorkerInvitation(req.partnerProfileId!, input);
    return res.status(201).json({ success: true, data: invitation });
  } catch (error: any) {
    const message = error.issues?.[0]?.message || error.message || "Unable to create invitation";
    const status = error.issues ? 400 : message.includes("not approved") ? 403 : 400;
    return res.status(status).json({ success: false, message });
  }
};

export const revokeWorkerInvitation = async (req: PartnerRequest, res: Response) => {
  try {
    const result = await revokePartnerWorkerInvitation(req.partnerProfileId!, String(req.params.invitationId));
    return res.json({ success: true, data: result });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};
