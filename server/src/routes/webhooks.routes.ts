import { PaymentIntentStatus, ReservationStatus, WebhookProvider } from "@prisma/client";
import { Router } from "express";

import { prisma } from "../prisma";

const router = Router();

router.post("/payments/stripe", async (req, res) => {
  const eventKey = req.body?.id ?? `stripe-${Date.now()}`;
  const existingEvent = await prisma.webhookEvent.findUnique({
    where: { eventKey }
  });

  if (existingEvent) {
    return res.status(200).json({ received: true, duplicate: true });
  }

  await prisma.webhookEvent.create({
    data: {
      provider: WebhookProvider.STRIPE,
      eventKey,
      eventType: req.body?.type ?? "unknown",
      payload: (req as { rawBody?: string }).rawBody ?? req.body
    }
  });

  const reservationId = req.body?.data?.object?.metadata?.reservation_id as string | undefined;

  if (req.body?.type === "payment_intent.succeeded" && reservationId) {
    await prisma.paymentIntent.updateMany({
      where: {
        reservationId
      },
      data: {
        status: PaymentIntentStatus.SUCCEEDED,
        externalId: req.body?.data?.object?.id ?? null
      }
    });

    await prisma.reservation.updateMany({
      where: {
        id: reservationId,
        status: ReservationStatus.CONFIRMED
      },
      data: {
        status: ReservationStatus.CONFIRMED
      }
    });
  }

  return res.status(200).json({ received: true });
});

router.post("/sms/twilio", async (req, res) => {
  const messageSid = req.body?.MessageSid ?? req.body?.messageSid ?? `twilio-${Date.now()}`;
  const existingEvent = await prisma.webhookEvent.findUnique({
    where: { eventKey: messageSid }
  });

  if (!existingEvent) {
    await prisma.webhookEvent.create({
      data: {
        provider: WebhookProvider.TWILIO,
        eventKey: messageSid,
        eventType: "delivery.status",
        payload: (req as { rawBody?: string }).rawBody ?? req.body
      }
    });
  }

  return res.status(200).send("ok");
});

router.post("/email/sendgrid/events", async (req, res) => {
  const events = Array.isArray(req.body) ? req.body : [req.body];

  for (const event of events) {
    const eventKey = `${event?.sg_event_id ?? "sendgrid"}:${event?.timestamp ?? Date.now()}`;
    const existingEvent = await prisma.webhookEvent.findUnique({
      where: { eventKey }
    });

    if (!existingEvent) {
      await prisma.webhookEvent.create({
        data: {
          provider: WebhookProvider.SENDGRID,
          eventKey,
          eventType: event?.event ?? "email.event",
          payload: event
        }
      });
    }
  }

  return res.status(200).json({ received: true });
});

export default router;
