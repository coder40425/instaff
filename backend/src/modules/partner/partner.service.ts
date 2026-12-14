import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { customerWorkerSelect } from "../worker/worker.public";
import {
  effectivePartnerWorkerLimit,
  PartnerType,
} from "./partner.constants";
import type { PartnerProfileUpdate } from "./partner.validation";

const ACTIVE_REQUIREMENT_STATUSES = ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"] as const;
const ACTIVE_BOOKING_STATUSES = ["ACCEPTED", "IN_PROGRESS"] as const;

type WorkerStatusSource = {
  id: string;
  userId: string;
  isVerified: boolean;
  isAvailable: boolean;
  isSuspended: boolean;
};

export type PartnerWorkerOperationalStatus =
  | "AVAILABLE"
  | "BUSY"
  | "ON_DUTY"
  | "OFFLINE"
  | "SUSPENDED";

const resolveWorkerOperationalStatuses = async (
  workers: WorkerStatusSource[]
) => {
  const workerIds = workers.map((worker) => worker.id);
  const userIds = workers.map((worker) => worker.userId);
  if (!workers.length) return new Map<string, PartnerWorkerOperationalStatus | null>();

  const [activeAssignments, activeBookings] = await Promise.all([
    prisma.requirementCandidate.findMany({
      where: {
        workerProfileId: { in: workerIds },
        status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
        requirement: { status: { in: [...ACTIVE_REQUIREMENT_STATUSES] } },
      },
      select: { workerProfileId: true, status: true },
    }),
    prisma.booking.findMany({
      where: {
        workerId: { in: userIds },
        status: { in: [...ACTIVE_BOOKING_STATUSES] },
      },
      select: { workerId: true, status: true, startedAt: true },
    }),
  ]);

  const busyWorkerIds = new Set(activeAssignments.map((assignment) => assignment.workerProfileId));
  const onDutyWorkerIds = new Set(activeAssignments.filter((assignment) => assignment.status === "ACTIVE_DUTY").map((assignment) => assignment.workerProfileId));
  const workerIdByUserId = new Map(workers.map((worker) => [worker.userId, worker.id]));
  const onDutyBookingWorkerIds = new Set(
    activeBookings
      .filter((booking) => booking.status === "IN_PROGRESS" && booking.startedAt !== null)
      .map((booking) => workerIdByUserId.get(booking.workerId))
      .filter((workerId): workerId is string => workerId !== undefined)
  );
  for (const booking of activeBookings) {
    const workerId = workerIdByUserId.get(booking.workerId);
    if (workerId) busyWorkerIds.add(workerId);
  }

  return new Map(
    workers.map((worker) => {
      let status: PartnerWorkerOperationalStatus | null = null;
      if (onDutyWorkerIds.has(worker.id) || onDutyBookingWorkerIds.has(worker.id)) status = "ON_DUTY";
      else if (busyWorkerIds.has(worker.id)) status = "BUSY";
      else if (worker.isSuspended) status = "SUSPENDED";
      else if (worker.isVerified) status = worker.isAvailable ? "AVAILABLE" : "OFFLINE";
      return [worker.id, status];
    })
  );
};

export const getOwnPartnerProfile = async (userId: string) => {
  const profile = await prisma.partnerProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      partnerType: true,
      status: true,
      workerLimit: true,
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
      user: { select: { name: true, phone: true } },
      documents: {
        select: {
          id: true,
          documentType: true,
          fileName: true,
          mimeType: true,
          fileSize: true,
          verificationStatus: true,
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
          reviewedAt: true,
          rejectionReason: true,
        },
        orderBy: { submittedAt: "desc" },
      },
    },
  });

  if (!profile) throw new Error("Partner profile not found");

  const workerCount = await prisma.workerProfile.count({
    where: { partnerId: profile.id },
  });
  const workerLimit = effectivePartnerWorkerLimit(
    profile.partnerType as PartnerType,
    profile.workerLimit
  );

  return {
    id: profile.id,
    partnerType: profile.partnerType,
    status: profile.status,
    workerLimit,
    workerCount,
    createdAt: profile.createdAt,
    name: profile.user.name,
    phone: profile.user.phone,
    businessName: profile.businessName,
    contactPerson: profile.contactPerson,
    email: profile.email,
    alternatePhone: profile.alternatePhone,
    profilePhotoUrl: profile.profilePhotoUrl,
    businessRegistrationNumber: profile.businessRegistrationNumber,
    panNumber: profile.panNumber,
    gstin: profile.gstin,
    website: profile.website,
    description: profile.description,
    addressLine1: profile.addressLine1,
    addressLine2: profile.addressLine2,
    city: profile.city,
    district: profile.district,
    state: profile.state,
    postalCode: profile.postalCode,
    country: profile.country,
    documents: profile.documents,
    verificationSubmissions: profile.verificationSubmissions,
  };
};

