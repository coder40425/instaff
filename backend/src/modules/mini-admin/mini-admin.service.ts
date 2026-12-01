import { createHash, randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import bcrypt from "bcrypt";
import prisma from "../../config/prisma";
import { loginUser } from "../auth/auth.service";
import {
  approvePartner,
  approvePartnerDocument,
  approvePartnerVerificationSubmission,
  approveWorker,
  forceCancelBooking,
  forceCompleteBooking,
  getReplacementCandidates,
  getPartnerVerificationDetails,
  reassignBooking,
  reactivatePartner,
  reactivateWorker,
  rejectPartner,
  rejectPartnerDocument,
  rejectPartnerVerificationSubmission,
  rejectWorker,
  suspendPartner,
  suspendWorker,
} from "../admin/admin.service";
import { verificationRejectionSchema } from "../partner/partner.validation";
import { getAllComplaints, rejectComplaint, resolveComplaint } from "../complaints/complaints.service";
import { BookingCancellationError } from "../booking/cancellation.service";
import { generateRequirementMatches } from "../matching/matching.service";
import {
  assignRequirementWorker,
  buildAssignmentPool,
  cancelAssignmentReplacement,
  requestAssignmentReplacement,
} from "../matching/assignment.service";
import {
  acceptMiniAdminInvitationSchema,
  miniAdminBookingReassignmentSchema,
  miniAdminComplaintNotesSchema,
  miniAdminRequirementAssignmentSchema,
  miniAdminReplacementRequestSchema,
  miniAdminWorkerRejectionSchema,
  miniAdminWorkerSuspensionSchema,
  validateMiniAdminInvitationSchema,
} from "./mini-admin.validation";

export class MiniAdminError extends Error {
  constructor(message: string, public readonly statusCode = 400) {
    super(message);
    this.name = "MiniAdminError";
  }
}

const sha256 = (token: string) => createHash("sha256").update(token).digest("hex");

const invitationConfig = () => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const frontendUrl = process.env.FRONTEND_URL;
  if (!apiKey || !from || !frontendUrl) {
    throw new MiniAdminError(
      "Invitations are unavailable because email is not configured. Contact an administrator.",
      503
    );
  }
  let invitationUrl: URL;
  try {
    invitationUrl = new URL("/mini-admin/accept-invitation", frontendUrl);
  } catch {
    throw new MiniAdminError("The invitation service is not configured correctly.", 503);
  }
  if (invitationUrl.protocol !== "https:" && invitationUrl.protocol !== "http:") {
    throw new MiniAdminError("The invitation service is not configured correctly.", 503);
  }
  return { apiKey, from, invitationUrl };
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]!));

type ResendClient = {
  emails: {
    send: (message: { from: string; to: string; subject: string; text: string; html: string }) =>
      Promise<{ error?: unknown | null }>;
  };
};

const Resend = (require("resend") as { Resend: new (apiKey: string) => ResendClient }).Resend;

