import { Prisma, RestaurantStatus } from "@prisma/client";
import { DateTime } from "luxon";

import { ApiError, assertPresent } from "../lib/errors";
import { alignToSlot, ensureIsoDay, ensureIsoDate, formatTimeLabel, isWithinServicePeriod, partySizeBucket, toUtcDate } from "../lib/time";
import { prisma } from "../prisma";

export const restaurantSchedulingInclude = {
  location: true,
  media: true,
  bookingPolicy: true,
  servicePeriods: true,
  availabilityRules: true,
  reviews: {
    include: {
      user: true
    }
  }
} satisfies Prisma.RestaurantInclude;

export type RestaurantWithScheduling = Prisma.RestaurantGetPayload<{
  include: typeof restaurantSchedulingInclude;
}>;

type ListRestaurantsInput = {
  query?: string;
  date?: string;
  partySize?: number;
  cuisine?: string;
};

function buildReviewSummary(reviews: RestaurantWithScheduling["reviews"]) {
  if (reviews.length === 0) {
    return {
      averageRating: null,
      reviewCount: 0
    };
  }

  const total = reviews.reduce((sum, review) => sum + review.rating, 0);

  return {
    averageRating: Number((total / reviews.length).toFixed(1)),
    reviewCount: reviews.length
  };
}

export async function listRestaurants(input: ListRestaurantsInput) {
  const restaurants = await prisma.restaurant.findMany({
    where: {
      status: RestaurantStatus.ACTIVE,
      ...(input.query
        ? {
            OR: [
              {
                name: {
                  contains: input.query,
                  mode: "insensitive"
                }
              },
              {
                description: {
                  contains: input.query,
                  mode: "insensitive"
                }
              }
            ]
          }
        : {}),
      ...(input.cuisine
        ? {
            cuisineTags: {
              has: input.cuisine
            }
          }
        : {})
    },
    include: restaurantSchedulingInclude,
    orderBy: {
      name: "asc"
    }
  });

  const restaurantsWithAvailability = await Promise.all(
    restaurants.map(async (restaurant) => {
      const nextAvailableTimes =
        input.date && input.partySize
          ? (await buildAvailabilitySlots(restaurant, input.date, input.partySize))
              .filter((slot) => slot.available)
              .slice(0, 3)
              .map((slot) => slot.label)
          : [];

      return {
        id: restaurant.id,
        slug: restaurant.slug,
        name: restaurant.name,
        priceBand: restaurant.priceBand,
        cuisineTags: restaurant.cuisineTags,
        accessibilityTags: restaurant.accessibilityTags,
        description: restaurant.description,
        coverImageUrl: restaurant.coverImageUrl,
        location: restaurant.location,
        reviewSummary: buildReviewSummary(restaurant.reviews),
        nextAvailableTimes
      };
    })
  );

  return {
    restaurants: restaurantsWithAvailability
  };
}

export async function getRestaurantDetail(restaurantId: string) {
  const restaurant = await prisma.restaurant.findFirst({
    where: {
      id: restaurantId,
      status: {
        in: [RestaurantStatus.ACTIVE, RestaurantStatus.PENDING]
      }
    },
    include: restaurantSchedulingInclude
  });

  const resolvedRestaurant = assertPresent(restaurant, "Restaurant not found");

  return {
    id: resolvedRestaurant.id,
    slug: resolvedRestaurant.slug,
    name: resolvedRestaurant.name,
    timezone: resolvedRestaurant.timezone,
    status: resolvedRestaurant.status,
    priceBand: resolvedRestaurant.priceBand,
    cuisineTags: resolvedRestaurant.cuisineTags,
    accessibilityTags: resolvedRestaurant.accessibilityTags,
    description: resolvedRestaurant.description,
    coverImageUrl: resolvedRestaurant.coverImageUrl,
    location: resolvedRestaurant.location,
    media: resolvedRestaurant.media,
    policy: resolvedRestaurant.bookingPolicy,
    reviewSummary: buildReviewSummary(resolvedRestaurant.reviews),
    reviews: resolvedRestaurant.reviews
      .slice()
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
      .map((review) => ({
        id: review.id,
        rating: review.rating,
        body: review.body,
        createdAt: review.createdAt,
        user: {
          id: review.user.id,
          displayName: review.user.displayName
        }
      }))
  };
}

export async function getRestaurantAvailability(restaurantId: string, date: string, partySize: number) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    include: restaurantSchedulingInclude
  });

  const resolvedRestaurant = assertPresent(restaurant, "Restaurant not found");
  const slots = await buildAvailabilitySlots(resolvedRestaurant, date, partySize);

  return {
    date,
    partySize,
    timezone: resolvedRestaurant.timezone,
    slots
  };
}

