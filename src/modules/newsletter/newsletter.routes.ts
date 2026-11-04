import { Router } from "express";
import { z } from "zod";
import { db } from "../../config/database.js";
import { validate, validated } from "../../middlewares/validate-request.js";
import { bookingLimiter } from "../../middlewares/rate-limit.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { sendSuccess } from "../../utils/api-response.js";

const bodySchema = z.object({ email: z.email("Enter a valid email address").max(254) });

export const newsletterRouter = Router();

/** Stores the address once (idempotent). No emails are sent by this assignment build. */
newsletterRouter.post(
  "/",
  bookingLimiter,
  validate({ body: bodySchema }),
  asyncHandler(async (_req, res) => {
    const { email } = validated<{ email: string }>(res, "body");
    const normalized = email.trim().toLowerCase();
    const result = await db
      .collection("newsletter_subscribers")
      .updateOne({ email: normalized }, { $setOnInsert: { email: normalized, createdAt: new Date() } }, { upsert: true });
    sendSuccess(res, { subscribed: true, alreadySubscribed: result.upsertedCount === 0 }, { status: result.upsertedCount ? 201 : 200 });
  }),
);
