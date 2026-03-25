import { NotificationChannel, NotificationStatus, PaymentIntentStatus, PaymentPurpose, Prisma, ReservationStatus, Role, SourceChannel } from "@prisma/client";
import { DateTime } from "luxon";

import type { AuthUser } from "../lib/auth";
import { ApiError, assertPresent } from "../lib/errors";
import { partySizeBucket } from "../lib/time";
import { prisma } from "../prisma";
import { resolveBookingWindow } from "./restaurant.service";

const reservationInclude = {
  restaurant: {
    include: {
      location: true
    }
  },
  paymentIntents: true
} satisfies Prisma.ReservationInclude;

type CreateReservationInput = {
  restaurantId: string;
  partySize: number;
  startAt: string;
  specialRequests?: string;
  contactPhoneE164?: string;
  policyAck?: {
    cancellationDeadlineAt?: string;
    depositAmountMinor?: number;
    currency?: string;
  };
  payment?: {
    provider: string;
    paymentMethodId?: string;
    purpose?: string;
  };
};

function serializeReservation(
  reservation: Prisma.ReservationGetPayload<{
    include: typeof reservationInclude;
  }>
) {
  return {
    id: reservation.id,
    restaurantId: reservation.restaurantId,
    restaurantName: reservation.restaurant.name,
    restaurantAddress: reservation.restaurant.location?.addressLine1 ?? null,
    userId: reservation.userId,
    partySize: reservation.partySize,
    startAt: reservation.startAtUtc.toISOString(),
    endAt: reservation.endAtUtc.toISOString(),
    status: reservation.status,
    assignedTableIds: reservation.assignedTableIds ?? [],
    cancellationDeadlineAt: reservation.cancellationDeadlineAt?.toISOString() ?? null,
    depositAmountMinor: reservation.depositAmountMinor,
    currency: reservation.currency,
    createdAt: reservation.createdAt.toISOString()
  };
}

function resolveRestaurantScope(auth: AuthUser, restaurantId?: string) {
  const membership =
    restaurantId !== undefined
      ? auth.restaurantMemberships.find((entry) => entry.restaurantId === restaurantId)
      : auth.restaurantMemberships[0];

  if (!membership) {
    throw new ApiError(403, "No restaurant membership is associated with this account");
  }

  return membership.restaurantId;
}

function isRetryableTransactionError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2034" || error.code === "P2028" || error.code === "P2010";
  }

  return false;
}

async function withTransactionRetry<T>(operation: () => Promise<T>) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isRetryableTransactionError(error) || attempt === maxAttempts) {
        throw error;
      }
    }
  }

  throw new ApiError(500, "Could not complete reservation transaction");
}

