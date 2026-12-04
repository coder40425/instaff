import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { releaseWorkerAvailabilityIfIdle } from "../matching/assignment.service";
import { workerLocationWhere } from "../../utils/workerLocation";
import {
  cancelBookingWithRole,
  includeBookingCancellationMetadata,
} from "../booking/cancellation.service";
import { recordMiniAdminAction } from "../audit/activity-log.service";

const partnerAdminSelect = {
  id: true,
  partnerType: true,
  status: true,
  workerLimit: true,
  createdAt: true,
  user: { select: { id: true, name: true } },
} as const;

export const getPendingPartners = () =>
  prisma.partnerProfile.findMany({
    where: { status: "PENDING" },
    select: partnerAdminSelect,
    orderBy: { createdAt: "asc" },
  });

export const getAllPartners = () =>
  prisma.partnerProfile.findMany({
    select: partnerAdminSelect,
    orderBy: { createdAt: "desc" },
  });

const updatePartnerStatus = async (
  partnerProfileId: string,
  currentStatus: "PENDING" | "APPROVED" | "SUSPENDED",
  nextStatus: "APPROVED" | "REJECTED" | "SUSPENDED",
  scope?: Prisma.PartnerProfileWhereInput,
  auditActorId?: string
) => {
  if (scope) {
    if (!auditActorId) throw new Error("A Mini Admin audit actor is required for scoped updates.");
    return prisma.$transaction(async (tx) => {
      const where = { AND: [{ id: partnerProfileId, status: currentStatus }, scope] };
      const before = await tx.partnerProfile.findFirst({ where, select: { status: true } });
      if (!before) throw new Error("Partner not found in permitted scope");
      const updated = await tx.partnerProfile.updateMany({ where, data: { status: nextStatus } });
      if (updated.count !== 1) throw new Error("Partner status changed before the operation completed");
      await recordMiniAdminAction(tx, auditActorId, "PARTNER_STATUS_CHANGED", "PARTNER", partnerProfileId, null, {
        before: { status: before.status },
        after: { status: nextStatus },
      });
      return tx.partnerProfile.findUnique({ where: { id: partnerProfileId }, select: partnerAdminSelect });
    });
  }

  const updated = await prisma.partnerProfile.updateMany({
    where: { id: partnerProfileId, status: currentStatus },
    data: { status: nextStatus },
  });

  if (updated.count !== 1) {
    const partner = await prisma.partnerProfile.findUnique({
      where: { id: partnerProfileId },
      select: { id: true, status: true },
    });
    if (!partner) throw new Error("Partner not found");
    throw new Error(`Partner must be ${currentStatus.toLowerCase()} to change to ${nextStatus.toLowerCase()}`);
  }

  return prisma.partnerProfile.findUnique({
    where: { id: partnerProfileId },
    select: partnerAdminSelect,
  });
};

export const approvePartner = (partnerProfileId: string, scope?: Prisma.PartnerProfileWhereInput, auditActorId?: string) =>
  updatePartnerStatus(partnerProfileId, "PENDING", "APPROVED", scope, auditActorId);

export const rejectPartner = (partnerProfileId: string, scope?: Prisma.PartnerProfileWhereInput, auditActorId?: string) =>
  updatePartnerStatus(partnerProfileId, "PENDING", "REJECTED", scope, auditActorId);

export const suspendPartner = (partnerProfileId: string, scope?: Prisma.PartnerProfileWhereInput, auditActorId?: string) =>
  updatePartnerStatus(partnerProfileId, "APPROVED", "SUSPENDED", scope, auditActorId);

export const reactivatePartner = (partnerProfileId: string, scope?: Prisma.PartnerProfileWhereInput, auditActorId?: string) =>
  updatePartnerStatus(partnerProfileId, "SUSPENDED", "APPROVED", scope, auditActorId);

