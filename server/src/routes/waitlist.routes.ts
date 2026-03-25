import { Router } from "express";
import { z } from "zod";

import { requireAuth } from "../middleware/auth";
import { createWaitlistEntry, removeWaitlistEntry } from "../services/waitlist.service";

const router = Router();

router.use(requireAuth);

router.post("/", async (req, res) => {
  const body = z
    .object({
      restaurantId: z.uuid(),
      partySize: z.number().int().positive(),
      name: z.string().optional(),
      phoneE164: z.string().optional(),
      quotedMin: z.number().int().positive().optional(),
      quotedMax: z.number().int().positive().optional()
    })
    .parse(req.body);

  const waitlistEntry = await createWaitlistEntry(req.auth!, body);
  return res.status(201).json(waitlistEntry);
});

router.delete("/:id", async (req, res) => {
  const params = z.object({ id: z.uuid() }).parse(req.params);
  const result = await removeWaitlistEntry(req.auth!, params.id);

  return res.status(200).json(result);
});

export default router;
