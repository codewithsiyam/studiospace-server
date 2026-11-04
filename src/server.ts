import { createApp } from "./app.js";
import { closeDatabase, connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { ensureIndexes } from "./scripts/create-indexes.js";

async function main() {
  await connectDatabase();
  await ensureIndexes().catch((err) => logger.error({ err }, "Index creation failed (continuing)"));

  const app = createApp();
  const server = app.listen(env.PORT, () => logger.info(`StudioSpace API listening on :${env.PORT} (${env.NODE_ENV})`));

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  // Print a short, readable message first (the structured log below has the full detail).
  console.error(`\nStudioSpace API could not start.\n${err instanceof Error ? err.message : err}\n`);
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});
