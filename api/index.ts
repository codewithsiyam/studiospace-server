import type { Request, Response } from "express";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";
import { env } from "../src/config/env.js";
import { ensureIndexes } from "../src/scripts/create-indexes.js";

const app = createApp();
let dbReady: Promise<void> | null = null;
let indexesReady = false;

export default async function handler(req: Request, res: Response) {
  try {
    if (!dbReady) {
      dbReady = connectDatabase().then(async () => {
        if (!indexesReady) {
          await ensureIndexes().catch((err) => console.error("[studiospace-api] index creation failed (continuing)", err));
          indexesReady = true;
        }
      }).catch((err) => {
        dbReady = null;
        throw err;
      });
    }
    await dbReady;
    return app(req, res);
  } catch (err) {
    console.error("[studiospace-api] handler error", err);
    const message = err instanceof Error ? err.message : "Internal Server Error";
    if (!res.headersSent) {
      res.status(500).json({ success: false, code: "SERVER_ERROR", message: env.isProd ? "Server configuration or database connection failed." : message });
    }
  }
}
