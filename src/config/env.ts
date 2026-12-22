import "dotenv/config";
import { z } from "zod";

const boolString = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI is required")
    .refine((v) => /^mongodb(\+srv)?:\/\//.test(v), "MONGODB_URI must start with mongodb:// or mongodb+srv://"),
  DB_NAME: z.string().min(1).default("studiospace"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  BETTER_AUTH_URL: z.url("BETTER_AUTH_URL must be a full URL"),
  CLIENT_URL: z.string().min(1, "CLIENT_URL is required"),
  CROSS_SITE_COOKIES: boolString,
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  IMGBB_API_KEY: z.string().optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

// Treat empty strings in .env (e.g. `GOOGLE_CLIENT_ID=`) as "not set".
const raw = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ""));
const parsed = schema.safeParse(raw);
if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
  const message = `Invalid environment configuration:\n${lines.join("\n")}`;
  console.error(message);
  // On Vercel, exiting kills the function with an opaque 500; throw so logs show the real cause.
  if (!process.env.VERCEL) process.exit(1);
  throw new Error(message);
}

const data = parsed.data;

export const env = {
  ...data,
  isProd: data.NODE_ENV === "production",
  isTest: data.NODE_ENV === "test",
  clientOrigins: data.CLIENT_URL.split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean),
  googleEnabled: Boolean(data.GOOGLE_CLIENT_ID && data.GOOGLE_CLIENT_SECRET),
};
