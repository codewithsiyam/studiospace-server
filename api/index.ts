type Req = any;
type Res = any;
type App = (req: Req, res: Res) => unknown;

let appPromise: Promise<App> | null = null;
let indexesReady = false;

function missingEnv() {
  const required = ["MONGODB_URI", "DB_NAME", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "CLIENT_URL"];
  return required.filter((k) => !process.env[k] || String(process.env[k]).trim() === "");
}

async function loadApp(): Promise<App> {
  // Build outputs compiled JS to dist/. On Vercel, prefer dist; fall back to src for local TS runtimes.
  const paths = ["../dist/app.js", "../dist/config/database.js", "../dist/scripts/create-indexes.js"] as const;
  const srcPaths = ["../src/app.js", "../src/config/database.js", "../src/scripts/create-indexes.js"] as const;
  let modApp: any;
  let modDb: any;
  let modIdx: any;
  try {
    [modApp, modDb, modIdx] = await Promise.all([import(paths[0]), import(paths[1]), import(paths[2])]);
  } catch (distErr) {
    [modApp, modDb, modIdx] = await Promise.all([import(srcPaths[0]), import(srcPaths[1]), import(srcPaths[2])]).catch(() => {
      throw distErr;
    });
  }
  const app = modApp.createApp();
  await modDb.connectDatabase();
  if (!indexesReady) {
    await modIdx.ensureIndexes().catch((err: unknown) => console.error("[studiospace-api] index creation failed (continuing)", err));
    indexesReady = true;
  }
  return app as App;
}

async function getApp(): Promise<App> {
  if (!appPromise) {
    appPromise = loadApp().catch((err) => {
      appPromise = null; // allow retry after fixing env/db
      throw err;
    });
  }
  return appPromise;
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
    const app = await getApp();
    return await app(req, res);
  } catch (err) {
    console.error("[studiospace-api] handler error", err);
    const message = err instanceof Error ? (err.stack || err.message) : String(err);
    try {
      if (res && !res.headersSent) {
        res.status(500).json({ success: false, code: "SERVER_ERROR", message });
      }
    } catch {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ success: false, code: "SERVER_ERROR", message }));
    }
  }
}
