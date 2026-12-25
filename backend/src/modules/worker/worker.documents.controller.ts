import multer from "multer";
import { Response } from "express";
import { z } from "zod";
import { AuthRequest } from "../../middleware/authMiddleware";
import {
  getWorkerDocumentForAccess,
  listWorkerDocumentsForAdmin,
  removeWorkerDocument,
  saveWorkerDocumentLink,
  uploadWorkerDocument,
} from "./worker.documents.service";

export const workerDocumentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 100 * 1024 * 1024 },
}).single("file");

export const workerDocumentUploadHandler = (req: AuthRequest, res: Response) => {
  const inputSchema = z.object({
    documentType: z.string().trim().min(1),
    replaceDocumentId: z.string().trim().min(1).optional(),
  });
  try {
    const input = inputSchema.parse(req.body);
    if (!req.file) return res.status(400).json({ success: false, message: "Choose a file to upload" });
    return uploadWorkerDocument(req.user!.userId, { ...input, file: req.file })
      .then((data) => res.status(201).json({ success: true, data }))
      .catch((error: any) => res.status(400).json({ success: false, message: error.message }));
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const handleWorkerDocumentUpload = (req: AuthRequest, res: Response) => {
  workerDocumentUpload(req, res, (error: any) => {
    if (!error) return workerDocumentUploadHandler(req, res);
    const message = error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE"
      ? "Videos must be 100 MB or smaller. Documents and photos must be 20 MB or smaller."
      : error.message || "File upload failed";
    return res.status(400).json({ success: false, message });
  });
};

export const workerDocumentLinkHandler = async (req: AuthRequest, res: Response) => {
  try {
    const input = z.object({
      documentType: z.string().trim().min(1),
      url: z.string().trim().min(1).max(2048),
      fileName: z.string().trim().min(2).max(160),
      replaceDocumentId: z.string().trim().min(1).optional(),
    }).parse(req.body);
    const data = await saveWorkerDocumentLink(req.user!.userId, input);
    return res.status(input.replaceDocumentId ? 200 : 201).json({ success: true, data });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteWorkerDocumentHandler = async (req: AuthRequest, res: Response) => {
  try {
    const id = z.string().trim().min(1).parse(req.params.documentId);
    const data = await removeWorkerDocument(req.user!.userId, id);
    return res.json({ success: true, data });
  } catch (error: any) {
    const status = error.message === "Document not found" ? 404 : 400;
    return res.status(status).json({ success: false, message: error.message });
  }
};

export const getWorkerDocumentHandler = async (req: AuthRequest, res: Response) => {
  try {
    const id = z.string().trim().min(1).parse(req.params.documentId);
    const result = await getWorkerDocumentForAccess(id, req.user!.userId, req.user!.role);
    if (!result.content) return res.json({ success: true, data: result.document });
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.type(result.document.mimeType ?? "application/octet-stream");
    res.attachment(result.document.fileName);
    return res.send(result.content);
  } catch (error: any) {
    const status = error.message === "Unauthorized" ? 403 : error.message === "Document not found" ? 404 : 400;
    return res.status(status).json({ success: false, message: error.message });
  }
};

export const adminWorkerDocumentsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const workerProfileId = z.string().trim().min(1).parse(req.params.workerProfileId);
    const data = await listWorkerDocumentsForAdmin(workerProfileId);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(error.message === "Worker profile not found" ? 404 : 400).json({ success: false, message: error.message });
  }
};
