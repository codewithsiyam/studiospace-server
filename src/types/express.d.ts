import type { AuthUser } from "./auth-user.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by the authenticate / optionalAuth middleware from the verified Better Auth session. Never from the request body. */
      authUser?: AuthUser;
    }
  }
}

export {};
