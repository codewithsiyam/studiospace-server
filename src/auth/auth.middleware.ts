import type { Request } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "./auth.js";
import type { AuthUser } from "../types/auth-user.js";

/**
 * Verifies the Better Auth session cookies on the incoming request (signature, expiry, and DB session when the cookie cache is stale).
 * Returns null for anonymous or invalid sessions.
 */
export async function resolveSession(req: Request): Promise<AuthUser | null> {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) return null;
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    image: session.user.image ?? null,
  };
}