export const getPartnerVerificationDetails = async (
  partnerProfileId: string,
  scope?: Prisma.PartnerProfileWhereInput
) => {
  const select = {
      id: true,
      partnerType: true,
      status: true,
      createdAt: true,
      businessName: true,
      contactPerson: true,
      email: true,
      alternatePhone: true,
      profilePhotoUrl: true,
      businessRegistrationNumber: true,
      panNumber: true,
      gstin: true,
      website: true,
      description: true,
      addressLine1: true,
      addressLine2: true,
      city: true,
      district: true,
      state: true,
      postalCode: true,
      country: true,
      user: { select: { id: true, name: true, phone: true } },
      documents: {
        select: {
          id: true,
          documentType: true,
          fileName: true,
          mimeType: true,
          fileSize: true,
          verificationStatus: true,
          reviewedBy: true,
          reviewedAt: true,
          rejectionReason: true,
          createdAt: true,
          submissionId: true,
        },
        orderBy: { createdAt: "desc" },
      },
      verificationSubmissions: {
        select: {
          id: true,
          proposedChanges: true,
          status: true,
          submittedAt: true,
          reviewedBy: true,
          reviewedAt: true,
          rejectionReason: true,
          documents: {
            select: {
              id: true,
              documentType: true,
              fileName: true,
              mimeType: true,
              fileSize: true,
              verificationStatus: true,
              reviewedBy: true,
              reviewedAt: true,
              rejectionReason: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { submittedAt: "desc" },
      },
  } as const;
  const partner = scope
    ? await prisma.partnerProfile.findFirst({ where: { AND: [{ id: partnerProfileId }, scope] }, select })
    : await prisma.partnerProfile.findUnique({ where: { id: partnerProfileId }, select });
  if (!partner) throw new Error("Partner not found");
  return partner;
};

const readProposedChanges = (value: Prisma.JsonValue) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Verification submission has invalid proposed changes");
  }

  const allowedFields = new Set([
    "name",
    "businessRegistrationNumber",
    "panNumber",
    "gstin",
  ]);
  const changes: Record<string, string | null> = {};
  for (const [key, fieldValue] of Object.entries(value)) {
    if (!allowedFields.has(key)) {
      throw new Error("Verification submission contains an unsupported field");
    }
    if (fieldValue !== null && typeof fieldValue !== "string") {
      throw new Error("Verification submission contains an invalid field value");
    }
    if (typeof fieldValue === "string" && fieldValue.trim() !== fieldValue) {
      throw new Error("Verification submission contains an unnormalized field value");
    }
    if (key === "name" && (typeof fieldValue !== "string" || fieldValue.length < 1 || fieldValue.length > 100)) {
      throw new Error("Verification submission contains an invalid account name");
    }
    if (key === "businessRegistrationNumber" && typeof fieldValue === "string" && fieldValue.length > 100) {
      throw new Error("Verification submission contains an invalid business registration number");
    }
    if (key === "panNumber" && fieldValue !== null && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(fieldValue!)) {
      throw new Error("Verification submission contains an invalid PAN");
    }
    if (key === "gstin" && fieldValue !== null && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(fieldValue!)) {
      throw new Error("Verification submission contains an invalid GSTIN");
    }
    changes[key] = fieldValue;
  }
  if (Object.keys(changes).length === 0) {
    throw new Error("Verification submission has no proposed changes");
  }
  return changes;
};

export const approvePartnerVerificationSubmission = async (
  partnerProfileId: string,
  submissionId: string,
  reviewerId: string,
  scope?: Prisma.PartnerProfileWhereInput
) =>
  prisma.$transaction(async (tx) => {
    if (scope) {
      const partner = await tx.partnerProfile.findFirst({
        where: { AND: [{ id: partnerProfileId }, scope] },
        select: { id: true },
      });
      if (!partner) throw new Error("Partner not found in permitted scope");
    }
    const submission = await tx.partnerVerificationSubmission.findUnique({
      where: { id: submissionId },
      select: { id: true, partnerProfileId: true, proposedChanges: true, status: true },
    });
    if (!submission || submission.partnerProfileId !== partnerProfileId) {
      throw new Error("Verification submission not found for this Partner");
    }
    if (submission.status !== "PENDING") {
      throw new Error("Verification submission is no longer pending review");
    }

    const changes = readProposedChanges(submission.proposedChanges);
    const claimed = await tx.partnerVerificationSubmission.updateMany({
      where: {
        id: submissionId,
        partnerProfileId,
        status: "PENDING",
        ...(scope ? { partnerProfile: scope } : {}),
      },
      data: { status: "APPROVED", reviewedBy: reviewerId, reviewedAt: new Date(), rejectionReason: null },
    });
    if (claimed.count !== 1) throw new Error("Verification submission is no longer pending review");

    const profileChanges: Prisma.PartnerProfileUpdateInput = {};
    if (Object.prototype.hasOwnProperty.call(changes, "businessRegistrationNumber")) {
      profileChanges.businessRegistrationNumber = changes.businessRegistrationNumber;
    }
    if (Object.prototype.hasOwnProperty.call(changes, "panNumber")) profileChanges.panNumber = changes.panNumber;
    if (Object.prototype.hasOwnProperty.call(changes, "gstin")) profileChanges.gstin = changes.gstin;
    if (Object.keys(profileChanges).length > 0) {
      await tx.partnerProfile.update({ where: { id: partnerProfileId }, data: profileChanges });
    }
    if (Object.prototype.hasOwnProperty.call(changes, "name")) {
      const partner = await tx.partnerProfile.findUnique({
        where: { id: partnerProfileId },
        select: { userId: true },
      });
      if (!partner) throw new Error("Partner not found");
      await tx.user.update({ where: { id: partner.userId }, data: { name: changes.name! } });
    }

    if (scope) {
      await recordMiniAdminAction(
        tx,
        reviewerId,
        "PARTNER_VERIFICATION_SUBMISSION_APPROVED",
        "PARTNER_VERIFICATION_SUBMISSION",
        submissionId,
        null,
        { partnerProfileId, before: { status: "PENDING" }, after: { status: "APPROVED" } }
      );
    }

    return tx.partnerVerificationSubmission.findUniqueOrThrow({
      where: { id: submissionId },
      select: { id: true, status: true, reviewedBy: true, reviewedAt: true, rejectionReason: true },
    });
  });

export const rejectPartnerVerificationSubmission = async (
  partnerProfileId: string,
  submissionId: string,
  reviewerId: string,
  reason: string,
  scope?: Prisma.PartnerProfileWhereInput
) => {
  if (scope) {
    return prisma.$transaction(async (tx) => {
      const result = await tx.partnerVerificationSubmission.updateMany({
        where: {
          id: submissionId,
          partnerProfileId,
          status: "PENDING",
          partnerProfile: scope,
        },
        data: { status: "REJECTED", reviewedBy: reviewerId, reviewedAt: new Date(), rejectionReason: reason },
      });
      if (result.count !== 1) {
        const submission = await tx.partnerVerificationSubmission.findFirst({
          where: { id: submissionId, partnerProfileId, partnerProfile: scope },
          select: { status: true },
        });
        if (!submission) throw new Error("Verification submission not found in permitted scope");
        throw new Error("Verification submission is no longer pending review");
      }
      await recordMiniAdminAction(
        tx,
        reviewerId,
        "PARTNER_VERIFICATION_SUBMISSION_REJECTED",
        "PARTNER_VERIFICATION_SUBMISSION",
        submissionId,
        reason,
        { partnerProfileId, before: { status: "PENDING" }, after: { status: "REJECTED" } }
      );
      return tx.partnerVerificationSubmission.findUniqueOrThrow({
        where: { id: submissionId },
        select: { id: true, status: true, reviewedBy: true, reviewedAt: true, rejectionReason: true },
      });
    });
  }

  const result = await prisma.partnerVerificationSubmission.updateMany({
    where: { id: submissionId, partnerProfileId, status: "PENDING" },
    data: { status: "REJECTED", reviewedBy: reviewerId, reviewedAt: new Date(), rejectionReason: reason },
  });
  if (result.count !== 1) {
    const submission = await prisma.partnerVerificationSubmission.findUnique({
      where: { id: submissionId },
      select: { partnerProfileId: true, status: true },
    });
    if (!submission || submission.partnerProfileId !== partnerProfileId) {
      throw new Error("Verification submission not found for this Partner");
    }
    throw new Error("Verification submission is no longer pending review");
  }
  return prisma.partnerVerificationSubmission.findUniqueOrThrow({
    where: { id: submissionId },
    select: { id: true, status: true, reviewedBy: true, reviewedAt: true, rejectionReason: true },
  });
};

const reviewPartnerDocument = async (
  partnerProfileId: string,
  documentId: string,
  reviewerId: string,
  status: "VERIFIED" | "REJECTED",
  rejectionReason: string | null,
  scope?: Prisma.PartnerProfileWhereInput
) => {
  if (scope) {
    return prisma.$transaction(async (tx) => {
      const result = await tx.partnerDocument.updateMany({
        where: { id: documentId, partnerProfileId, verificationStatus: "PENDING", partnerProfile: scope },
        data: { verificationStatus: status, reviewedBy: reviewerId, reviewedAt: new Date(), rejectionReason },
      });
      if (result.count !== 1) {
        const document = await tx.partnerDocument.findFirst({
          where: { id: documentId, partnerProfileId, partnerProfile: scope },
          select: { verificationStatus: true },
        });
        if (!document) throw new Error("Document not found in permitted scope");
        throw new Error("Document is no longer pending review");
      }
      await recordMiniAdminAction(
        tx,
        reviewerId,
        `PARTNER_DOCUMENT_${status}`,
        "PARTNER_DOCUMENT",
        documentId,
        rejectionReason,
        { partnerProfileId, before: { verificationStatus: "PENDING" }, after: { verificationStatus: status } }
      );
      return tx.partnerDocument.findUniqueOrThrow({
        where: { id: documentId },
        select: { id: true, verificationStatus: true, reviewedBy: true, reviewedAt: true, rejectionReason: true },
      });
    });
  }

  const result = await prisma.partnerDocument.updateMany({
    where: {
      id: documentId,
      partnerProfileId,
      verificationStatus: "PENDING",
    },
    data: {
      verificationStatus: status,
      reviewedBy: reviewerId,
      reviewedAt: new Date(),
      rejectionReason,
    },
  });
  if (result.count !== 1) {
    const document = await prisma.partnerDocument.findUnique({
      where: { id: documentId },
      select: { partnerProfileId: true, verificationStatus: true },
    });
    if (!document || document.partnerProfileId !== partnerProfileId) {
      throw new Error("Document not found for this Partner");
    }
    throw new Error("Document is no longer pending review");
  }
  return prisma.partnerDocument.findUniqueOrThrow({
    where: { id: documentId },
    select: { id: true, verificationStatus: true, reviewedBy: true, reviewedAt: true, rejectionReason: true },
  });
};

export const approvePartnerDocument = (
  partnerProfileId: string,
  documentId: string,
  reviewerId: string,
  scope?: Prisma.PartnerProfileWhereInput
) => reviewPartnerDocument(partnerProfileId, documentId, reviewerId, "VERIFIED", null, scope);

export const rejectPartnerDocument = (
  partnerProfileId: string,
  documentId: string,
  reviewerId: string,
  reason: string,
  scope?: Prisma.PartnerProfileWhereInput
) => reviewPartnerDocument(partnerProfileId, documentId, reviewerId, "REJECTED", reason, scope);

export const getPendingWorkers = async () => {
  return prisma.workerProfile.findMany({
    where: { isVerified: false, rejectionReason: null },
    include: {
      user: true,
      skills: { include: { subCategory: { include: { category: true } } } },
      locations: { orderBy: [{ isPrimary: "desc" }, { city: "asc" }] },
    },
  });
};

const updateWorkerWithinScope = async (
  userId: string,
  scope: Prisma.WorkerProfileWhereInput,
  data: Prisma.WorkerProfileUpdateManyMutationInput,
  actorId: string,
  action: string,
  reason: string | null
) => {
  return prisma.$transaction(async (tx) => {
    const where = { AND: [{ userId }, scope] };
    const before = await tx.workerProfile.findFirst({
      where,
      select: { isVerified: true, isSuspended: true },
    });
    if (!before) throw new Error("Worker not found in permitted scope.");

    const result = await tx.workerProfile.updateMany({ where, data });
    if (result.count !== 1) throw new Error("Worker not found in permitted scope.");

    const after = await tx.workerProfile.findUniqueOrThrow({
      where: { userId },
      select: { isVerified: true, isSuspended: true },
    });
    await tx.activityLog.create({
      data: {
        actorId,
        actorRole: "MINI_ADMIN",
        action,
        entityType: "WORKER",
        entityId: userId,
        reason,
        metadata: { before, after },
      },
    });
    return tx.workerProfile.findUniqueOrThrow({ where: { userId } });
  });
};

export const approveWorker = async (
  userId: string,
  adminId: string,
  scope?: Prisma.WorkerProfileWhereInput,
  auditActorId?: string
) => {
  const data = { isVerified: true, verifiedAt: new Date(), verifiedBy: adminId, rejectionReason: null };
  if (scope) {
    if (!auditActorId) throw new Error("A Mini Admin audit actor is required for scoped updates.");
    return updateWorkerWithinScope(userId, scope, data, auditActorId, "WORKER_APPROVED", null);
  }
  return prisma.workerProfile.update({
    where: { userId },
    data,
  });
};

export const rejectWorker = async (
  userId: string,
  reason: string,
  scope?: Prisma.WorkerProfileWhereInput,
  auditActorId?: string
) => {
  const data = { isVerified: false, rejectionReason: reason };
  if (scope) {
    if (!auditActorId) throw new Error("A Mini Admin audit actor is required for scoped updates.");
    return updateWorkerWithinScope(userId, scope, data, auditActorId, "WORKER_REJECTED", reason);
  }
  return prisma.workerProfile.update({ where: { userId }, data });
};

export const suspendWorker = async (
  userId: string,
  reason: string,
  scope?: Prisma.WorkerProfileWhereInput,
  auditActorId?: string
) => {
  if (scope) {
    if (!auditActorId) throw new Error("A Mini Admin audit actor is required for scoped updates.");
    return updateWorkerWithinScope(
      userId,
      scope,
      { isSuspended: true, suspensionReason: reason },
      auditActorId,
      "WORKER_SUSPENDED",
      reason
    );
  }
  return prisma.workerProfile.update({ where: { userId }, data: { isSuspended: true, suspensionReason: reason } });
};

export const reactivateWorker = async (
  userId: string,
  scope?: Prisma.WorkerProfileWhereInput,
  auditActorId?: string
) => {
  if (scope) {
    if (!auditActorId) throw new Error("A Mini Admin audit actor is required for scoped updates.");
    return updateWorkerWithinScope(
      userId,
      scope,
      { isSuspended: false, suspensionReason: null },
      auditActorId,
      "WORKER_REACTIVATED",
      null
    );
  }
  return prisma.workerProfile.update({ where: { userId }, data: { isSuspended: false, suspensionReason: null } });
};

export const getAllBookings = async () => {
  const bookings = await prisma.booking.findMany({
    include: { subCategory: { include: { category: true } } },
    orderBy: { createdAt: "desc" },
  });
  return bookings.map(includeBookingCancellationMetadata);
};

export const getAnalytics = async () => {
  const totalCustomers    = await prisma.user.count({ where: { role: "CUSTOMER" } });
  const totalWorkers      = await prisma.user.count({ where: { role: "WORKER" } });
  const verifiedWorkers   = await prisma.workerProfile.count({ where: { isVerified: true } });
  const totalBookings     = await prisma.booking.count();
  const completedBookings = await prisma.booking.count({ where: { status: "COMPLETED" } });
  const revenueData       = await prisma.booking.aggregate({ _sum: { platformFee: true } });
  const totalPendingPayouts = await prisma.workerWallet.aggregate({ _sum: { pendingBalance: true } });

  return {
    totalCustomers,
    totalWorkers,
    verifiedWorkers,
    totalBookings,
    completedBookings,
    totalRevenue:        revenueData._sum.platformFee || 0,
    totalPendingPayouts: totalPendingPayouts._sum.pendingBalance || 0,
  };
};

export type MiniAdminAuditFilters = {
  miniAdminId?: string;
  action?: string;
  entityType?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
};

export const getMiniAdminAuditLogs = async (filters: MiniAdminAuditFilters = {}) => {
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(filters.limit ?? 50)));
  const dateFrom = filters.dateFrom
    ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom) ? `${filters.dateFrom}T00:00:00.000Z` : filters.dateFrom)
    : undefined;
  const dateTo = filters.dateTo
    ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo) ? `${filters.dateTo}T23:59:59.999Z` : filters.dateTo)
    : undefined;
  if ((dateFrom && Number.isNaN(dateFrom.getTime())) || (dateTo && Number.isNaN(dateTo.getTime()))) {
    throw new Error("Audit date filters must be valid dates.");
  }
  if (dateFrom && dateTo && dateFrom > dateTo) throw new Error("Start date must be before end date.");

  const where: Prisma.ActivityLogWhereInput = {
    actorRole: "MINI_ADMIN",
    ...(filters.miniAdminId ? { actorId: filters.miniAdminId } : {}),
    ...(filters.action ? { action: filters.action } : {}),
    ...(filters.entityType ? { entityType: filters.entityType } : {}),
    ...(dateFrom || dateTo ? { createdAt: { ...(dateFrom ? { gte: dateFrom } : {}), ...(dateTo ? { lte: dateTo } : {}) } } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      include: { actor: { select: { id: true, name: true, phone: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.activityLog.count({ where }),
  ]);
  const metadataString = (metadata: Prisma.JsonValue | null, key: string): string | undefined => {
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata) || !(key in metadata)) return undefined;
    const value = metadata[key];
    return typeof value === "string" ? value : undefined;
  };
  const workerIds = items.filter((item) => item.entityType === "WORKER").map((item) => item.entityId);
  const partnerIds = items.flatMap((item) => {
    if (item.entityType === "PARTNER") return [item.entityId];
    if (item.entityType === "PARTNER_DOCUMENT" || item.entityType === "PARTNER_VERIFICATION_SUBMISSION") {
      const id = metadataString(item.metadata, "partnerProfileId");
      return id ? [id] : [];
    }
    return [];
  });
  const bookingIds = items.filter((item) => item.entityType === "BOOKING").map((item) => item.entityId);
  const requirementIds = items.flatMap((item) => {
    if (item.entityType === "REQUIREMENT") return [item.entityId];
    if (item.entityType === "REQUIREMENT_CANDIDATE" || item.entityType === "REPLACEMENT_REQUEST") {
      const id = metadataString(item.metadata, "requirementId");
      return id ? [id] : [];
    }
    return [];
  });
  const complaintIds = items.filter((item) => item.entityType === "COMPLAINT").map((item) => item.entityId);
  const [workers, partners, bookings, requirements, complaints] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: workerIds } }, select: { id: true, name: true } }),
    prisma.partnerProfile.findMany({ where: { id: { in: partnerIds } }, select: { id: true, businessName: true, user: { select: { name: true } } } }),
    prisma.booking.findMany({ where: { id: { in: bookingIds } }, select: { id: true, city: true, workerName: true, subCategory: { select: { name: true } } } }),
    prisma.requirement.findMany({ where: { id: { in: requirementIds } }, select: { id: true, city: true, state: true, subCategory: { select: { name: true } } } }),
    prisma.complaint.findMany({ where: { id: { in: complaintIds } }, select: { id: true, reason: true } }),
  ]);
  const workerNames = new Map(workers.map((worker) => [worker.id, worker.name]));
  const partnerNames = new Map(partners.map((partner) => [partner.id, partner.businessName || partner.user.name]));
  const bookingNames = new Map(bookings.map((booking) => [booking.id, `${booking.subCategory.name} · ${booking.city} · ${booking.workerName}`]));
  const requirementNames = new Map(requirements.map((requirement) => [requirement.id, `${requirement.subCategory.name} · ${requirement.city}${requirement.state ? `, ${requirement.state}` : ""}`]));
  const complaintNames = new Map(complaints.map((complaint) => [complaint.id, complaint.reason]));
  const enrichedItems = items.map((item) => {
    let entityName: string | null = null;
    if (item.entityType === "WORKER") entityName = workerNames.get(item.entityId) ?? null;
    if (item.entityType === "PARTNER") entityName = partnerNames.get(item.entityId) ?? null;
    if (item.entityType === "PARTNER_DOCUMENT" || item.entityType === "PARTNER_VERIFICATION_SUBMISSION") {
      const partnerId = metadataString(item.metadata, "partnerProfileId");
      entityName = partnerId ? partnerNames.get(partnerId) ?? null : null;
    }
    if (item.entityType === "BOOKING") entityName = bookingNames.get(item.entityId) ?? null;
    if (item.entityType === "COMPLAINT") entityName = complaintNames.get(item.entityId) ?? null;
    if (item.entityType === "REQUIREMENT") entityName = requirementNames.get(item.entityId) ?? null;
    if (item.entityType === "REQUIREMENT_CANDIDATE" || item.entityType === "REPLACEMENT_REQUEST") {
      const requirementId = metadataString(item.metadata, "requirementId");
      entityName = requirementId ? requirementNames.get(requirementId) ?? null : null;
    }
    return { ...item, entityName };
  });
  return { items: enrichedItems, total, page, limit, totalPages: total ? Math.ceil(total / limit) : 0 };
};

