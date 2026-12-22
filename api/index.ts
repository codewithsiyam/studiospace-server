type Req = any;
type Res = any;

let appPromise: Promise<any> | null = null;

function missingEnv() {
  const required = ["MONGODB_URI", "DB_NAME", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "CLIENT_URL"];
  return required.filter((k) => !process.env[k] || String(process.env[k]).trim() === "");
}

async function loadApp() {
  // Literal dynamic imports so Vercel's tracer bundles dist/** (also pinned via includeFiles).
  const [{ createApp }, { connectDatabase }, { ensureIndexes }] = await Promise.all([
    import("../dist/app.js"),
    import("../dist/config/database.js"),
    import("../dist/scripts/create-indexes.js"),
  ]);
  const app = createApp();
  await connectDatabase();
  await ensureIndexes().catch((err: unknown) => console.error("[studiospace-api] index creation failed (continuing)", err));
  return app;
}

export default async function handler(req: Req, res: Res) {
  try {
    const missing = missingEnv();
    if (missing.length) {
      return res.status(500).json({
        success: false,
        code: "SERVER_MISCONFIGURED",
        message: `Missing required environment variables: ${missing.join(", ")}`,
      });
    }
    if (!appPromise) {
      appPromise = loadApp().catch((err) => {
        appPromise = null;
        throw err;
      });
    }
    const app = await appPromise;
    return await app(req, res);
  } catch (err) {
    console.error("[studiospace-api] handler error", err);
    const message = err instanceof Error ? (err.stack || err.message) : String(err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, code: "SERVER_ERROR", message });
    }
  }
}
