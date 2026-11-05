import { MongoClient } from "mongodb";
import { env } from "./env.js";
import { logger } from "./logger.js";
import { classifyConnectError, explainConnectError, isLocalUri, safeUri } from "./mongo-diagnostics.js";

export { safeUri };

// MongoClient connects lazily, so Better Auth can be configured with `db` before connectDatabase() runs.
export const mongoClient = new MongoClient(env.MONGODB_URI, {
  // How long the driver waits to find a usable server before giving up (it keeps retrying inside this window).
  serverSelectionTimeoutMS: 10_000,
  // How long a single TCP connection attempt may take.
  connectTimeoutMS: 10_000,
  // Idle sockets are closed after 45 s; the driver reconnects automatically.
  socketTimeoutMS: 45_000,
  // retryWrites / retryReads stay at the driver default (on).
});
export const db = mongoClient.db(env.DB_NAME);

// A local mongod that is not running will not start by itself, so fail fast. Atlas can be briefly
// unreachable (cold start, network blip), so retry a few times with a growing pause.
const MAX_ATTEMPTS = isLocalUri(env.MONGODB_URI) ? 1 : 3;
const RETRY_DELAY_MS = 2_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function connectDatabase() {
  for (let attempt = 1; ; attempt++) {
    try {
      await mongoClient.connect();
      // ping confirms the socket is live AND the credentials are valid.
      await db.command({ ping: 1 });
      return;
    } catch (err) {
      // Only network-level failures can fix themselves. DNS configuration and wrong credentials will not.
      const retryable = classifyConnectError(err) === "network";
      if (!retryable || attempt >= MAX_ATTEMPTS) throw new Error(explainConnectError(err, env.MONGODB_URI));
      logger.warn({ attempt, of: MAX_ATTEMPTS }, "MongoDB connection failed, retrying");
      await mongoClient.close().catch(() => undefined);
      await sleep(RETRY_DELAY_MS * attempt);
    }
  }
}

export async function closeDatabase() {
  await mongoClient.close();
}
