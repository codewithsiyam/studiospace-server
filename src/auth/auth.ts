import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { db } from "../config/database.js";
import { env } from "../config/env.js";

const SEVEN_DAYS = 60 * 60 * 24 * 7;

// Cross-site mode is only for deployments where the browser calls this API directly from another registrable domain.
// The recommended setup proxies /api through the Next.js site so cookies stay first-party (see README).
const sameSite = env.CROSS_SITE_COOKIES ? "none" : "lax";

export function validatePasswordRules(password: unknown): string | null {
  if (typeof password !== "string" || password.length < 6) return "Password must be at least 6 characters.";
  if (!/[A-Z]/.test(password)) return "Password must include at least one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password must include at least one lowercase letter.";
  return null;
}

export const auth = betterAuth({
  appName: "StudioSpace",
  baseURL: env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  database: mongodbAdapter(db),
  trustedOrigins: env.clientOrigins,

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    autoSignIn: false, // assignment: after registering, send the user to Login
    requireEmailVerification: false, // assignment: no email verification
  },

  socialProviders: env.googleEnabled
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID as string,
          clientSecret: env.GOOGLE_CLIENT_SECRET as string,
        },
      }
    : {},

  session: {
    expiresIn: SEVEN_DAYS,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
      // `session_data` cookie is a signed JWT (HS256). The `session_token` cookie remains the opaque, DB-backed session id.
      strategy: "jwt",
    },
  },

  advanced: {
    cookiePrefix: "studiospace",
    useSecureCookies: env.isProd,
    defaultCookieAttributes: {
      httpOnly: true,
      secure: env.isProd || env.CROSS_SITE_COOKIES,
      sameSite,
      path: "/",
    },
  },

  // Server-side password policy. Client-side validation is a convenience, this is the enforcement.
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email") {
        const message = validatePasswordRules((ctx.body as { password?: unknown } | undefined)?.password);
        if (message) throw new APIError("BAD_REQUEST", { message });
      }
    }),
  },
});
