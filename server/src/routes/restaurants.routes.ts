import { Router } from "express";
import { z } from "zod";

import { getRestaurantAvailability, getRestaurantDetail, listRestaurants } from "../services/restaurant.service";

const router = Router();

router.get("/", async (req, res) => {
  const query = z
    .object({
      query: z.string().optional(),
      date: z.string().optional(),
      party_size: z.coerce.number().int().positive().optional(),
      cuisine: z.string().optional()
    })
    .parse(req.query);

  const restaurants = await listRestaurants({
    query: query.query,
    date: query.date,
    partySize: query.party_size,
    cuisine: query.cuisine
  });

  return res.status(200).json(restaurants);
});

router.get("/:id", async (req, res) => {
  const params = z.object({ id: z.uuid() }).parse(req.params);
  const restaurant = await getRestaurantDetail(params.id);

  return res.status(200).json({
    restaurant
  });
});

router.get("/:id/availability", async (req, res) => {
  const params = z.object({ id: z.uuid() }).parse(req.params);
  const query = z
    .object({
      date: z.string(),
      party_size: z.coerce.number().int().positive()
    })
    .parse(req.query);

  const availability = await getRestaurantAvailability(params.id, query.date, query.party_size);
  return res.status(200).json(availability);
});

export default router;
