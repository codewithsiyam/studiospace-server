import type { Request, Response } from "express";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";

const app = createApp();
let dbReady: Promise<void> | null = null;

export default async function handler(req: Request, res: Response) {
  if (!dbReady) {
    dbReady = connectDatabase().catch((err) => {
      dbReady = null;
      throw err;
    });
  }
  await dbReady;
  return app(req, res);
}
