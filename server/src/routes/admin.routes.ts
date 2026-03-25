import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import { requireAuth, requireRole } from "../middleware/auth";
import { approveRestaurant, listAuditLogs, listPendingRestaurants } from "../services/admin.service";
import { listAdminReservations } from "../services/reservation.service";

const router = Router();

router.use(requireAuth, requireRole([Role.ADMIN]));

router.get("/restaurants", async (req, res) => {
  const query = z
    .object({
      status: z.enum(["pending"]).optional()
    })
    .parse(req.query);

  if (query.status === "pending") {
    const restaurants = await listPendingRestaurants();
    return res.status(200).json(restaurants);
  }

  return res.status(200).json({
    restaurants: []
  });
});

router.post("/restaurants/:id/approve", async (req, res) => {
  const params = z.object({ id: z.uuid() }).parse(req.params);
  const restaurant = await approveRestaurant(req.auth!, params.id);

  return res.status(200).json(restaurant);
});

router.get("/reservations", async (_req, res) => {
  const reservations = await listAdminReservations();
  return res.status(200).json(reservations);
});

router.get("/audit_logs", async (_req, res) => {
  const logs = await listAuditLogs();
  return res.status(200).json(logs);
});

export default router;
