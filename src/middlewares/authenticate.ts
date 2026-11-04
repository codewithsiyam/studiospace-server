import type { NextFunction, Request, Response } from "express";
import { resolveSession } from "../auth/auth.middleware.js";
import { AppError } from "../utils/app-error.js";

/** Rejects with HTTP 401 unless the request carries a valid session cookie. */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await resolveSession(req);
    if (!user) throw AppError.unauthorized();
    req.authUser = user;
    next();
  } catch (error) {
    next(error);
  }
}

/** Attaches req.authUser when a valid session exists, but lets anonymous visitors through. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    req.authUser = (await resolveSession(req)) ?? undefined;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireUser(req: Request) {
  if (!req.authUser) throw AppError.unauthorized();
  return req.authUser;
}
