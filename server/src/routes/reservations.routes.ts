import { Router } from "express";
import { z } from "zod";

import { requireAuth } from "../middleware/auth";
import { cancelReservation, createReservation, getReservationForUser, listUserReservations } from "../services/reservation.service";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
  const reservations = await listUserReservations(req.auth!.id);
  return res.status(200).json(reservations);
});

router.get("/:id", async (req, res) => {
  const params = z.object({ id: z.uuid() }).parse(req.params);
  const reservation = await getReservationForUser(req.auth!.id, params.id);

  return res.status(200).json(reservation);
});

router.post("/", async (req, res) => {
  const body = z
    .object({
      restaurantId: z.uuid(),
      partySize: z.number().int().positive(),
      startAt: z.string(),
      specialRequests: z.string().max(500).optional(),
      contactPhoneE164: z.string().optional(),
      policyAck: z
        .object({
          cancellationDeadlineAt: z.string().optional(),
          depositAmountMinor: z.number().int().nonnegative().optional(),
          currency: z.string().optional()
        })
        .optional(),
      payment: z
        .object({
          provider: z.string(),
          paymentMethodId: z.string().optional(),
          purpose: z.string().optional()
        })
        .optional()
    })
    .parse(req.body);

  const idempotencyKey = req.header("Idempotency-Key") ?? undefined;
  const response = await createReservation(req.auth!.id, body, idempotencyKey);

  return res.status(201).json(response);
});

router.post("/:id/cancel", async (req, res) => {
  const params = z.object({ id: z.uuid() }).parse(req.params);
  const response = await cancelReservation(req.auth!.id, params.id);

  return res.status(200).json(response);
});

export default router;