export const forceCompleteBooking = async (
  bookingId: string,
  scope?: Prisma.BookingWhereInput,
  auditActorId?: string
) => {
  if (scope) {
    if (!auditActorId) throw new Error("A Mini Admin audit actor is required for scoped updates.");
    return prisma.$transaction(async (tx) => {
      const where: Prisma.BookingWhereInput = {
        AND: [{ id: bookingId, status: { notIn: ["COMPLETED", "CANCELLED"] } }, scope],
      };
      const before = await tx.booking.findFirst({ where, select: { status: true, workerId: true } });
      if (!before) throw new Error("Booking not found in permitted scope or is already closed");
      const completedAt = new Date();
      const update = await tx.booking.updateMany({ where, data: { status: "COMPLETED", completedAt } });
      if (update.count !== 1) throw new Error("Booking changed before force completion");
      await releaseWorkerAvailabilityIfIdle(tx, before.workerId);
      await recordMiniAdminAction(tx, auditActorId, "BOOKING_FORCE_COMPLETED", "BOOKING", bookingId, null, {
        before: { status: before.status, workerId: before.workerId },
        after: { status: "COMPLETED", workerId: before.workerId },
      });
      return tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
    });
  }
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.update({
      where: { id: bookingId },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    await releaseWorkerAvailabilityIfIdle(tx, booking.workerId);
    return booking;
  });
};