export async function createReservation(userId: string, input: CreateReservationInput, idempotencyKey?: string) {
  if (input.partySize < 1 || input.partySize > 10) {
    throw new ApiError(400, "Party size must be between 1 and 10");
  }

  if (idempotencyKey) {
    const existing = await prisma.idempotencyKey.findUnique({
      where: { key: idempotencyKey }
    });

    if (existing) {
      if (existing.userId !== userId || existing.endpoint !== "POST /v1/reservations") {
        throw new ApiError(409, "That idempotency key has already been used");
      }

      return existing.responseBody;
    }
  }

  const bookingWindow = await resolveBookingWindow(input.restaurantId, input.startAt, input.partySize);

  if (
    input.policyAck?.depositAmountMinor !== undefined &&
    input.policyAck.depositAmountMinor !== (bookingWindow.policy?.depositAmountMinor ?? 0)
  ) {
    throw new ApiError(400, "Deposit acknowledgement does not match the active policy");
  }

  return withTransactionRetry(async () =>
    prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`
          INSERT INTO inventory_slots (id, restaurant_id, slot_start_at, party_size_bucket, cover_limit, booked_covers, created_at)
          VALUES (gen_random_uuid(), ${bookingWindow.restaurant.id}::uuid, ${bookingWindow.slotStartAt}, ${bookingWindow.partySizeBucket}, ${bookingWindow.rule.maxCoversPerSlot}, 0, NOW())
          ON CONFLICT (restaurant_id, slot_start_at, party_size_bucket) DO NOTHING
        `;

        const lockedSlots = await tx.$queryRaw<
          Array<{ id: string; cover_limit: number; booked_covers: number }>
        >`
          SELECT id, cover_limit, booked_covers
          FROM inventory_slots
          WHERE restaurant_id = ${bookingWindow.restaurant.id}::uuid
            AND slot_start_at = ${bookingWindow.slotStartAt}
            AND party_size_bucket = ${bookingWindow.partySizeBucket}
          FOR UPDATE
        `;

        const slot = assertPresent(lockedSlots[0], "Inventory slot could not be acquired", 409);

        if (slot.booked_covers + input.partySize > slot.cover_limit) {
          throw new ApiError(409, "That time is no longer available");
        }

        await tx.$executeRaw`
          UPDATE inventory_slots
          SET booked_covers = booked_covers + ${input.partySize}
          WHERE id = ${slot.id}::uuid
        `;

        const reservation = await tx.reservation.create({
          data: {
            userId,
            restaurantId: bookingWindow.restaurant.id,
            startAtUtc: bookingWindow.startUtc.toJSDate(),
            endAtUtc: bookingWindow.endUtc.toJSDate(),
            partySize: input.partySize,
            status: ReservationStatus.CONFIRMED,
            sourceChannel: SourceChannel.IOS,
            specialRequests: input.specialRequests,
            contactPhoneE164: input.contactPhoneE164,
            cancellationDeadlineAt: bookingWindow.cancellationDeadlineAt,
            depositAmountMinor: bookingWindow.policy?.requiresDeposit
              ? bookingWindow.policy.depositAmountMinor
              : null,
            currency: bookingWindow.policy?.requiresDeposit ? bookingWindow.policy.currency : null
          },
          include: reservationInclude
        });

        await tx.reservationEvent.create({
          data: {
            reservationId: reservation.id,
            actorUserId: userId,
            type: "reservation.confirmed",
            payload: {
              source: "ios",
              requestedStartAt: input.startAt
            }
          }
        });

        let paymentIntent:
          | {
              provider: string;
              externalId: string | null;
              status: PaymentIntentStatus;
            }
          | null = null;

        if (bookingWindow.policy?.requiresDeposit) {
          const createdPaymentIntent = await tx.paymentIntent.create({
            data: {
              reservationId: reservation.id,
              provider: input.payment?.provider ?? "stripe",
              externalId: null,
              status: PaymentIntentStatus.REQUIRES_ACTION,
              amountMinor: bookingWindow.policy.depositAmountMinor,
              currency: bookingWindow.policy.currency,
              purpose: PaymentPurpose.DEPOSIT,
              idempotencyKey: `${idempotencyKey ?? reservation.id}-deposit`
            }
          });

          paymentIntent = {
            provider: createdPaymentIntent.provider,
            externalId: createdPaymentIntent.externalId,
            status: createdPaymentIntent.status
          };
        }

        await tx.notification.create({
          data: {
            userId,
            restaurantId: bookingWindow.restaurant.id,
            reservationId: reservation.id,
            kind: "reservation.confirmed",
            channel: NotificationChannel.IN_APP,
            status: NotificationStatus.SENT,
            body: `Reservation confirmed for ${bookingWindow.restaurant.name} at ${bookingWindow.startUtc.toFormat("HH:mm 'UTC'")}.`
          }
        });

        const response = {
          reservation: serializeReservation(reservation),
          paymentIntent
        };

        if (idempotencyKey) {
          await tx.idempotencyKey.create({
            data: {
              key: idempotencyKey,
              userId,
              endpoint: "POST /v1/reservations",
              responseCode: 201,
              responseBody: JSON.parse(JSON.stringify(response)) as Prisma.InputJsonValue
            }
          });
        }

        return response;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted
      }
    )
  );
}

export async function listUserReservations(userId: string) {
  const reservations = await prisma.reservation.findMany({
    where: { userId },
    include: reservationInclude,
    orderBy: {
      startAtUtc: "asc"
    }
  });

  return {
    reservations: reservations.map(serializeReservation)
  };
}

export async function getReservationForUser(userId: string, reservationId: string) {
  const reservation = await prisma.reservation.findFirst({
    where: {
      id: reservationId,
      userId
    },
    include: reservationInclude
  });

  return {
    reservation: serializeReservation(assertPresent(reservation, "Reservation not found"))
  };
}

