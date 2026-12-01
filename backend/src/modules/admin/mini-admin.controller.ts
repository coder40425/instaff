import { Response } from "express";
import { ZodError } from "zod";
import { AuthRequest } from "../../middleware/authMiddleware";
import { MiniAdminError } from "../mini-admin/mini-admin.service";
import {
  createMiniAdmin,
  createTerritory,
  deactivateMiniAdmin,
  listMiniAdminTerritories,
  listMiniAdmins,
  setTerritoryActive,
  updateMiniAdminTerritories,
} from "./mini-admin.service";

const errorResponse = (res: Response, error: unknown) => {
  const status = error instanceof MiniAdminError ? error.statusCode : error instanceof ZodError ? 400 : 500;
  const message = error instanceof MiniAdminError
    ? error.message
    : error instanceof ZodError
      ? error.issues[0]?.message || "Invalid request."
      : "Unable to complete Mini Admin request.";
  return res.status(status).json({ success: false, message });
};

export const getMiniAdminTerritories = async (_req: AuthRequest, res: Response) => {
  try { return res.json({ success: true, data: await listMiniAdminTerritories() }); }
  catch (error) { return errorResponse(res, error); }
};

export const createTerritoryHandler = async (req: AuthRequest, res: Response) => {
  try {
    const data = await createTerritory(req.body);
    return res.status(201).json({ success: true, message: "Territory created successfully.", data });
  } catch (error) { return errorResponse(res, error); }
};

export const setTerritoryActiveHandler = async (req: AuthRequest, res: Response) => {
  try {
    const data = await setTerritoryActive(String(req.params.territoryId), req.body);
    return res.json({ success: true, data });
  } catch (error) { return errorResponse(res, error); }
};

export const getMiniAdmins = async (_req: AuthRequest, res: Response) => {
  try { return res.json({ success: true, data: await listMiniAdmins() }); }
  catch (error) { return errorResponse(res, error); }
};

export const createMiniAdminHandler = async (req: AuthRequest, res: Response) => {
  try {
    const actorId = req.user?.userId;
    if (!actorId) {
      return res.status(401).json({ success: false, message: "A valid Main Admin account is required." });
    }
    const data = await createMiniAdmin(actorId, req.body);
    return res.status(201).json({ success: true, message: "Invitation sent successfully.", data });
  } catch (error) { return errorResponse(res, error); }
};

export const updateMiniAdminTerritoriesHandler = async (req: AuthRequest, res: Response) => {
  try {
    const data = await updateMiniAdminTerritories(String(req.params.userId), req.body);
    return res.json({ success: true, data });
  } catch (error) { return errorResponse(res, error); }
};

export const deactivateMiniAdminHandler = async (req: AuthRequest, res: Response) => {
  try {
    const data = await deactivateMiniAdmin(String(req.params.userId));
    return res.json({ success: true, data });
  } catch (error) { return errorResponse(res, error); }
};