export const forceCancelBooking = (
  bookingId: string,
  reason: unknown,
  scope?: Prisma.BookingWhereInput,
  auditActorId?: string
) => cancelBookingWithRole(
  bookingId,
  scope ? { role: "MINI_ADMIN", userId: auditActorId } : { role: "ADMIN" },
  reason,
  scope ? { scope, auditActorId } : undefined
);

export const reassignBooking = async (
  bookingId: string,
  newWorkerId: string,
  bookingScope?: Prisma.BookingWhereInput,
  workerScope?: Prisma.WorkerProfileWhereInput,
  auditActorId?: string
) => {
  if (bookingScope && (!workerScope || !auditActorId)) {
    throw new Error("Territory worker scope and audit actor are required for scoped reassignment.");
  }
  const booking = bookingScope
    ? await prisma.booking.findFirst({ where: { AND: [{ id: bookingId }, bookingScope] } })
    : await prisma.booking.findUnique({ where: { id: bookingId } });

  if (!booking) {
    throw new Error(bookingScope ? "Booking not found in permitted scope" : "Booking not found");
  }

  if (
    booking.status === "COMPLETED" ||
    booking.status === "CANCELLED"
  ) {
    throw new Error("Cannot assign a worker to a closed booking");
  }

  const workerInclude = {
    user: true,
    skills: {
      include: {
        subCategory: true,
      },
    },
  } as const;
  const worker = workerScope
    ? await prisma.workerProfile.findFirst({ where: { AND: [{ userId: newWorkerId }, workerScope] }, include: workerInclude })
    : await prisma.workerProfile.findUnique({
        where: { userId: newWorkerId },
        include: workerInclude,
      });

  if (!worker) {
    throw new Error("Worker not found");
  }

  if (!worker.isVerified) {
    throw new Error("Worker not verified");
  }

  if (worker.isSuspended) {
    throw new Error("Worker suspended");
  }

  if (!worker.isAvailable) {
    throw new Error("Worker unavailable");
  }

  const activeRequirementAssignment = await prisma.requirementCandidate.findFirst({
    where: {
      workerProfileId: worker.id,
      status: "ASSIGNED",
      replacementRequestsCurrent: { none: { status: "RESOLVED" } },
      requirement: { status: { in: ["OPEN", "MATCHING", "FILLED"] } },
    },
    select: { id: true },
  });
  if (activeRequirementAssignment) {
    throw new Error("Worker already has an active assignment");
  }

  // Worker must actually provide the required work type
  const hasRequiredSkill = worker.skills.some(
    (skill) => skill.subCategoryId === booking.subCategoryId
  );

  if (!hasRequiredSkill) {
    throw new Error(
      "Worker does not offer the required service"
    );
  }

  // Don't assign the same worker again
  if (booking.workerId === newWorkerId) {
    throw new Error("This worker is already assigned");
  }

  const result = await prisma.$transaction(async (tx) => {
    const lockedBooking = await tx.booking.findFirst({
      where: bookingScope
        ? { AND: [{ id: bookingId, status: { notIn: ["COMPLETED", "CANCELLED"] } }, bookingScope] }
        : { id: bookingId, status: { notIn: ["COMPLETED", "CANCELLED"] } },
      select: { id: true, status: true, workerId: true },
    });
    if (!lockedBooking) throw new Error("Cannot assign a worker to a closed booking");

    if (workerScope) {
      const targetWorker = await tx.workerProfile.updateMany({
        where: {
          AND: [{ id: worker.id, isVerified: true, isSuspended: false, isAvailable: true }, workerScope],
        },
        data: { updatedAt: new Date() },
      });
      if (targetWorker.count !== 1) throw new Error("Replacement worker is no longer available in the assigned territory");
    }

    const activeRequirementAssignment = await tx.requirementCandidate.findFirst({
      where: {
        workerProfileId: worker.id,
        status: "ASSIGNED",
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
        requirement: { status: { in: ["OPEN", "MATCHING", "FILLED"] } },
      },
      select: { id: true },
    });
    if (activeRequirementAssignment) {
      throw new Error("Worker already has an active assignment");
    }

    // Update booking
    const updatedBooking = await tx.booking.update({
      where: { id: bookingId },
      data: {
        workerId: newWorkerId,
        workerName: worker.user.name,
        workerPhone: worker.user.phone,

        // New worker must accept the assignment
        status: "PENDING",
        acceptedAt: null,

        // Record replacement information
        replacementWorkerId: newWorkerId,
        replacementAssignedAt: new Date(),
      },

      include: {
        subCategory: {
          include: {
            category: true,
          },
        },
      },
    });

    await releaseWorkerAvailabilityIfIdle(tx, lockedBooking.workerId);

    if (bookingScope && auditActorId) {
      await recordMiniAdminAction(tx, auditActorId, "BOOKING_REASSIGNED", "BOOKING", bookingId, null, {
        before: { status: lockedBooking.status, workerId: lockedBooking.workerId },
        after: { status: "PENDING", workerId: newWorkerId },
      });
    }

    return updatedBooking;
  });

  return result;
};

