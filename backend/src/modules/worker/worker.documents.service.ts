import path from "node:path";
import prisma from "../../config/prisma";
import { createStorageKey, localWorkerStorage } from "./worker.storage";

const EXTERNAL_PREFIX = "external:";
const SENSITIVE_DOCUMENT_TYPES = new Set([
  "AADHAAR",
  "AADHAAR_FRONT",
  "AADHAAR_BACK",
  "PAN",
  "IDENTITY_DOCUMENT",
  "POLICE_VERIFICATION_CERTIFICATE",
]);

const DOCUMENT_TYPES = new Set([
  "AADHAAR",
  "AADHAAR_FRONT",
  "AADHAAR_BACK",
  "PAN",
  "IDENTITY_DOCUMENT",
  "POLICE_VERIFICATION_CERTIFICATE",
  "QUALIFICATION_CERTIFICATE",
  "RESUME",
  "PASSPORT_PHOTO",
  "FULL_PHOTO",
  "WORK_PHOTO",
  "WORK_VIDEO",
  "OTHER",
]);

const FILE_TYPES: Record<string, { mime: string; extension: string }[]> = {
  "application/pdf": [{ mime: "application/pdf", extension: "pdf" }],
  "image/jpeg": [{ mime: "image/jpeg", extension: "jpg" }, { mime: "image/jpeg", extension: "jpeg" }],
  "image/png": [{ mime: "image/png", extension: "png" }],
  "image/webp": [{ mime: "image/webp", extension: "webp" }],
  "image/heic": [{ mime: "image/heic", extension: "heic" }],
  "application/msword": [{ mime: "application/msword", extension: "doc" }],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extension: "docx" },
  ],
  "video/mp4": [{ mime: "video/mp4", extension: "mp4" }],
  "video/webm": [{ mime: "video/webm", extension: "webm" }],
  "video/quicktime": [{ mime: "video/quicktime", extension: "mov" }],
};

type DocumentRecord = {
  id: string;
  workerProfileId: string;
  documentType: string;
  storageKey: string;
  fileName: string;
  mimeType: string | null;
  fileSize: number | null;
  createdAt: Date;
  updatedAt: Date;
};

const cleanFileName = (value: string) => {
  const base = path.basename(value).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim();
  const safe = base.replace(/^\.+/, "").slice(0, 160);
  return safe || "worker-document";
};

export const safeWorkerDocument = (document: DocumentRecord) => {
  const { storageKey, ...metadata } = document;
  const external = storageKey.startsWith(EXTERNAL_PREFIX);
  return {
    ...metadata,
    source: external ? "EXTERNAL_LINK" as const : "PRIVATE_UPLOAD" as const,
    ...(external ? { externalUrl: storageKey.slice(EXTERNAL_PREFIX.length) } : {}),
    verificationStatus: "UNVERIFIED" as const,
  };
};

const workerProfileIdForUser = async (userId: string) => {
  const profile = await prisma.workerProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw new Error("Worker profile not found. Save your profile before adding documents.");
  return profile.id;
};

const findOwnedDocument = async (userId: string, documentId: string) => {
  const workerProfileId = await workerProfileIdForUser(userId);
  const document = await prisma.workerDocument.findFirst({ where: { id: documentId, workerProfileId } });
  if (!document) throw new Error("Document not found");
  return document;
};

const validateDocumentType = (documentType: string) => {
  if (!DOCUMENT_TYPES.has(documentType)) throw new Error("Choose a supported document type");
  return documentType;
};

const oldLocalStorageKey = (document: DocumentRecord | null | undefined) =>
  document && !document.storageKey.startsWith(EXTERNAL_PREFIX) ? document.storageKey : null;

const removePreviousFile = async (document: DocumentRecord | null | undefined) => {
  const key = oldLocalStorageKey(document);
  if (key) await localWorkerStorage.remove(key);
};

export const uploadWorkerDocument = async (
  userId: string,
  input: { documentType: string; file: Express.Multer.File; replaceDocumentId?: string },
) => {
  const documentType = validateDocumentType(input.documentType);
  const file = input.file;
  if (!file?.buffer?.length) throw new Error("Choose a file to upload");

  const candidates = FILE_TYPES[file.mimetype] ?? [];
  const extension = path.extname(file.originalname).slice(1).toLowerCase();
  const matched = candidates.find((entry) => entry.extension === extension);
  if (!matched) throw new Error("File type does not match its extension or is not supported");

  const isVideo = file.mimetype.startsWith("video/");
  const maximumSize = isVideo ? 100 * 1024 * 1024 : 20 * 1024 * 1024;
  if (file.size > maximumSize) throw new Error(isVideo ? "Videos must be 100 MB or smaller" : "Documents and photos must be 20 MB or smaller");
  if (documentType === "WORK_VIDEO" && !isVideo) throw new Error("Choose a video file for Work Video");
  if (["PASSPORT_PHOTO", "FULL_PHOTO", "WORK_PHOTO"].includes(documentType) && !file.mimetype.startsWith("image/")) {
    throw new Error("Choose an image file for this photo type");
  }
  if (documentType !== "WORK_VIDEO" && isVideo) throw new Error("Video files can only be uploaded as Work Video or Other");

  const workerProfileId = await workerProfileIdForUser(userId);
  const previous = input.replaceDocumentId
    ? await prisma.workerDocument.findFirst({ where: { id: input.replaceDocumentId, workerProfileId } })
    : null;
  if (input.replaceDocumentId && !previous) throw new Error("Document to replace was not found");

  const storageKey = createStorageKey(matched.extension);
  await localWorkerStorage.save(storageKey, file.buffer);
  let row: any;
  try {
    row = previous
      ? await prisma.workerDocument.update({
          where: { id: previous.id },
          data: {
            documentType,
            storageKey,
            fileName: cleanFileName(file.originalname),
            mimeType: file.mimetype,
            fileSize: file.size,
          },
        })
      : await prisma.workerDocument.create({
          data: {
            workerProfileId,
            documentType,
            storageKey,
            fileName: cleanFileName(file.originalname),
            mimeType: file.mimetype,
            fileSize: file.size,
          },
        });
  } catch (error) {
    await localWorkerStorage.remove(storageKey).catch(() => undefined);
    throw error;
  }
  try {
    await removePreviousFile(previous as DocumentRecord | null);
  } catch (error) {
    if (previous) {
      await prisma.workerDocument.update({ where: { id: previous.id }, data: {
        documentType: previous.documentType,
        storageKey: previous.storageKey,
        fileName: previous.fileName,
        mimeType: previous.mimeType,
        fileSize: previous.fileSize,
      } }).catch(() => undefined);
    } else {
      await prisma.workerDocument.delete({ where: { id: row.id } }).catch(() => undefined);
    }
    await localWorkerStorage.remove(storageKey).catch(() => undefined);
    throw new Error(`Could not finish replacing the document: ${(error as Error).message}`);
  }
  return safeWorkerDocument(row as DocumentRecord);
};

