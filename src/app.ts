import express from "express";
import cors from "cors";
import * as helmetMod from "helmet";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth/auth.js";
import { corsOptions } from "./config/cors.js";
import { db } from "./config/database.js";
import { apiLimiter } from "./middlewares/rate-limit.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { notFound } from "./middlewares/not-found.js";
import { studioRouter } from "./modules/studios/studio.routes.js";
import { bookingRouter } from "./modules/bookings/booking.routes.js";
import { reviewRouter } from "./modules/reviews/review.routes.js";
import { wishlistRouter } from "./modules/wishlist/wishlist.routes.js";
import { uploadRouter } from "./modules/uploads/upload.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { newsletterRouter } from "./modules/newsletter/newsletter.routes.js";

export function createApp() {
  const helmet = ((helmetMod as any).default ?? helmetMod) as () => express.RequestHandler;
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1); // Render / Vercel sit in front: needed for correct client IPs and secure cookies

  app.use(helmet());
  app.use(cors(corsOptions));

  // Better Auth must be mounted BEFORE express.json(). Express 5 wildcard syntax.
  app.all("/api/auth/*splat", toNodeHandler(auth));

  app.use(express.json({ limit: "100kb" }));
  app.use("/api", apiLimiter);

  app.get("/api/health", async (req, res) => {
    const base = { status: "ok", service: "studiospace-api", time: new Date().toISOString() };
    if (req.query.deep === "1") {
      try {
        await db.command({ ping: 1 });
        return res.json({ ...base, database: "up" });
      } catch {
        return res.status(503).json({ ...base, status: "degraded", database: "down" });
      }
    }
    res.json(base);
  });

  app.use("/api/studios/:id/reviews", reviewRouter);
  app.use("/api/studios", studioRouter);
  app.use("/api/bookings", bookingRouter);
  app.use("/api/wishlist", wishlistRouter);
  app.use("/api/uploads", uploadRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/newsletter", newsletterRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

export default createApp();
