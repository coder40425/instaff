import prisma from "../../config/prisma";
import { Prisma } from "@prisma/client";
import { releaseWorkerAvailabilityIfIdle } from "../matching/assignment.service";
import { recordMiniAdminAction } from "../audit/activity-log.service";

export type BookingCancellationRole = "CUSTOMER" | "WORKER" | "ADMIN" | "MINI_ADMIN";

type BookingCancellationActor = {
  role: BookingCancellationRole;
  userId?: string;
};

type BookingCancellationMetadata = {
  cancelledAt: Date | null;
  cancellationReason: string | null;
  cancelledBy: string | null;
};

export const includeBookingCancellationMetadata = <T extends BookingCancellationMetadata>(
  booking: T
) => ({
  ...booking,
  cancelledAt: booking.cancelledAt ?? null,
  cancellationReason: booking.cancellationReason ?? null,
  cancelledBy: booking.cancelledBy ?? null,
});

export class BookingCancellationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = "BookingCancellationError";
  }
}

const normalizeCancellationReason = (reason: unknown) => {
  if (typeof reason !== "string" || !reason.trim()) {
    throw new BookingCancellationError(
      "A cancellation reason is required",
      400
    );
  }

  return reason.trim();
};

const assertCancellationAllowed = (
  booking: { customerId: string; workerId: string; status: string },
  actor: BookingCancellationActor
) => {
  if (actor.role === "CUSTOMER" && booking.customerId !== actor.userId) {
    throw new BookingCancellationError(
      "You are not authorized to cancel this booking",
      403
    );
  }

  if (actor.role === "WORKER" && booking.workerId !== actor.userId) {
    throw new BookingCancellationError(
      "You are not authorized to cancel this booking",
      403
    );
  }

  if (booking.status === "CANCELLED") {
    throw new BookingCancellationError("Booking is already cancelled", 409);
  }

  if (booking.status === "COMPLETED") {
    throw new BookingCancellationError(
      "Completed bookings cannot be cancelled",
      409
    );
  }

  if (actor.role === "WORKER" && booking.status !== "ACCEPTED") {
    throw new BookingCancellationError(
      booking.status === "PENDING"
        ? "Pending bookings must be rejected, not cancelled"
        : "Workers can cancel only accepted bookings",
      409
    );
  }
};

export const cancelBookingWithRole = async (
  bookingId: string,
  actor: BookingCancellationActor,
  reason: unknown,
  options?: { scope?: Prisma.BookingWhereInput; auditActorId?: string }
) => {
  const cancellationReason = normalizeCancellationReason(reason);
  if (actor.role === "MINI_ADMIN" && (!options?.scope || !options.auditActorId)) {
    throw new BookingCancellationError("A territory scope and audit actor are required", 403);
  }

  return prisma.$transaction(async (tx) => {
    const booking = options?.scope
      ? await tx.booking.findFirst({ where: { AND: [{ id: bookingId }, options.scope] } })
      : await tx.booking.findUnique({ where: { id: bookingId } });
    if (!booking) {
      throw new BookingCancellationError(actor.role === "MINI_ADMIN" ? "Booking not found in assigned territory" : "Booking not found", 404);
    }

    assertCancellationAllowed(booking, actor);

    const updateWhere: Prisma.BookingWhereInput = {
        id: bookingId,
        ...(actor.role === "CUSTOMER" ? { customerId: actor.userId } : {}),
        ...(actor.role === "WORKER" ? { workerId: actor.userId } : {}),
        status:
          actor.role === "WORKER"
            ? "ACCEPTED"
            : { notIn: ["COMPLETED", "CANCELLED"] },
    };
    const cancelled = await tx.booking.updateMany({
      where: options?.scope ? { AND: [updateWhere, options.scope] } : updateWhere,
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason,
        cancelledBy: actor.role,
      },
    });

    if (cancelled.count !== 1) {
      const currentBooking = options?.scope
        ? await tx.booking.findFirst({ where: { AND: [{ id: bookingId }, options.scope] } })
        : await tx.booking.findUnique({ where: { id: bookingId } });
      if (!currentBooking) {
        throw new BookingCancellationError(actor.role === "MINI_ADMIN" ? "Booking not found in assigned territory" : "Booking not found", 404);
      }

      assertCancellationAllowed(currentBooking, actor);
      throw new BookingCancellationError(
        "Booking status changed before cancellation completed. Refresh and try again.",
        409
      );
    }

    await tx.bookingVisit.updateMany({
      where: { bookingId, status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancellationReason },
    });

    await releaseWorkerAvailabilityIfIdle(tx, booking.workerId);
    if (actor.role === "MINI_ADMIN" && options?.auditActorId) {
      await recordMiniAdminAction(
        tx,
        options.auditActorId,
        "BOOKING_CANCELLED",
        "BOOKING",
        bookingId,
        cancellationReason,
        { before: { status: booking.status, workerId: booking.workerId }, after: { status: "CANCELLED", workerId: booking.workerId } }
      );
    }
    return tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
  });
};
