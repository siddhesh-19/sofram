import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import pino from "pino";
import pinoHttp from "pino-http";

import { config } from "./config";
import authRoutes from "./routes/auth.routes";
import restaurantsRoutes from "./routes/restaurants.routes";
import reservationsRoutes from "./routes/reservations.routes";
import waitlistRoutes from "./routes/waitlist.routes";
import portalRoutes from "./routes/portal.routes";
import adminRoutes from "./routes/admin.routes";
import webhookRoutes from "./routes/webhooks.routes";
import { errorHandler } from "./middleware/error-handler";
import { notFoundHandler } from "./middleware/not-found";

const logger = pino({
  level: config.NODE_ENV === "production" ? "info" : "debug"
});

export function createApp() {
  const app = express();

  app.use(
    pinoHttp({
      logger
    })
  );
  app.use(helmet());
  app.use(
    cors({
      origin: true
    })
  );
  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buffer) => {
        (req as { rawBody?: string }).rawBody = buffer.toString();
      }
    })
  );
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      limit: config.NODE_ENV === "test" ? 10_000 : 300,
      standardHeaders: "draft-8"
    })
  );

  app.get("/health", (_req, res) => {
    res.status(200).json({
      status: "ok"
    });
  });

  app.use("/v1/auth", authRoutes);
  app.use("/v1/restaurants", restaurantsRoutes);
  app.use("/v1/reservations", reservationsRoutes);
  app.use("/v1/waitlist", waitlistRoutes);
  app.use("/v1/restaurant_portal", portalRoutes);
  app.use("/v1/admin", adminRoutes);
  app.use("/v1/webhooks", webhookRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
