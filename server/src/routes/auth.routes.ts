import { Router } from "express";
import { z } from "zod";

import { requireAuth } from "../middleware/auth";
import { loginUser, refreshSession, registerUser, revokeSession } from "../services/auth.service";

const router = Router();

router.post("/register", async (req, res) => {
  const body = z
    .object({
      email: z.email(),
      password: z.string().min(8),
      displayName: z.string().min(2),
      phoneE164: z.string().optional(),
      locale: z.string().optional(),
      deviceName: z.string().optional()
    })
    .parse(req.body);

  const session = await registerUser(body);
  return res.status(201).json(session);
});

router.post("/login", async (req, res) => {
  const body = z
    .object({
      email: z.email(),
      password: z.string().min(8),
      deviceName: z.string().optional()
    })
    .parse(req.body);

  const session = await loginUser(body);
  return res.status(200).json(session);
});

router.post("/refresh", async (req, res) => {
  const body = z
    .object({
      refreshToken: z.string().min(10),
      deviceName: z.string().optional()
    })
    .parse(req.body);

  const session = await refreshSession(body.refreshToken, body.deviceName);
  return res.status(200).json(session);
});

router.post("/logout", async (req, res) => {
  const body = z
    .object({
      refreshToken: z.string().min(10)
    })
    .parse(req.body);

  await revokeSession(body.refreshToken);
  return res.status(204).send();
});

router.get("/me", requireAuth, async (req, res) => {
  return res.status(200).json({
    user: req.auth
  });
});

export default router;
