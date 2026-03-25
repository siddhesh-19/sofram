import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import { requireAuth, requireRole } from "../middleware/auth";
import { getTodayShift, listPortalReservations } from "../services/reservation.service";
import { listPortalWaitlist } from "../services/waitlist.service";

const router = Router();

router.use(requireAuth, requireRole([Role.RESTAURANT_STAFF]));

router.get("/shifts/today", async (req, res) => {
  const query = z
    .object({
      restaurant_id: z.uuid().optional()
    })
    .parse(req.query);

  const shift = await getTodayShift(req.auth!, query.restaurant_id);
  return res.status(200).json(shift);
});

router.get("/reservations", async (req, res) => {
  const query = z
    .object({
      from: z.string().optional(),
      to: z.string().optional(),
      restaurant_id: z.uuid().optional()
    })
    .parse(req.query);

  const reservations = await listPortalReservations(req.auth!, query.from, query.to, query.restaurant_id);
  return res.status(200).json(reservations);
});

router.get("/waitlist", async (req, res) => {
  const query = z
    .object({
      restaurant_id: z.uuid().optional()
    })
    .parse(req.query);

  const waitlist = await listPortalWaitlist(req.auth!, query.restaurant_id);
  return res.status(200).json(waitlist);
});

export default router;
