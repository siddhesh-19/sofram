import { DateTime } from "luxon";
import request from "supertest";

import { createApp } from "../src/app";
import { prisma } from "../src/prisma";

const app = createApp();

async function login(email: string, password: string) {
  const response = await request(app).post("/v1/auth/login").send({
    email,
    password
  });

  return response.body.accessToken as string;
}

describe("reservation flows", () => {
  test("lists restaurants and creates a reservation", async () => {
    const token = await login("diner@sofram.app", "DinerPass123!");
    const restaurantsResponse = await request(app).get("/v1/restaurants");
    const restaurant = restaurantsResponse.body.restaurants[0];
    const bookingTime = DateTime.now().setZone("Europe/London").plus({ days: 2 }).set({
      hour: 20,
      minute: 0,
      second: 0,
      millisecond: 0
    });

    const response = await request(app)
      .post("/v1/reservations")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "reservation-create-1")
      .send({
        restaurantId: restaurant.id,
        partySize: 2,
        startAt: bookingTime.toUTC().toISO(),
        specialRequests: "Quiet table if possible"
      });

    expect(response.statusCode).toBe(201);
    expect(response.body.reservation.status).toBe("CONFIRMED");
  });

  test("prevents overbooking under concurrent requests", async () => {
    const token = await login("diner@sofram.app", "DinerPass123!");
    const restaurant = await prisma.restaurant.findFirstOrThrow({
      where: { slug: "harbour-room" }
    });

    await prisma.availabilityRule.updateMany({
      where: { restaurantId: restaurant.id },
      data: {
        maxCoversPerSlot: 4
      }
    });

    const bookingTime = DateTime.now().setZone("Europe/London").plus({ days: 3 }).set({
      hour: 19,
      minute: 30,
      second: 0,
      millisecond: 0
    });

    const payload = {
      restaurantId: restaurant.id,
      partySize: 2,
      startAt: bookingTime.toUTC().toISO()
    };

    const attempts = await Promise.all(
      Array.from({ length: 4 }, (_, index) =>
        request(app)
          .post("/v1/reservations")
          .set("Authorization", `Bearer ${token}`)
          .set("Idempotency-Key", `reservation-concurrency-${index}`)
          .send(payload)
      )
    );

    const successes = attempts.filter((attempt) => attempt.statusCode === 201);
    const conflicts = attempts.filter((attempt) => attempt.statusCode === 409);

    expect(successes).toHaveLength(2);
    expect(conflicts).toHaveLength(2);

    const inventorySlot = await prisma.inventorySlot.findFirstOrThrow({
      where: {
        restaurantId: restaurant.id,
        slotStartAt: bookingTime.toUTC().toJSDate(),
        partySizeBucket: 2
      }
    });

    expect(inventorySlot.bookedCovers).toBe(4);
  });
});
