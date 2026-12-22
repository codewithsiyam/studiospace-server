import type { Request, Response } from "express";

type App = (req: Request, res: Response) => unknown;
let appPromise: Promise<App> | null = null;
let indexesReady = false;

async function getApp(): Promise<App> {
  if (!appPromise) {
    appPromise = (async () => {
      const [{ createApp }, { connectDatabase }, { ensureIndexes }] = await Promise.all([
        import("../src/app.js"),
        import("../src/config/database.js"),
        import("../src/scripts/create-indexes.js"),
      ]);
      const app = createApp();
      await connectDatabase();
      if (!indexesReady) {
        await ensureIndexes().catch((err) => console.error("[studiospace-api] index creation failed (continuing)", err));
        indexesReady = true;
      }
      return app as unknown as App;
    })().catch((err) => {
      appPromise = null; // allow retry after fixing env/db
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req: Request, res: Response) {
  try {
    const app = await getApp();
    return await app(req, res);
  } catch (err) {
    console.error("[studiospace-api] handler error", err);
    const message = err instanceof Error ? err.message : "Internal Server Error";
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        code: "SERVER_ERROR",
        message,
      });
    }
  }
}