const validateExternalUrl = (rawUrl: string) => {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Enter a valid external URL");
  }
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("External links must use HTTPS and cannot contain login credentials");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "0.0.0.0" || host === "127.0.0.1" || host === "::1") {
    throw new Error("Enter a publicly hosted HTTPS URL");
  }
  return url.toString();
};

export const saveWorkerDocumentLink = async (
  userId: string,
  input: { documentType: string; url: string; fileName: string; replaceDocumentId?: string },
) => {
  const documentType = validateDocumentType(input.documentType);
 if (SENSITIVE_DOCUMENT_TYPES.has(documentType)) {
  throw new Error(
    "Identity and police verification documents must be uploaded privately. External links cannot be used as verification evidence."
  );
}
  const url = validateExternalUrl(input.url.trim());
  const fileName = input.fileName.trim();
  if (fileName.length < 2 || fileName.length > 160) throw new Error("Enter a link title between 2 and 160 characters");
  const workerProfileId = await workerProfileIdForUser(userId);
  const previous = input.replaceDocumentId
    ? await prisma.workerDocument.findFirst({ where: { id: input.replaceDocumentId, workerProfileId } })
    : null;
  if (input.replaceDocumentId && !previous) throw new Error("Document to replace was not found");

  const row = previous
    ? await prisma.workerDocument.update({
        where: { id: previous.id },
        data: { documentType, storageKey: `${EXTERNAL_PREFIX}${url}`, fileName, mimeType: null, fileSize: null },
      })
    : await prisma.workerDocument.create({
        data: { workerProfileId, documentType, storageKey: `${EXTERNAL_PREFIX}${url}`, fileName, mimeType: null, fileSize: null },
      });
  try {
    await removePreviousFile(previous as DocumentRecord | null);
  } catch (error) {
    if (previous) await prisma.workerDocument.update({ where: { id: previous.id }, data: {
      documentType: previous.documentType,
      storageKey: previous.storageKey,
      fileName: previous.fileName,
      mimeType: previous.mimeType,
      fileSize: previous.fileSize,
    } }).catch(() => undefined);
    throw new Error(`Could not finish replacing the document: ${(error as Error).message}`);
  }
  return safeWorkerDocument(row as DocumentRecord);
};

export const removeWorkerDocument = async (userId: string, documentId: string) => {
  const document = await findOwnedDocument(userId, documentId);
  const storageKey = oldLocalStorageKey(document as DocumentRecord);
  const previousContents = storageKey ? await localWorkerStorage.read(storageKey) : null;
  if (storageKey) await localWorkerStorage.remove(storageKey);
  try {
    await prisma.workerDocument.delete({ where: { id: documentId } });
  } catch (error) {
    if (storageKey && previousContents) await localWorkerStorage.save(storageKey, previousContents).catch(() => undefined);
    throw error;
  }
  return { id: documentId, deleted: true };
};

export const getWorkerDocumentForAccess = async (documentId: string, userId: string, role: string) => {
  const document = await prisma.workerDocument.findUnique({ where: { id: documentId } });
  if (!document) throw new Error("Document not found");
  if (role !== "ADMIN") {
    const owner = await prisma.workerProfile.findUnique({ where: { id: document.workerProfileId }, select: { userId: true } });
    if (role !== "WORKER" || owner?.userId !== userId) throw new Error("Unauthorized");
  }
  if (document.storageKey.startsWith(EXTERNAL_PREFIX)) return { document: safeWorkerDocument(document as DocumentRecord), content: null };
  return { document: safeWorkerDocument(document as DocumentRecord), content: await localWorkerStorage.read(document.storageKey) };
};

export const listWorkerDocumentsForAdmin = async (workerProfileId: string) => {
  const profile = await prisma.workerProfile.findUnique({ where: { id: workerProfileId }, select: { id: true } });
  if (!profile) throw new Error("Worker profile not found");
  const documents = await prisma.workerDocument.findMany({ where: { workerProfileId }, orderBy: { createdAt: "desc" } });
  return documents.map((document) => safeWorkerDocument(document as DocumentRecord));
};
