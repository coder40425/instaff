import { Request, Response } from "express";
import {
  loginUser,
  registerUser,
} from "./auth.service";
import {
  acceptMiniAdminInvitation,
  getMiniAdminInvitationPreview,
  MiniAdminError,
} from "../mini-admin/mini-admin.service";
import {
  acceptPartnerWorkerInvitationSchema,
  partnerWorkerInvitationTokenSchema,
} from "../partner/partner.validation";
import {
  acceptPartnerWorkerInvitation,
  previewPartnerWorkerInvitation,
} from "../partner/partner-invitation.service";

const invitationError = (res: Response, error: unknown) => {
  const typed = error as { issues?: { message: string }[] };
  const status = error instanceof MiniAdminError ? error.statusCode : typed.issues ? 400 : 500;
  return res.status(status).json({
    success: false,
    message: error instanceof MiniAdminError
      ? error.message
      : typed.issues?.[0]?.message || "Unable to process invitation.",
  });
};

export const register = async (
  req: Request,
  res: Response
) => {
  try {
    const result = await registerUser(req.body);

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: result,
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const validateMiniAdminInvitation = async (req: Request, res: Response) => {
  try {
    const data = await getMiniAdminInvitationPreview(req.body);
    return res.json({ success: true, data });
  } catch (error) {
    return invitationError(res, error);
  }
};

export const acceptMiniAdminInvitationHandler = async (req: Request, res: Response) => {
  try {
    const data = await acceptMiniAdminInvitation(req.body);
    return res.json({ success: true, message: "Password set successfully.", data });
  } catch (error) {
    return invitationError(res, error);
  }
};

export const validatePartnerWorkerInvitation = async (req: Request, res: Response) => {
  try {
    const { token } = partnerWorkerInvitationTokenSchema.parse(req.body);
    const data = await previewPartnerWorkerInvitation(token);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.issues?.[0]?.message || error.message || "This invitation is invalid, expired, or already used.",
    });
  }
};

export const acceptPartnerWorkerInvitationHandler = async (req: Request, res: Response) => {
  try {
    const input = acceptPartnerWorkerInvitationSchema.parse(req.body);
    const data = await acceptPartnerWorkerInvitation(input);
    return res.status(201).json({ success: true, message: "Worker account created successfully.", data });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.issues?.[0]?.message || error.message || "Unable to accept invitation.",
    });
  }
};

export const login = async (
  req: Request,
  res: Response
) => {
  try {
    const result = await loginUser(
      req.body.phone,
      req.body.password
    );

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: result,
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};