export async function cancelReservation(userId: string, reservationId: string) {
  return withTransactionRetry(async () =>
    prisma.$transaction(
      async (tx) => {
        const reservation = await tx.reservation.findFirst({
          where: {
            id: reservationId,
            userId
          },
          include: reservationInclude
        });

        const resolvedReservation = assertPresent(reservation, "Reservation not found");

        if (resolvedReservation.status === ReservationStatus.CANCELED) {
          return {
            reservation: serializeReservation(resolvedReservation)
          };
        }

        const slotBucket = partySizeBucket(resolvedReservation.partySize);

        const lockedSlots = await tx.$queryRaw<
          Array<{ id: string; booked_covers: number }>
        >`
          SELECT id, booked_covers
          FROM inventory_slots
          WHERE restaurant_id = ${resolvedReservation.restaurantId}::uuid
            AND slot_start_at = ${resolvedReservation.startAtUtc}
            AND party_size_bucket = ${slotBucket}
          FOR UPDATE
        `;

        const slot = assertPresent(lockedSlots[0], "Reservation slot could not be reconciled", 409);

        await tx.$executeRaw`
          UPDATE inventory_slots
          SET booked_covers = GREATEST(booked_covers - ${resolvedReservation.partySize}, 0)
          WHERE id = ${slot.id}::uuid
        `;

        const canceledReservation = await tx.reservation.update({
          where: { id: resolvedReservation.id },
          data: {
            status: ReservationStatus.CANCELED,
            canceledAt: new Date()
          },
          include: reservationInclude
        });

        await tx.reservationEvent.create({
          data: {
            reservationId: canceledReservation.id,
            actorUserId: userId,
            type: "reservation.canceled"
          }
        });

        return {
          reservation: serializeReservation(canceledReservation)
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted
      }
    )
  );
}

export async function getTodayShift(auth: AuthUser, restaurantId?: string) {
  const scopedRestaurantId = resolveRestaurantScope(auth, restaurantId);
  const start = DateTime.utc().startOf("day");
  const end = start.plus({ days: 1 });
  const reservations = await prisma.reservation.findMany({
    where: {
      restaurantId: scopedRestaurantId,
      startAtUtc: {
        gte: start.toJSDate(),
        lt: end.toJSDate()
      }
    },
    include: reservationInclude,
    orderBy: {
      startAtUtc: "asc"
    }
  });

  const waitlist = await prisma.waitlistEntry.findMany({
    where: {
      restaurantId: scopedRestaurantId,
      status: {
        not: "CANCELED"
      }
    },
    orderBy: {
      createdAt: "asc"
    }
  });

  return {
    date: start.toISODate(),
    reservations: reservations.map(serializeReservation),
    stats: {
      covers: reservations.reduce((sum, reservation) => sum + reservation.partySize, 0),
      confirmed: reservations.filter((reservation) => reservation.status === ReservationStatus.CONFIRMED).length,
      seated: reservations.filter((reservation) => reservation.status === ReservationStatus.SEATED).length,
      canceled: reservations.filter((reservation) => reservation.status === ReservationStatus.CANCELED).length,
      waitlistCount: waitlist.length
    }
  };
}

export async function listPortalReservations(auth: AuthUser, from?: string, to?: string, restaurantId?: string) {
  const scopedRestaurantId = resolveRestaurantScope(auth, restaurantId);
  const fromDate = from ? DateTime.fromISO(from).toJSDate() : DateTime.utc().minus({ days: 1 }).toJSDate();
  const toDate = to ? DateTime.fromISO(to).toJSDate() : DateTime.utc().plus({ days: 7 }).toJSDate();

  const reservations = await prisma.reservation.findMany({
    where: {
      restaurantId: scopedRestaurantId,
      startAtUtc: {
        gte: fromDate,
        lte: toDate
      }
    },
    include: reservationInclude,
    orderBy: {
      startAtUtc: "asc"
    }
  });

  return {
    reservations: reservations.map(serializeReservation)
  };
}

export async function listAdminReservations() {
  const reservations = await prisma.reservation.findMany({
    include: reservationInclude,
    orderBy: {
      createdAt: "desc"
    },
    take: 100
  });

  return {
    reservations: reservations.map(serializeReservation)
  };
}
