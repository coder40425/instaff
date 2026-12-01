import prisma from "../../config/prisma";
import { Prisma } from "@prisma/client";
import { recordMiniAdminAction } from "../audit/activity-log.service";

export const createComplaint = async (
  userId: string,
  data: any
) => {
  const booking = await prisma.booking.findUnique({
    where: { id: data.bookingId },
  });

  if (!booking) {
    throw new Error("Booking not found");
  }

  return prisma.complaint.create({
    data: {
      bookingId: data.bookingId,
      raisedByUserId: userId,
      againstUserId: data.againstUserId,
      reason: data.reason,
      description: data.description,
    },
  });
};

export const getMyComplaints = async (userId: string) => {
  return prisma.complaint.findMany({
    where: { raisedByUserId: userId },
    include: {
      booking: {
        select: {
          customerName: true,
          customerPhone: true,
          workerName: true,
          workerPhone: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
};

export const getAllComplaints = async (scope?: Prisma.ComplaintWhereInput) => {
  if (scope) {
    return prisma.complaint.findMany({
      where: scope,
      select: {
        id: true,
        bookingId: true,
        raisedByUserId: true,
        againstUserId: true,
        reason: true,
        description: true,
        status: true,
        adminNotes: true,
        createdAt: true,
        booking: { select: { customerName: true, workerName: true, city: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }
  return prisma.complaint.findMany({
    include: {
      booking: {
        select: {
          customerName: true,
          customerPhone: true,
          workerName: true,
          workerPhone: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
};

export const resolveComplaint = async (
  complaintId: string,
  adminNotes?: string,
  scope?: Prisma.ComplaintWhereInput,
  auditActorId?: string
) => {
  if (scope) {
    if (!auditActorId) throw new Error("A Mini Admin audit actor is required for scoped updates.");
    return prisma.$transaction(async (tx) => {
      const where = { AND: [{ id: complaintId, status: "OPEN" as const }, scope] };
      const before = await tx.complaint.findFirst({ where, select: { status: true } });
      if (!before) throw new Error("Complaint not found in permitted scope or is no longer open");
      const updated = await tx.complaint.updateMany({ where, data: { status: "RESOLVED", adminNotes } });
      if (updated.count !== 1) throw new Error("Complaint not found in permitted scope or is no longer open");
      await recordMiniAdminAction(tx, auditActorId, "COMPLAINT_RESOLVED", "COMPLAINT", complaintId, adminNotes?.trim() || null, {
        before: { status: before.status }, after: { status: "RESOLVED" },
      });
      return tx.complaint.findUniqueOrThrow({ where: { id: complaintId } });
    });
  }
  return prisma.complaint.update({
    where: { id: complaintId },
    data: {
      status: "RESOLVED",
      adminNotes,
    },
  });
};

export const rejectComplaint = async (
  complaintId: string,
  adminNotes?: string,
  scope?: Prisma.ComplaintWhereInput,
  auditActorId?: string
) => {
  if (scope) {
    if (!auditActorId) throw new Error("A Mini Admin audit actor is required for scoped updates.");
    return prisma.$transaction(async (tx) => {
      const where = { AND: [{ id: complaintId, status: "OPEN" as const }, scope] };
      const before = await tx.complaint.findFirst({ where, select: { status: true } });
      if (!before) throw new Error("Complaint not found in permitted scope or is no longer open");
      const updated = await tx.complaint.updateMany({ where, data: { status: "REJECTED", adminNotes } });
      if (updated.count !== 1) throw new Error("Complaint not found in permitted scope or is no longer open");
      await recordMiniAdminAction(tx, auditActorId, "COMPLAINT_REJECTED", "COMPLAINT", complaintId, adminNotes?.trim() || null, {
        before: { status: before.status }, after: { status: "REJECTED" },
      });
      return tx.complaint.findUniqueOrThrow({ where: { id: complaintId } });
    });
  }
  return prisma.complaint.update({
    where: { id: complaintId },
    data: {
      status: "REJECTED",
      adminNotes,
    },
  });
};
