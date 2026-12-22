import "dotenv/config";
let appPromise = null;

function missingEnv() {
  const required = ["MONGODB_URI", "DB_NAME", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "CLIENT_URL"];
  return required.filter((k) => !process.env[k] || String(process.env[k]).trim() === "");
}

function fail(res, status, body) {
  if (!res || res.headersSent) return;
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

async function loadApp() {
  const [{ createApp }, { connectDatabase }, { ensureIndexes }] = await Promise.all([
    import("../dist/app.js"),
    import("../dist/config/database.js"),
    import("../dist/scripts/create-indexes.js"),
  ]);
  const app = createApp();
  await connectDatabase();
  await ensureIndexes().catch((err) => console.error("[studiospace-api] index creation failed (continuing)", err));
  return app;
}

export default async function handler(req, res) {
  try {
    const missing = missingEnv();
    if (missing.length) {
      return fail(res, 500, {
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
    fail(res, 500, {
      success: false,
      code: "SERVER_ERROR",
      message: err instanceof Error ? (err.stack || err.message) : String(err),
    });
  }
}
