import type { AuthUser } from "../lib/auth";
import { ApiError } from "../lib/errors";
import { prisma } from "../prisma";

type CreateWaitlistInput = {
  restaurantId: string;
  partySize: number;
  name?: string;
  phoneE164?: string;
  quotedMin?: number;
  quotedMax?: number;
};

export async function createWaitlistEntry(auth: AuthUser, input: CreateWaitlistInput) {
  if (input.partySize < 1 || input.partySize > 10) {
    throw new ApiError(400, "Party size must be between 1 and 10");
  }

  const entry = await prisma.waitlistEntry.create({
    data: {
      userId: auth.id,
      restaurantId: input.restaurantId,
      name: input.name ?? auth.displayName,
      phoneE164: input.phoneE164,
      partySize: input.partySize,
      quotedMin: input.quotedMin ?? 15,
      quotedMax: input.quotedMax ?? 35
    }
  });

  return {
    waitlistEntry: entry
  };
}

export async function removeWaitlistEntry(auth: AuthUser, waitlistId: string) {
  const result = await prisma.waitlistEntry.updateMany({
    where: {
      id: waitlistId,
      userId: auth.id
    },
    data: {
      status: "CANCELED"
    }
  });

  if (result.count === 0) {
    throw new ApiError(404, "Waitlist entry not found");
  }

  return {
    success: true
  };
}

export async function listPortalWaitlist(auth: AuthUser, restaurantId?: string) {
  const membership =
    restaurantId !== undefined
      ? auth.restaurantMemberships.find((entry) => entry.restaurantId === restaurantId)
      : auth.restaurantMemberships[0];

  if (!membership) {
    throw new ApiError(403, "No restaurant membership is associated with this account");
  }

  const entries = await prisma.waitlistEntry.findMany({
    where: {
      restaurantId: membership.restaurantId,
      status: {
        not: "CANCELED"
      }
    },
    orderBy: {
      createdAt: "asc"
    }
  });

  return {
    waitlist: entries
  };
}
