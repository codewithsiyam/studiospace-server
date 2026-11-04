import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";

const message = { success: false, code: "RATE_LIMITED", message: "Too many requests. Please slow down and try again shortly." };

// Limits are per client IP. Next.js server components call this API from ONE server IP on behalf of every
// visitor, so the general limit is generous in production and effectively off while developing locally
// (hot reloads and repeated refreshes used to hit the old 600 per 15 minutes limit and the homepage
// then showed "the API did not respond").
export const apiLimiter = rateLimit({ windowMs: 15 * 60_000, limit: env.isProd ? 3000 : 100_000, skip: (req) => req.path === "/health", standardHeaders: "draft-8", legacyHeaders: false, message });
export const uploadLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 40, standardHeaders: "draft-8", legacyHeaders: false, message });
export const bookingLimiter = rateLimit({ windowMs: 15 * 60_000, limit: env.isProd ? 120 : 10_000, standardHeaders: "draft-8", legacyHeaders: false, message });

// Availability is read-only and fetched on every month/date change in the booking calendar.
export const availabilityLimiter = rateLimit({ windowMs: 15 * 60_000, limit: env.isProd ? 1000 : 100_000, standardHeaders: "draft-8", legacyHeaders: false, message });
