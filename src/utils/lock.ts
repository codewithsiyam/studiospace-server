import { ObjectId } from "mongodb";
import { db } from "../config/database.js";
import { AppError } from "./app-error.js";

interface LockDoc {
  _id: string;
  token: string;
  expiresAt: Date;
}

const locks = () => db.collection<LockDoc>("locks");
const LOCK_TTL_MS = 10_000;
const MAX_WAIT_MS = 4_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function acquire(key: string): Promise<string | null> {
  const token = new ObjectId().toHexString();
  const now = new Date();
  try {
    // Matches only when no lock exists (upsert inserts) or the existing lock has expired.
    // If a live lock exists, the filter misses, the upsert tries to insert the same _id and MongoDB throws E11000.
    await locks().findOneAndUpdate(
      { _id: key, expiresAt: { $lte: now } },
      { $set: { token, expiresAt: new Date(now.getTime() + LOCK_TTL_MS) } },
      { upsert: true },
    );
    return token;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}

/**
 * Per-key mutual exclusion backed by an atomic MongoDB upsert. Works on standalone servers and Atlas, and across several Node instances.
 * Used so two hosts/requests cannot confirm overlapping bookings for the same studio at the same moment.
 */
export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const startedAt = Date.now();
  let token: string | null = null;
  let delay = 25;
  while (!(token = await acquire(key))) {
    if (Date.now() - startedAt > MAX_WAIT_MS) {
      throw AppError.conflict("This studio's calendar is being updated by another request. Please try again.", "CALENDAR_BUSY");
    }
    await sleep(delay);
    delay = Math.min(delay * 2, 400);
  }
  try {
    return await fn();
  } finally {
    await locks().deleteOne({ _id: key, token }).catch(() => undefined);
  }
}