export const getReplacementCandidates = async (
  bookingId: string,
  bookingScope?: Prisma.BookingWhereInput,
  workerScope?: Prisma.WorkerProfileWhereInput
) => {
  const booking = bookingScope
    ? await prisma.booking.findFirst({ where: { AND: [{ id: bookingId }, bookingScope] } })
    : await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw new Error(bookingScope ? "Booking not found in permitted scope" : "Booking not found");

  if (workerScope) {
    return prisma.workerProfile.findMany({
      where: {
        AND: [workerScope, workerLocationWhere(booking.city)],
        isVerified: true,
        isAvailable: true,
        isSuspended: false,
        userId: { not: booking.workerId },
        skills: { some: { subCategoryId: booking.subCategoryId } },
      },
      select: {
        id: true,
        userId: true,
        experience: true,
        expectedSalary: true,
        isVerified: true,
        isAvailable: true,
        isSuspended: true,
        rating: true,
        totalReviews: true,
        profilePhotoUrl: true,
        city: true,
        state: true,
        user: { select: { id: true, name: true, phone: true } },
        skills: { select: { id: true, subCategory: { select: { name: true } } } },
        locations: { select: { city: true, state: true, isPrimary: true } },
      },
    });
  }

  return prisma.workerProfile.findMany({
    where: {
      isVerified: true, isAvailable: true, isSuspended: false,
      ...workerLocationWhere(booking.city),
      userId: { not: booking.workerId },
      skills: { some: { subCategoryId: booking.subCategoryId } },
    },
    include: {
      user: true,
      skills: { include: { subCategory: { include: { category: true } } } },
      locations: { orderBy: [{ isPrimary: "desc" }, { city: "asc" }] },
    },
  });
};