export async function resolveBookingWindow(restaurantId: string, startAt: string, partySize: number) {
  const restaurant = await prisma.restaurant.findFirst({
    where: {
      id: restaurantId,
      status: RestaurantStatus.ACTIVE
    },
    include: restaurantSchedulingInclude
  });

  const resolvedRestaurant = assertPresent(restaurant, "Restaurant not found");
  const startUtc = ensureIsoDate(startAt).toUTC();

  if (startUtc.second !== 0 || startUtc.millisecond !== 0) {
    throw new ApiError(400, "Reservation start time must not include seconds");
  }

  const startLocal = startUtc.setZone(resolvedRestaurant.timezone);
  const matchingRule = resolvedRestaurant.availabilityRules.find(
    (rule) =>
      rule.weekday === startLocal.weekday &&
      partySize >= rule.minPartySize &&
      partySize <= rule.maxPartySize
  );

  if (!matchingRule) {
    throw new ApiError(400, "The requested party size is not supported for that time");
  }

  const alignedStart = alignToSlot(startLocal, matchingRule.slotMinutes);

  if (!alignedStart.equals(startLocal)) {
    throw new ApiError(400, `Reservation time must align to ${matchingRule.slotMinutes}-minute slots`);
  }

  const isInServiceHours = resolvedRestaurant.servicePeriods.some(
    (period) =>
      period.weekday === startLocal.weekday &&
      isWithinServicePeriod(startLocal, period.opensAtLocal, period.closesAtLocal, matchingRule.slotMinutes)
  );

  if (!isInServiceHours) {
    throw new ApiError(400, "Restaurant is not serving at the requested time");
  }

  const minimumBookableTime = DateTime.now().setZone(resolvedRestaurant.timezone).plus({
    minutes: matchingRule.leadTimeMinutes
  });

  if (startLocal < minimumBookableTime) {
    throw new ApiError(400, "This reservation no longer meets the lead-time policy");
  }

  const policy = resolvedRestaurant.bookingPolicy;
  const cancellationDeadlineAt = policy
    ? startUtc.minus({ minutes: policy.cancellationWindowMinutes }).toJSDate()
    : null;

  return {
    restaurant: resolvedRestaurant,
    rule: matchingRule,
    policy,
    startUtc,
    endUtc: startUtc.plus({ minutes: matchingRule.defaultTurnMinutes }),
    slotStartAt: toUtcDate(startUtc),
    cancellationDeadlineAt,
    partySizeBucket: partySizeBucket(partySize)
  };
}

async function buildAvailabilitySlots(
  restaurant: RestaurantWithScheduling,
  date: string,
  partySize: number
) {
  const day = DateTime.fromISO(ensureIsoDay(date), { zone: restaurant.timezone });
  const matchingRule = restaurant.availabilityRules.find(
    (rule) => rule.weekday === day.weekday && partySize >= rule.minPartySize && partySize <= rule.maxPartySize
  );

  if (!matchingRule) {
    return [];
  }

  const periods = restaurant.servicePeriods
    .filter((period) => period.weekday === day.weekday)
    .sort((left, right) => left.opensAtLocal.localeCompare(right.opensAtLocal));

  const nowInRestaurantZone = DateTime.now().setZone(restaurant.timezone);
  const slotTimes: DateTime[] = [];

  for (const period of periods) {
    const open = DateTime.fromISO(`${day.toISODate()}T${period.opensAtLocal}`, { zone: restaurant.timezone });
    const close = DateTime.fromISO(`${day.toISODate()}T${period.closesAtLocal}`, { zone: restaurant.timezone });
    let cursor = open;

    while (cursor <= close.minus({ minutes: matchingRule.slotMinutes })) {
      if (cursor >= nowInRestaurantZone.plus({ minutes: matchingRule.leadTimeMinutes })) {
        slotTimes.push(cursor);
      }

      cursor = cursor.plus({ minutes: matchingRule.slotMinutes });
    }
  }

  if (slotTimes.length === 0) {
    return [];
  }

  const slotRange = {
    gte: slotTimes[0].toUTC().toJSDate(),
    lte: slotTimes[slotTimes.length - 1].toUTC().toJSDate()
  };

  const inventorySlots = await prisma.inventorySlot.findMany({
    where: {
      restaurantId: restaurant.id,
      slotStartAt: slotRange,
      partySizeBucket: partySizeBucket(partySize)
    }
  });

  const inventoryMap = new Map(
    inventorySlots.map((slot) => [DateTime.fromJSDate(slot.slotStartAt).toUTC().toISO(), slot])
  );

  return slotTimes.map((slotTime) => {
    const slotKey = slotTime.toUTC().toISO();
    const slotInventory = inventoryMap.get(slotKey);
    const coverLimit = slotInventory?.coverLimit ?? matchingRule.maxCoversPerSlot;
    const bookedCovers = slotInventory?.bookedCovers ?? 0;
    const remainingCovers = Math.max(coverLimit - bookedCovers, 0);

    return {
      startAt: slotTime.toUTC().toISO(),
      label: formatTimeLabel(slotTime),
      available: remainingCovers >= partySize,
      remainingCovers,
      depositRequired: restaurant.bookingPolicy?.requiresDeposit ?? false
    };
  });
}