const safeResendError = (error: unknown, invitationToken: string) => {
  let message = "Unknown Resend error.";
  let statusCode: number | undefined;

  if (error instanceof Error) {
    message = error.message;
  } else if (typeof error === "string") {
    message = error;
  } else if (typeof error === "object" && error !== null) {
    if ("message" in error && typeof error.message === "string") message = error.message;
    if ("statusCode" in error && typeof error.statusCode === "number") statusCode = error.statusCode;
  }

  if (invitationToken) message = message.split(invitationToken).join("[INVITATION TOKEN REDACTED]");
  message = message
    .replace(/Bearer\s+[^\s,;"']+/gi, "Bearer [REDACTED]")
    .replace(/re_[A-Za-z0-9_-]+/g, "[API KEY REDACTED]")
    .replace(/([?&]token=)[^&\s"'<>]+/gi, "$1[REDACTED]")
    .replace(/\b[a-f0-9]{64}\b/gi, "[TOKEN REDACTED]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]")
    .slice(0, 500);

  return { ...(statusCode === undefined ? {} : { statusCode }), message };
};

export const sendMiniAdminInvitation = async (email: string, name: string, token: string) => {
  const { apiKey, from, invitationUrl } = invitationConfig();
  invitationUrl.searchParams.set("token", token);
  const url = invitationUrl.toString();
  const resend = new Resend(apiKey);
  let error: unknown;
  try {
    ({ error } = await resend.emails.send({
      from,
      to: email,
      subject: "Set up your NearPassway Mini Admin account",
      text: `Hello ${name},\n\nA Main Admin invited you to NearPassway as a Mini Admin. Set your password within 24 hours using this secure, single-use link:\n${url}\n\nIf you were not expecting this invitation, you can ignore this email.`,
      html: `<p>Hello ${escapeHtml(name)},</p><p>A Main Admin invited you to NearPassway as a Mini Admin.</p><p><a href="${escapeHtml(url)}">Set your password</a></p><p>This secure, single-use link expires in 24 hours. If you were not expecting this invitation, you can ignore this email.</p>`,
    }));
  } catch (sendError) {
    console.error("Mini Admin invitation Resend request failed:", safeResendError(sendError, token));
    throw new Error("Email provider rejected the invitation");
  }
  if (error) {
    console.error("Mini Admin invitation Resend request failed:", safeResendError(error, token));
    throw new Error("Email provider rejected the invitation");
  }
};

export const getMiniAdminInvitationPreview = async (input: unknown) => {
  const { token } = validateMiniAdminInvitationSchema.parse(input);
  const profile = await prisma.miniAdminProfile.findUnique({
    where: { invitationTokenHash: sha256(token) },
    select: {
      invitationExpiresAt: true,
      invitationAcceptedAt: true,
      user: { select: { name: true, role: true, isActive: true } },
    },
  });
  if (
    !profile || !profile.invitationExpiresAt || profile.invitationExpiresAt <= new Date() ||
    profile.invitationAcceptedAt || profile.user.role !== "MINI_ADMIN" || profile.user.isActive
  ) {
    throw new MiniAdminError("This invitation is invalid, expired, or already used.", 400);
  }
  return { name: profile.user.name };
};

export const acceptMiniAdminInvitation = async (input: unknown) => {
  const { token, password } = acceptMiniAdminInvitationSchema.parse(input);
  const tokenHash = sha256(token);
  const profile = await prisma.miniAdminProfile.findUnique({
    where: { invitationTokenHash: tokenHash },
    select: {
      userId: true,
      invitationExpiresAt: true,
      invitationAcceptedAt: true,
      user: { select: { phone: true, role: true, isActive: true } },
    },
  });
  if (
    !profile || !profile.invitationExpiresAt || profile.invitationExpiresAt <= new Date() ||
    profile.invitationAcceptedAt || profile.user.role !== "MINI_ADMIN" || profile.user.isActive
  ) {
    throw new MiniAdminError("This invitation is invalid, expired, or already used.", 400);
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  await prisma.$transaction(async (transaction) => {
    const acceptedAt = new Date();
    const claimed = await transaction.miniAdminProfile.updateMany({
      where: {
        userId: profile.userId,
        invitationTokenHash: tokenHash,
        invitationExpiresAt: { gt: acceptedAt },
        invitationAcceptedAt: null,
      },
      data: {
        invitationAcceptedAt: acceptedAt,
        invitationTokenHash: null,
        invitationExpiresAt: null,
      },
    });
    if (claimed.count !== 1) {
      throw new MiniAdminError("This invitation is invalid, expired, or already used.", 400);
    }

    const activated = await transaction.user.updateMany({
      where: { id: profile.userId, role: "MINI_ADMIN", isActive: false },
      data: { password: hashedPassword, isActive: true },
    });
    if (activated.count !== 1) {
      throw new MiniAdminError("This invitation is invalid, expired, or already used.", 400);
    }
  });

  // Issue the same JWT and response used by the existing login flow.
  return loginUser(profile.user.phone, password);
};

export const getMiniAdminDashboard = async (userId: string) => {
  const profile = await prisma.miniAdminProfile.findUnique({
    where: { userId },
    select: {
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      },
      territories: {
        orderBy: { territory: { name: "asc" } },
        select: {
          territory: { select: { id: true, name: true, city: true, state: true, isActive: true } },
        },
      },
    },
  });
  if (!profile) throw new MiniAdminError("Mini Admin profile not found.", 404);

  if (profile.user.role !== "MINI_ADMIN" || !profile.user.isActive) {
    throw new MiniAdminError("This Mini Admin account is inactive.", 403);
  }

  const activeTerritories = profile.territories
    .map(({ territory }) => territory)
    .filter((territory) => territory.isActive);
  const workerWhere = workerTerritoryWhere(activeTerritories);
  const bookingWhere = bookingTerritoryWhere(activeTerritories);
  const requirementWhere = requirementTerritoryWhere(activeTerritories);

  const [
    totalWorkers,
    pendingWorkers,
    verifiedWorkers,
    rejectedWorkers,
    suspendedWorkers,
    totalBookings,
    totalRequirements,
    recentWorkers,
    recentBookings,
    recentRequirements,
  ] = await Promise.all([
    prisma.workerProfile.count({ where: workerWhere }),
    prisma.workerProfile.count({
      where: { AND: [workerWhere, { isVerified: false, rejectionReason: null }] },
    }),
    prisma.workerProfile.count({ where: { AND: [workerWhere, { isVerified: true }] } }),
    prisma.workerProfile.count({ where: { AND: [workerWhere, { rejectionReason: { not: null } }] } }),
    prisma.workerProfile.count({ where: { AND: [workerWhere, { isSuspended: true }] } }),
    prisma.booking.count({ where: bookingWhere }),
    prisma.requirement.count({ where: requirementWhere }),
    prisma.workerProfile.findMany({
      where: workerWhere,
      select: { id: true, createdAt: true, user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.booking.findMany({
      where: bookingWhere,
      select: { id: true, createdAt: true, city: true, status: true, workerName: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.requirement.findMany({
      where: requirementWhere,
      select: {
        id: true,
        createdAt: true,
        city: true,
        state: true,
        status: true,
        subCategory: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const recentActivity = [
    ...recentWorkers.map((worker) => ({
      id: `worker-${worker.id}`,
      type: "WORKER" as const,
      description: `Worker profile created: ${worker.user.name}`,
      createdAt: worker.createdAt,
    })),
    ...recentBookings.map((booking) => ({
      id: `booking-${booking.id}`,
      type: "BOOKING" as const,
      description: `Booking created in ${booking.city} for ${booking.workerName} (${booking.status.toLowerCase()})`,
      createdAt: booking.createdAt,
    })),
    ...recentRequirements.map((requirement) => ({
      id: `requirement-${requirement.id}`,
      type: "REQUIREMENT" as const,
      description: `${requirement.subCategory.name} requirement created in ${requirement.city}, ${requirement.state ?? "State not recorded"} (${requirement.status.toLowerCase()})`,
      createdAt: requirement.createdAt,
    })),
  ].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime()).slice(0, 10);

  return {
    user: {
      ...profile.user,
      accountStatus: profile.user.isActive ? "ACTIVE" : "INACTIVE",
    },
    territories: profile.territories.map(({ territory }) => territory),
    stats: {
      totalWorkers,
      pendingWorkers,
      verifiedWorkers,
      rejectedWorkers,
      suspendedWorkers,
      totalBookings,
      totalRequirements,
    },
    recentActivity,
  };
};

const workerTerritoryWhere = (territories: Array<{ city: string; state: string }>): Prisma.WorkerProfileWhereInput => {
  const clauses: Prisma.WorkerProfileWhereInput[] = territories.flatMap(({ city, state }) => [
    { city, state },
    { locations: { some: { city, state } } },
  ]);
  return clauses.length ? { OR: clauses } : { id: { in: [] } };
};

const requirementTerritoryWhere = (territories: Array<{ city: string; state: string }>): Prisma.RequirementWhereInput =>
  territories.length
    ? { OR: territories.map(({ city, state }) => ({ city, state })) }
    : { id: { in: [] } };

const bookingTerritoryWhere = (territories: Array<{ city: string; state: string }>): Prisma.BookingWhereInput =>
  territories.length
    ? {
        OR: territories.map(({ city, state }) => ({
          city,
          worker: {
            workerProfile: {
              OR: [{ city, state }, { locations: { some: { city, state } } }],
            },
          },
        })),
      }
    : { id: { in: [] } };

const miniAdminWorkerSelect = {
  id: true,
  userId: true,
  aadhaarNumber: true,
  experience: true,
  expectedSalary: true,
  employmentTypes: true,
  workMode: true,
  workGeography: true,
  preferredCountries: true,
  isAvailable: true,
  city: true,
  state: true,
  createdAt: true,
  gender: true,
  isSuspended: true,
  isVerified: true,
  rejectionReason: true,
  rating: true,
  totalReviews: true,
  verifiedAt: true,
  aboutYourself: true,
  availableTimings: true,
  canRelocate: true,
  certifications: true,
  dateOfBirth: true,
  education: true,
  languagesKnown: true,
  maritalStatus: true,
  profilePhotoUrl: true,
  user: { select: { id: true, name: true, phone: true, email: true, isActive: true } },
  locations: {
    select: { id: true, city: true, state: true, isPrimary: true },
  },
  skills: {
    select: {
      id: true,
      subCategory: { select: { id: true, name: true, category: { select: { name: true } } } },
    },
  },
} as const;

const presentMiniAdminWorker = (
  worker: Prisma.WorkerProfileGetPayload<{ select: typeof miniAdminWorkerSelect }>,
  territories: Array<{ city: string; state: string }>
) => {
  const { aadhaarNumber, ...safeWorker } = worker;
  const hasTerritorialProfileLocation = territories.some(({ city, state }) => city === worker.city && state === worker.state);
  return {
    ...safeWorker,
    city: hasTerritorialProfileLocation ? worker.city : null,
    state: hasTerritorialProfileLocation ? worker.state : null,
    locations: worker.locations.filter((location) => territories.some((territory) => territory.city === location.city && territory.state === location.state)),
    aadhaarLastFour: aadhaarNumber.slice(-4),
  };
};

export type MiniAdminWorkerStatus = "all" | "pending" | "verified" | "rejected" | "suspended";

const parseMiniAdminWorkerStatus = (status: unknown): MiniAdminWorkerStatus => {
  if (status === "all" || status === "pending" || status === "verified" || status === "rejected" || status === "suspended") {
    return status;
  }
  throw new MiniAdminError("Invalid worker status filter.", 400);
};

const workerStatusWhere = (status: MiniAdminWorkerStatus): Prisma.WorkerProfileWhereInput => {
  switch (status) {
    case "pending": return { isVerified: false, rejectionReason: null };
    case "verified": return { isVerified: true };
    case "rejected": return { rejectionReason: { not: null } };
    case "suspended": return { isSuspended: true };
    default: return {};
  }
};

const getAssignedActiveTerritories = async (userId: string) => {
  const profile = await prisma.miniAdminProfile.findUnique({
    where: { userId },
    select: {
      user: { select: { role: true, isActive: true } },
      territories: {
        where: { territory: { isActive: true } },
        select: { territory: { select: { city: true, state: true } } },
      },
    },
  });
  if (!profile || profile.user.role !== "MINI_ADMIN") {
    throw new MiniAdminError("Mini Admin profile not found.", 404);
  }
  if (!profile.user.isActive) throw new MiniAdminError("This Mini Admin account is inactive.", 403);
  return profile.territories.map(({ territory }) => territory);
};

export const getMiniAdminWorkers = async (userId: string, status: unknown = "all") => {
  const parsedStatus = parseMiniAdminWorkerStatus(status);
  const territories = await getAssignedActiveTerritories(userId);
  const workers = await prisma.workerProfile.findMany({
    where: { AND: [workerTerritoryWhere(territories), workerStatusWhere(parsedStatus)] },
    select: miniAdminWorkerSelect,
    orderBy: { createdAt: "desc" },
  });
  return workers.map((worker) => presentMiniAdminWorker(worker, territories));
};

export const getMiniAdminWorker = async (userId: string, workerUserId: string) => {
  const territories = await getAssignedActiveTerritories(userId);
  const worker = await prisma.workerProfile.findFirst({
    where: { AND: [{ userId: workerUserId }, workerTerritoryWhere(territories)] },
    select: miniAdminWorkerSelect,
  });
  if (!worker) throw new MiniAdminError("Worker not found in your active territories.", 404);
  return presentMiniAdminWorker(worker, territories);
};

const mapScopedWorkerError = (error: unknown): never => {
  if (error instanceof Error && error.message === "Worker not found in permitted scope.") {
    throw new MiniAdminError("Worker not found in your active territories.", 404);
  }
  throw error;
};

export const approveMiniAdminWorker = async (miniAdminUserId: string, workerUserId: string) => {
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  try {
    await approveWorker(workerUserId, miniAdminUserId, workerTerritoryWhere(territories), miniAdminUserId);
  } catch (error) {
    mapScopedWorkerError(error);
  }
  return getMiniAdminWorker(miniAdminUserId, workerUserId);
};

export const rejectMiniAdminWorker = async (miniAdminUserId: string, workerUserId: string, input: unknown) => {
  const { reason } = miniAdminWorkerRejectionSchema.parse(input);
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  try {
    await rejectWorker(workerUserId, reason, workerTerritoryWhere(territories), miniAdminUserId);
  } catch (error) {
    mapScopedWorkerError(error);
  }
  return getMiniAdminWorker(miniAdminUserId, workerUserId);
};

export const suspendMiniAdminWorker = async (miniAdminUserId: string, workerUserId: string, input: unknown) => {
  const { reason } = miniAdminWorkerSuspensionSchema.parse(input);
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  try {
    await suspendWorker(workerUserId, reason, workerTerritoryWhere(territories), miniAdminUserId);
  } catch (error) {
    mapScopedWorkerError(error);
  }
  return getMiniAdminWorker(miniAdminUserId, workerUserId);
};

export const reactivateMiniAdminWorker = async (miniAdminUserId: string, workerUserId: string) => {
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  try {
    await reactivateWorker(workerUserId, workerTerritoryWhere(territories), miniAdminUserId);
  } catch (error) {
    mapScopedWorkerError(error);
  }
  return getMiniAdminWorker(miniAdminUserId, workerUserId);
};

const partnerTerritoryWhere = (territories: Array<{ city: string; state: string }>): Prisma.PartnerProfileWhereInput => {
  const clauses: Prisma.PartnerProfileWhereInput[] = territories.map(({ city, state }) => ({ city, state }));
  return clauses.length ? { OR: clauses } : { id: { in: [] } };
};

const mapPartnerOperationError = (error: unknown): never => {
  if (!(error instanceof Error)) throw error;
  if (error.message.includes("permitted scope")) {
    throw new MiniAdminError("Partner record not found in your active territories.", 404);
  }
  if (error.message === "Partner not found") {
    throw new MiniAdminError("Partner record not found in your active territories.", 404);
  }
  if (error.message.includes("Partner must be") || error.message.includes("no longer pending review") || error.message.includes("Document is no longer pending")) {
    throw new MiniAdminError(error.message, 409);
  }
  if (error.message.includes("not found for this Partner")) {
    throw new MiniAdminError("Verification record not found in your active territories.", 404);
  }
  throw error;
};

export const getMiniAdminPartners = async (miniAdminUserId: string) => {
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  return prisma.partnerProfile.findMany({
    where: partnerTerritoryWhere(territories),
    select: {
      id: true,
      partnerType: true,
      status: true,
      workerLimit: true,
      businessName: true,
      city: true,
      state: true,
      createdAt: true,
      user: { select: { id: true, name: true, phone: true } },
    },
    orderBy: { createdAt: "desc" },
  });
};

export const getMiniAdminPartnerDetails = async (miniAdminUserId: string, partnerProfileId: string) => {
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  try {
    return await getPartnerVerificationDetails(partnerProfileId, partnerTerritoryWhere(territories));
  } catch (error) {
    mapPartnerOperationError(error);
  }
};

export type MiniAdminPartnerStatusAction = "approve" | "reject" | "suspend" | "reactivate";

export const updateMiniAdminPartnerStatus = async (
  miniAdminUserId: string,
  partnerProfileId: string,
  action: MiniAdminPartnerStatusAction
) => {
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  const scope = partnerTerritoryWhere(territories);
  try {
    switch (action) {
      case "approve": return await approvePartner(partnerProfileId, scope, miniAdminUserId);
      case "reject": return await rejectPartner(partnerProfileId, scope, miniAdminUserId);
      case "suspend": return await suspendPartner(partnerProfileId, scope, miniAdminUserId);
      case "reactivate": return await reactivatePartner(partnerProfileId, scope, miniAdminUserId);
    }
  } catch (error) {
    mapPartnerOperationError(error);
  }
  throw new MiniAdminError("Unsupported partner action.", 400);
};

export const approveMiniAdminPartnerSubmission = async (
  miniAdminUserId: string,
  partnerProfileId: string,
  submissionId: string
) => {
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  try {
    return await approvePartnerVerificationSubmission(
      partnerProfileId,
      submissionId,
      miniAdminUserId,
      partnerTerritoryWhere(territories)
    );
  } catch (error) {
    mapPartnerOperationError(error);
  }
};

export const rejectMiniAdminPartnerSubmission = async (
  miniAdminUserId: string,
  partnerProfileId: string,
  submissionId: string,
  input: unknown
) => {
  const { reason } = verificationRejectionSchema.parse(input);
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  try {
    return await rejectPartnerVerificationSubmission(
      partnerProfileId,
      submissionId,
      miniAdminUserId,
      reason,
      partnerTerritoryWhere(territories)
    );
  } catch (error) {
    mapPartnerOperationError(error);
  }
};

export const approveMiniAdminPartnerDocument = async (
  miniAdminUserId: string,
  partnerProfileId: string,
  documentId: string
) => {
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  try {
    return await approvePartnerDocument(
      partnerProfileId,
      documentId,
      miniAdminUserId,
      partnerTerritoryWhere(territories)
    );
  } catch (error) {
    mapPartnerOperationError(error);
  }
};

export const rejectMiniAdminPartnerDocument = async (
  miniAdminUserId: string,
  partnerProfileId: string,
  documentId: string,
  input: unknown
) => {
  const { reason } = verificationRejectionSchema.parse(input);
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  try {
    return await rejectPartnerDocument(
      partnerProfileId,
      documentId,
      miniAdminUserId,
      reason,
      partnerTerritoryWhere(territories)
    );
  } catch (error) {
    mapPartnerOperationError(error);
  }
};

const complaintTerritoryWhere = (territories: Array<{ city: string; state: string }>): Prisma.ComplaintWhereInput =>
  territories.length
    ? {
        OR: territories.map(({ city, state }) => ({
          booking: {
            city,
            worker: { workerProfile: { OR: [{ city, state }, { locations: { some: { city, state } } }] } },
          },
        })),
      }
    : { id: { in: [] } };

const mapScopedComplaintError = (error: unknown): never => {
  if (error instanceof Error && error.message.includes("permitted scope")) {
    throw new MiniAdminError("Complaint not found in your active territories.", 404);
  }
  if (error instanceof Error && error.message.includes("no longer open")) {
    throw new MiniAdminError("This complaint is no longer open.", 409);
  }
  throw error;
};

export const getMiniAdminComplaints = async (miniAdminUserId: string) => {
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  return getAllComplaints(complaintTerritoryWhere(territories));
};

export const updateMiniAdminComplaint = async (
  miniAdminUserId: string,
  complaintId: string,
  action: "resolve" | "reject",
  input: unknown
) => {
  const { adminNotes } = miniAdminComplaintNotesSchema.parse(input);
  const territories = await getAssignedActiveTerritories(miniAdminUserId);
  const scope = complaintTerritoryWhere(territories);
  try {
    return action === "resolve"
      ? await resolveComplaint(complaintId, adminNotes, scope, miniAdminUserId)
      : await rejectComplaint(complaintId, adminNotes, scope, miniAdminUserId);
  } catch (error) {
    mapScopedComplaintError(error);
  }
};

const miniAdminBookingSelect = {
  id: true,
  bookingType: true,
  status: true,
  city: true,
  scheduledDate: true,
  durationMinutes: true,
  createdAt: true,
  updatedAt: true,
  replacementRequested: true,
  replacementReason: true,
  cancelledAt: true,
  cancellationReason: true,
  cancelledBy: true,
  workerName: true,
  subCategory: { select: { name: true, category: { select: { name: true } } } },
} as const;

export const getMiniAdminBookings = async (userId: string) => {
  const territories = await getAssignedActiveTerritories(userId);
  return prisma.booking.findMany({
    where: bookingTerritoryWhere(territories),
    select: miniAdminBookingSelect,
    orderBy: { createdAt: "desc" },
  });
};

export const getMiniAdminBooking = async (userId: string, bookingId: string) => {
  const territories = await getAssignedActiveTerritories(userId);
  const booking = await prisma.booking.findFirst({
    where: { AND: [{ id: bookingId }, bookingTerritoryWhere(territories)] },
    select: miniAdminBookingSelect,
  });
  if (!booking) throw new MiniAdminError("Booking not found in your active territories.", 404);
  return booking;
};

const mapBookingOperationError = (error: unknown): never => {
  if (error instanceof BookingCancellationError) throw new MiniAdminError(error.message, error.statusCode);
  if (error instanceof Error && error.message.includes("permitted scope")) {
    throw new MiniAdminError("Booking not found in your active territories.", 404);
  }
  if (error instanceof Error && (error.message.includes("closed booking") || error.message.includes("already closed") || error.message.includes("status changed"))) {
    throw new MiniAdminError(error.message, 409);
  }
  if (error instanceof Error && (error.message.includes("not found") || error.message.includes("not available in the assigned territory"))) {
    throw new MiniAdminError(error.message, 404);
  }
  if (error instanceof Error) throw new MiniAdminError(error.message, 400);
  throw error;
};

export const forceCompleteMiniAdminBooking = async (userId: string, bookingId: string) => {
  const territories = await getAssignedActiveTerritories(userId);
  try {
    await forceCompleteBooking(bookingId, bookingTerritoryWhere(territories), userId);
  } catch (error) {
    mapBookingOperationError(error);
  }
  return getMiniAdminBooking(userId, bookingId);
};

export const cancelMiniAdminBooking = async (userId: string, bookingId: string, reason: unknown) => {
  const territories = await getAssignedActiveTerritories(userId);
  try {
    await forceCancelBooking(bookingId, reason, bookingTerritoryWhere(territories), userId);
  } catch (error) {
    mapBookingOperationError(error);
  }
  return getMiniAdminBooking(userId, bookingId);
};

const getMiniAdminBookingReplacementScope = async (userId: string, bookingId: string) => {
  const territories = await getAssignedActiveTerritories(userId);
  const booking = await prisma.booking.findFirst({
    where: { AND: [{ id: bookingId }, bookingTerritoryWhere(territories)] },
    select: {
      city: true,
      worker: {
        select: {
          workerProfile: {
            select: { city: true, state: true, locations: { select: { city: true, state: true } } },
          },
        },
      },
    },
  });
  if (!booking) throw new MiniAdminError("Booking not found in your active territories.", 404);
  const workerProfile = booking.worker.workerProfile;
  const bookingTerritories = territories.filter((territory) =>
    territory.city === booking.city && (
      (workerProfile?.city === territory.city && workerProfile.state === territory.state) ||
      workerProfile?.locations.some((location) => location.city === territory.city && location.state === territory.state)
    )
  );
  if (bookingTerritories.length === 0) {
    throw new MiniAdminError("The booking's service territory cannot be verified.", 403);
  }
  return {
    bookingScope: bookingTerritoryWhere(territories),
    workerScope: workerTerritoryWhere(bookingTerritories),
  };
};

export const getMiniAdminReplacementCandidates = async (userId: string, bookingId: string) => {
  const scope = await getMiniAdminBookingReplacementScope(userId, bookingId);
  try {
    const candidates = await getReplacementCandidates(
      bookingId,
      scope.bookingScope,
      scope.workerScope
    );
    return candidates.map((candidate) => ({
      id: candidate.id,
      userId: candidate.userId,
      experience: candidate.experience,
      rating: candidate.rating,
      skills: candidate.skills,
      locations: candidate.locations,
      user: { id: candidate.user.id, name: candidate.user.name },
    }));
  } catch (error) {
    return mapBookingOperationError(error);
  }
};

export const reassignMiniAdminBooking = async (userId: string, bookingId: string, input: unknown) => {
  const { newWorkerId } = miniAdminBookingReassignmentSchema.parse(input);
  const scope = await getMiniAdminBookingReplacementScope(userId, bookingId);
  try {
    await reassignBooking(
      bookingId,
      newWorkerId,
      scope.bookingScope,
      scope.workerScope,
      userId
    );
  } catch (error) {
    mapBookingOperationError(error);
  }
  return getMiniAdminBooking(userId, bookingId);
};

const miniAdminRequirementSelect = {
  id: true,
  city: true,
  state: true,
  joiningDate: true,
  requiredWorkerCount: true,
  status: true,
  source: true,
  createdAt: true,
  updatedAt: true,
  category: { select: { name: true } },
  subCategory: { select: { name: true } },
} as const;

export const getMiniAdminRequirements = async (userId: string) => {
  const territories = await getAssignedActiveTerritories(userId);
  return prisma.requirement.findMany({
    where: requirementTerritoryWhere(territories),
    select: miniAdminRequirementSelect,
    orderBy: { createdAt: "desc" },
  });
};

export const getMiniAdminRequirement = async (userId: string, requirementId: string) => {
  const territories = await getAssignedActiveTerritories(userId);
  const requirement = await prisma.requirement.findFirst({
    where: { AND: [{ id: requirementId }, requirementTerritoryWhere(territories)] },
    select: {
      ...miniAdminRequirementSelect,
      assignmentMode: true,
      backupPoolSize: true,
      candidates: {
        where: { workerProfile: workerTerritoryWhere(territories) },
        select: {
          id: true,
          workerProfileId: true,
          status: true,
          matchScore: true,
          matchReason: true,
          rank: true,
          offeredAt: true,
          acceptedAt: true,
          assignedAt: true,
          workerProfile: { select: { ...miniAdminRequirementWorkerSelect } },
          replacementRequestsCurrent: {
            select: {
              id: true,
              status: true,
              reason: true,
              createdAt: true,
              replacementCandidateId: true,
              replacementCandidate: {
                select: {
                  id: true,
                  workerProfile: { select: { user: { select: { name: true } } } },
                },
              },
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: [{ rank: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  if (!requirement) throw new MiniAdminError("Requirement not found in your active territories.", 404);
  return {
    ...requirement,
    candidates: requirement.candidates.map((candidate) => {
      const worker = candidate.workerProfile;
      const profileLocationAllowed = territories.some(({ city, state }) => city === worker.city && state === worker.state);
      return {
        ...candidate,
        workerProfile: {
          ...worker,
          city: profileLocationAllowed ? worker.city : null,
          state: profileLocationAllowed ? worker.state : null,
          locations: worker.locations.filter((location) => territories.some((territory) => territory.city === location.city && territory.state === location.state)),
        },
      };
    }),
  };
};

const miniAdminRequirementWorkerSelect = {
  id: true,
  userId: true,
  isVerified: true,
  isSuspended: true,
  isAvailable: true,
  city: true,
  state: true,
  experience: true,
  profilePhotoUrl: true,
  user: { select: { id: true, name: true } },
  skills: { select: { subCategory: { select: { id: true, name: true } } } },
  locations: { select: { city: true, state: true, isPrimary: true } },
} as const;

const mapRequirementOperationError = (error: unknown): never => {
  if (error instanceof Error && (error.message === "Requirement not found" || error.message.includes("assigned territory"))) {
    throw new MiniAdminError("Requirement not found in your active territories.", 404);
  }
  if (error instanceof Error && (error.message.includes("no longer") || error.message.includes("already assigned") || error.message.includes("already has a pending offer"))) {
    throw new MiniAdminError(error.message, 409);
  }
  if (error instanceof Error) throw new MiniAdminError(error.message, 400);
  throw error;
};

const getMiniAdminRequirementScope = async (userId: string) => {
  const territories = await getAssignedActiveTerritories(userId);
  return {
    requirementScope: requirementTerritoryWhere(territories),
    workerScope: workerTerritoryWhere(territories),
    actorId: userId,
  };
};

export const generateMiniAdminRequirementMatches = async (userId: string, requirementId: string) => {
  const scope = await getMiniAdminRequirementScope(userId);
  try {
    const candidates = await generateRequirementMatches(requirementId, userId, true, {
      requirementScope: scope.requirementScope,
      workerScope: scope.workerScope,
      actorId: scope.actorId,
    });
    return candidates.map(({ id, workerProfileId, status }) => ({ id, workerProfileId, status }));
  } catch (error) {
    mapRequirementOperationError(error);
  }
};

export const buildMiniAdminAssignmentPool = async (userId: string, requirementId: string) => {
  const scope = await getMiniAdminRequirementScope(userId);
  try {
    const candidates = await buildAssignmentPool(requirementId, userId, true, scope);
    return candidates.map(({ id, workerProfileId, status }) => ({ id, workerProfileId, status }));
  } catch (error) {
    mapRequirementOperationError(error);
  }
};

export const assignMiniAdminRequirementWorker = async (userId: string, requirementId: string, input: unknown) => {
  const { workerProfileId, replacementRequestId } = miniAdminRequirementAssignmentSchema.parse(input);
  const scope = await getMiniAdminRequirementScope(userId);
  try {
    const candidate = await assignRequirementWorker(requirementId, workerProfileId, userId, true, replacementRequestId, scope);
    return candidate ? { id: candidate.id, workerProfileId: candidate.workerProfileId, status: candidate.status } : null;
  } catch (error) {
    mapRequirementOperationError(error);
  }
};

export const requestMiniAdminAssignmentReplacement = async (
  userId: string,
  requirementId: string,
  candidateId: string,
  input: unknown
) => {
  const { reason } = miniAdminReplacementRequestSchema.parse(input);
  const scope = await getMiniAdminRequirementScope(userId);
  try {
    const request = await requestAssignmentReplacement(requirementId, candidateId, userId, reason, true, scope);
    return { id: request.id, requirementId: request.requirementId, status: request.status };
  } catch (error) {
    mapRequirementOperationError(error);
  }
};

export const cancelMiniAdminAssignmentReplacement = async (
  userId: string,
  requirementId: string,
  replacementRequestId: string
) => {
  const scope = await getMiniAdminRequirementScope(userId);
  try {
    const request = await cancelAssignmentReplacement(requirementId, replacementRequestId, userId, true, scope);
    return request ? { id: request.id, status: request.status, replacementCandidateId: request.replacementCandidateId } : null;
  } catch (error) {
    mapRequirementOperationError(error);
  }
};