// ── Platform Payment Info ─────────────────────────────────────────────────────

export const getPlatformPaymentInfo = async () => {
  // Always return the first (and only) record
  return prisma.platformPaymentInfo.findFirst();
};

export const upsertPlatformPaymentInfo = async (
  adminId: string,
  data: { upiId: string; upiName: string; qrImageUrl?: string }
) => {
  const existing = await prisma.platformPaymentInfo.findFirst();

  if (existing) {
    return prisma.platformPaymentInfo.update({
      where: { id: existing.id },
      data: { ...data, updatedBy: adminId },
    });
  }

  return prisma.platformPaymentInfo.create({
    data: { ...data, updatedBy: adminId },
  });
};

// ── Wallet / Settlement ───────────────────────────────────────────────────────

export const getAllWorkerWallets = async () => {
  return prisma.workerWallet.findMany({
    include: {
      workerProfile: {
        include: {
          user:   { select: { id: true, name: true, phone: true } },
          skills: { include: { subCategory: true }, take: 3 },
        },
      },
      settlements: { orderBy: { createdAt: "desc" }, take: 3 },
    },
    orderBy: { pendingBalance: "desc" },
  });
};

export const settleWorkerWallet = async (workerProfileId: string, adminId: string, note?: string) => {
  const wallet = await prisma.workerWallet.findUnique({ where: { workerProfileId } });
  if (!wallet)                    throw new Error("Wallet not found");
  if (wallet.pendingBalance <= 0) throw new Error("No pending balance to settle");

  const amount = wallet.pendingBalance;

  await prisma.workerWallet.update({
    where: { id: wallet.id },
    data:  { pendingBalance: 0, settledBalance: { increment: amount } },
  });

  await prisma.walletTransaction.create({
    data: { walletId: wallet.id, type: "DEBIT", amount, description: note || "Admin settlement" },
  });

  const settlement = await prisma.settlement.create({
    data: { walletId: wallet.id, settledBy: adminId, amount, note: note || null },
  });

  return {
    wallet: await prisma.workerWallet.findUnique({ where: { id: wallet.id } }),
    settlement,
  };
};

export const getWorkerWalletById = async (workerProfileId: string) => {
  const wallet = await prisma.workerWallet.findUnique({
    where: { workerProfileId },
    include: {
      workerProfile: { include: { user: { select: { id: true, name: true, phone: true } } } },
      transactions:  { orderBy: { createdAt: "desc" } },
      settlements:   { orderBy: { createdAt: "desc" } },
    },
  });
  if (!wallet) throw new Error("Wallet not found");
  return wallet;
};