export const updateOwnPartnerProfile = async (
  userId: string,
  input: PartnerProfileUpdate
) => {
  const profile = await prisma.partnerProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      businessRegistrationNumber: true,
      panNumber: true,
      gstin: true,
      user: { select: { name: true } },
    },
  });
  if (!profile) throw new Error("Partner profile not found");

  const proposedChanges: Record<string, string | null> = {};
  if (input.name !== profile.user.name) proposedChanges.name = input.name;
  if (
    input.businessRegistrationNumber !== undefined &&
    input.businessRegistrationNumber !== profile.businessRegistrationNumber
  ) {
    proposedChanges.businessRegistrationNumber = input.businessRegistrationNumber;
  }
  if (input.panNumber !== undefined && input.panNumber !== profile.panNumber) {
    proposedChanges.panNumber = input.panNumber;
  }
  if (input.gstin !== undefined && input.gstin !== profile.gstin) {
    proposedChanges.gstin = input.gstin;
  }

  const partnerData: Prisma.PartnerProfileUpdateInput = {};
  if (input.businessName !== undefined) partnerData.businessName = input.businessName;
  if (input.contactPerson !== undefined) partnerData.contactPerson = input.contactPerson;
  if (input.email !== undefined) partnerData.email = input.email;
  if (input.alternatePhone !== undefined) partnerData.alternatePhone = input.alternatePhone;
  if (input.profilePhotoUrl !== undefined) partnerData.profilePhotoUrl = input.profilePhotoUrl;
  if (input.website !== undefined) partnerData.website = input.website;
  if (input.description !== undefined) partnerData.description = input.description;
  if (input.addressLine1 !== undefined) partnerData.addressLine1 = input.addressLine1;
  if (input.addressLine2 !== undefined) partnerData.addressLine2 = input.addressLine2;
  if (input.city !== undefined) partnerData.city = input.city;
  if (input.district !== undefined) partnerData.district = input.district;
  if (input.state !== undefined) partnerData.state = input.state;
  if (input.postalCode !== undefined) partnerData.postalCode = input.postalCode;
  if (input.country !== undefined) partnerData.country = input.country;

  await prisma.$transaction(async (tx) => {
    if (Object.keys(proposedChanges).length > 0) {
      const pendingSubmission = await tx.partnerVerificationSubmission.findFirst({
        where: { partnerProfileId: profile.id, status: "PENDING" },
        select: { id: true },
      });
      if (pendingSubmission) {
        throw new Error("A verification submission is already pending review");
      }

      await tx.partnerVerificationSubmission.create({
        data: {
          partnerProfileId: profile.id,
          proposedChanges,
          status: "PENDING",
        },
      });
    }

    if (Object.keys(partnerData).length > 0) {
      await tx.partnerProfile.update({ where: { id: profile.id }, data: partnerData });
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  return getOwnPartnerProfile(userId);
};

export const listAssociatedWorkers = async (partnerProfileId: string) => {
  const workers = await prisma.workerProfile.findMany({
    where: { partnerId: partnerProfileId },
    select: { ...customerWorkerSelect, isSuspended: true },
    orderBy: { createdAt: "desc" },
  });
  const statuses = await resolveWorkerOperationalStatuses(workers);
  return workers.map(({ isSuspended: _isSuspended, ...worker }) => ({
    ...worker,
    operationalStatus: statuses.get(worker.id) ?? null,
  }));
};

export const getPartnerDashboardSummary = async (
  partnerProfileId: string,
  userId: string
) => {
  const workers = await prisma.workerProfile.findMany({
    where: { partnerId: partnerProfileId },
    select: {
      id: true,
      userId: true,
      isVerified: true,
      isAvailable: true,
      isSuspended: true,
    },
  });
  const now = new Date();
  const requirementOwner = {
    createdById: userId,
    source: "PARTNER_CLIENT" as const,
  };

  const [statuses, openRequirements, pendingOffers, confirmedAssignments, upcomingAssignments, openReplacementRequests, associatedWorkerReviews] = await Promise.all([
    resolveWorkerOperationalStatuses(workers),
    prisma.requirement.count({
      where: { ...requirementOwner, status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "IN_PROGRESS"] } },
    }),
    prisma.requirementCandidate.count({
      where: {
        status: { in: ["OFFERED", "CUSTOMER_ACCEPTED"] },
        requirement: {
          ...requirementOwner,
          status: { in: [...ACTIVE_REQUIREMENT_STATUSES] },
        },
        replacementRequestsReplacement: { none: { status: "CANCELLED" } },
      },
    }),
    prisma.requirementCandidate.count({
      where: {
        status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
        requirement: {
          ...requirementOwner,
          status: { in: [...ACTIVE_REQUIREMENT_STATUSES] },
        },
      },
    }),
    prisma.requirementCandidate.count({
      where: {
        status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
        requirement: {
          ...requirementOwner,
          status: { in: [...ACTIVE_REQUIREMENT_STATUSES] },
          joiningDate: { gte: now },
        },
      },
    }),
    prisma.replacementRequest.count({
      where: {
        status: { in: ["OPEN", "OFFERED"] },
        requirement: {
          ...requirementOwner,
          status: { in: [...ACTIVE_REQUIREMENT_STATUSES] },
        },
      },
    }),
    prisma.review.aggregate({
      where: { workerId: { in: workers.map((worker) => worker.userId) } },
      _avg: { rating: true },
      _count: { rating: true },
    }),
  ]);

  const statusCounts = {
    available: 0,
    busy: 0,
    onDuty: 0,
  };
  for (const status of statuses.values()) {
    if (status === "AVAILABLE") statusCounts.available += 1;
    else if (status === "BUSY") statusCounts.busy += 1;
    else if (status === "ON_DUTY") statusCounts.onDuty += 1;
  }

  return {
    workforce: {
      total: workers.length,
      ...statusCounts,
      verificationPending: workers.filter((worker) => !worker.isVerified).length,
    },
    assignments: {
      openRequirements,
      pendingOffers,
      confirmedAssignments,
      upcomingAssignments,
      openReplacementRequests,
    },
    businessOverview: {
      todayRevenue: null,
      monthlyRevenue: null,
      commission: null,
      walletBalance: null,
      pendingPayments: null,
      averageAssociatedWorkerRating: associatedWorkerReviews._avg.rating,
      associatedWorkerReviewCount: associatedWorkerReviews._count.rating,
    },
  };
};

const lockApprovedPartner = async (
  tx: Prisma.TransactionClient,
  partnerProfileId: string
) => {
  const locked = await tx.partnerProfile.updateMany({
    where: { id: partnerProfileId, status: "APPROVED" },
    data: { updatedAt: new Date() },
  });

  if (locked.count !== 1) {
    throw new Error("Partner account is not approved");
  }

  const partner = await tx.partnerProfile.findUnique({
    where: { id: partnerProfileId },
    select: { partnerType: true, workerLimit: true },
  });
  if (!partner) throw new Error("Partner profile not found");
  return partner;
};

export const removeAssociatedWorker = async (
  partnerProfileId: string,
  workerProfileId: string
) =>
  prisma.$transaction(async (tx) => {
    await lockApprovedPartner(tx, partnerProfileId);

    const removed = await tx.workerProfile.updateMany({
      where: { id: workerProfileId, partnerId: partnerProfileId },
      data: { partnerId: null },
    });

    if (removed.count !== 1) {
      throw new Error("Worker is not associated with this Partner");
    }

    return { workerProfileId, partnerId: null };
  });
