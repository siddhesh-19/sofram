import { RestaurantStaffRole, RestaurantStatus, Role } from "@prisma/client";
import { DateTime } from "luxon";

import { hashPassword } from "../src/lib/auth";
import { prisma } from "../src/prisma";

async function main() {
  await prisma.$transaction([
    prisma.adminAuditLog.deleteMany(),
    prisma.webhookEvent.deleteMany(),
    prisma.idempotencyKey.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.paymentIntent.deleteMany(),
    prisma.review.deleteMany(),
    prisma.favorite.deleteMany(),
    prisma.waitlistEntry.deleteMany(),
    prisma.reservationEvent.deleteMany(),
    prisma.reservationTable.deleteMany(),
    prisma.reservation.deleteMany(),
    prisma.inventorySlot.deleteMany(),
    prisma.bookingPolicy.deleteMany(),
    prisma.availabilityRule.deleteMany(),
    prisma.servicePeriod.deleteMany(),
    prisma.tableEntity.deleteMany(),
    prisma.restaurantMedia.deleteMany(),
    prisma.restaurantLocation.deleteMany(),
    prisma.restaurantUser.deleteMany(),
    prisma.restaurant.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.userRole.deleteMany(),
    prisma.user.deleteMany()
  ]);

  const dinerPassword = await hashPassword("DinerPass123!");
  const staffPassword = await hashPassword("StaffPass123!");
  const adminPassword = await hashPassword("AdminPass123!");

  const diner = await prisma.user.create({
    data: {
      email: "diner@sofram.app",
      passwordHash: dinerPassword,
      displayName: "Aylin Diner",
      phoneE164: "+447700900100",
      locale: "en-GB",
      userRoles: {
        create: {
          role: Role.DINER
        }
      }
    }
  });

  const staff = await prisma.user.create({
    data: {
      email: "host@sofram.app",
      passwordHash: staffPassword,
      displayName: "Marco Host",
      phoneE164: "+447700900200",
      locale: "en-GB",
      userRoles: {
        createMany: {
          data: [{ role: Role.DINER }, { role: Role.RESTAURANT_STAFF }]
        }
      }
    }
  });

  const admin = await prisma.user.create({
    data: {
      email: "admin@sofram.app",
      passwordHash: adminPassword,
      displayName: "Selin Admin",
      phoneE164: "+447700900300",
      locale: "en-GB",
      userRoles: {
        createMany: {
          data: [{ role: Role.DINER }, { role: Role.ADMIN }]
        }
      }
    }
  });

  const tomorrowDinner = DateTime.now().setZone("Europe/London").plus({ days: 1 }).set({
    hour: 19,
    minute: 0,
    second: 0,
    millisecond: 0
  });

  const activeRestaurants = [
    {
      slug: "ember-yard",
      name: "Ember Yard",
      priceBand: "$$$",
      cuisineTags: ["Mediterranean", "Small Plates"],
      accessibilityTags: ["Step-free entry", "Outdoor seating"],
      description: "Wood-fired sharing plates, late cocktails, and a lively Soho dining room.",
      coverImageUrl: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80",
      phoneE164: "+442071231234",
      location: {
        addressLine1: "21 Broadwick Street",
        city: "London",
        region: "Greater London",
        postalCode: "W1F 0DF",
        countryCode: "GB",
        neighborhood: "Soho",
        latitude: 51.5138,
        longitude: -0.1351
      },
      requiresDeposit: true,
      depositAmountMinor: 1500,
      noShowFeeMinor: 2500
    },
    {
      slug: "harbour-room",
      name: "Harbour Room",
      priceBand: "$$",
      cuisineTags: ["Seafood", "Modern British"],
      accessibilityTags: ["Accessible restrooms"],
      description: "Bright seafood plates and a coastal wine list a short walk from the river.",
      coverImageUrl: "https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=1200&q=80",
      phoneE164: "+442071231999",
      location: {
        addressLine1: "12 St Katharine Docks",
        city: "London",
        region: "Greater London",
        postalCode: "E1W 1AT",
        countryCode: "GB",
        neighborhood: "Tower Bridge",
        latitude: 51.5078,
        longitude: -0.0706
      },
      requiresDeposit: false,
      depositAmountMinor: 0,
      noShowFeeMinor: 1500
    }
  ];

  const createdRestaurants = [];

  for (const restaurantData of activeRestaurants) {
    const restaurant = await prisma.restaurant.create({
      data: {
        slug: restaurantData.slug,
        name: restaurantData.name,
        timezone: "Europe/London",
        status: RestaurantStatus.ACTIVE,
        phoneE164: restaurantData.phoneE164,
        priceBand: restaurantData.priceBand,
        cuisineTags: restaurantData.cuisineTags,
        accessibilityTags: restaurantData.accessibilityTags,
        description: restaurantData.description,
        coverImageUrl: restaurantData.coverImageUrl,
        location: {
          create: restaurantData.location
        },
        bookingPolicy: {
          create: {
            cancellationWindowMinutes: 180,
            requiresDeposit: restaurantData.requiresDeposit,
            depositAmountMinor: restaurantData.depositAmountMinor,
            currency: "GBP",
            noShowFeeMinor: restaurantData.noShowFeeMinor
          }
        },
        media: {
          create: [
            {
              kind: "photo",
              url: restaurantData.coverImageUrl!,
              caption: "Dining room"
            }
          ]
        },
        tables: {
          create: [
            { name: "A1", section: "Window", minSeats: 2, maxSeats: 2 },
            { name: "A2", section: "Window", minSeats: 2, maxSeats: 4 },
            { name: "B1", section: "Main", minSeats: 2, maxSeats: 4 },
            { name: "B2", section: "Main", minSeats: 4, maxSeats: 6 }
          ]
        },
        servicePeriods: {
          create: Array.from({ length: 7 }, (_, index) => ({
            weekday: index + 1,
            name: "Dinner",
            opensAtLocal: "17:30",
            closesAtLocal: "22:00"
          }))
        },
        availabilityRules: {
          create: Array.from({ length: 7 }, (_, index) => ({
            weekday: index + 1,
            slotMinutes: 30,
            minPartySize: 1,
            maxPartySize: 8,
            maxCoversPerSlot: 12,
            defaultTurnMinutes: 90,
            leadTimeMinutes: 30,
            cutoffMinutes: 15
          }))
        }
      }
    });

    createdRestaurants.push(restaurant);
  }

  const pendingRestaurant = await prisma.restaurant.create({
    data: {
      slug: "studio-bey",
      name: "Studio Bey",
      timezone: "Europe/Istanbul",
      status: RestaurantStatus.PENDING,
      phoneE164: "+902121112233",
      priceBand: "$$$",
      cuisineTags: ["Anatolian", "Tasting Menu"],
      accessibilityTags: ["Step-free entry"],
      description: "A chef-led Anatolian tasting room awaiting launch approval.",
      coverImageUrl: "https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=1200&q=80",
      location: {
        create: {
          addressLine1: "8 Tomtom Kaptan Sokak",
          city: "Istanbul",
          region: "Beyoglu",
          postalCode: "34433",
          countryCode: "TR",
          neighborhood: "Tomtom",
          latitude: 41.0324,
          longitude: 28.9752
        }
      }
    }
  });

  await prisma.restaurantUser.create({
    data: {
      restaurantId: createdRestaurants[0].id,
      userId: staff.id,
      role: RestaurantStaffRole.MANAGER
    }
  });

  await prisma.favorite.create({
    data: {
      userId: diner.id,
      restaurantId: createdRestaurants[0].id
    }
  });

  await prisma.review.createMany({
    data: [
      {
        userId: diner.id,
        restaurantId: createdRestaurants[0].id,
        rating: 5,
        body: "Sharp service, polished pacing, and a genuinely memorable dessert."
      },
      {
        userId: staff.id,
        restaurantId: createdRestaurants[1].id,
        rating: 4,
        body: "Great seafood and a relaxed room for early evening reservations."
      }
    ]
  });

  const seededReservation = await prisma.reservation.create({
    data: {
      userId: diner.id,
      restaurantId: createdRestaurants[0].id,
      startAtUtc: tomorrowDinner.toUTC().toJSDate(),
      endAtUtc: tomorrowDinner.plus({ minutes: 90 }).toUTC().toJSDate(),
      partySize: 2,
      status: "CONFIRMED",
      sourceChannel: "IOS",
      contactPhoneE164: diner.phoneE164,
      specialRequests: "Corner table if available",
      cancellationDeadlineAt: tomorrowDinner.minus({ hours: 3 }).toUTC().toJSDate(),
      depositAmountMinor: 1500,
      currency: "GBP"
    }
  });

  await prisma.inventorySlot.create({
    data: {
      restaurantId: createdRestaurants[0].id,
      slotStartAt: tomorrowDinner.toUTC().toJSDate(),
      partySizeBucket: 2,
      coverLimit: 12,
      bookedCovers: 2
    }
  });

  await prisma.reservationEvent.create({
    data: {
      reservationId: seededReservation.id,
      actorUserId: diner.id,
      type: "reservation.confirmed",
      payload: {
        seeded: true
      }
    }
  });

  await prisma.paymentIntent.create({
    data: {
      reservationId: seededReservation.id,
      provider: "stripe",
      status: "REQUIRES_ACTION",
      amountMinor: 1500,
      currency: "GBP",
      purpose: "DEPOSIT",
      idempotencyKey: `${seededReservation.id}-seed-deposit`
    }
  });

  await prisma.waitlistEntry.create({
    data: {
      userId: diner.id,
      restaurantId: createdRestaurants[0].id,
      name: diner.displayName,
      phoneE164: diner.phoneE164,
      partySize: 4,
      quotedMin: 20,
      quotedMax: 35
    }
  });

  await prisma.adminAuditLog.create({
    data: {
      actorUserId: admin.id,
      action: "seed.completed",
      targetType: "system",
      targetId: pendingRestaurant.id,
      payload: {
        activeRestaurants: createdRestaurants.length
      }
    }
  });

  // eslint-disable-next-line no-console
  console.log(
    JSON.stringify({
      seeded: true,
      accounts: {
        diner: "diner@sofram.app / DinerPass123!",
        staff: "host@sofram.app / StaffPass123!",
        admin: "admin@sofram.app / AdminPass123!"
      }
    })
  );
}

main()
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
