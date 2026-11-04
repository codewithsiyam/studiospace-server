import type { RequestHandler, Response } from "express";
import type { ZodType } from "zod";

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

type Validated = { body?: unknown; query?: unknown; params?: unknown };

/** Parses with Zod and stores the clean result in res.locals.validated (req.query is read-only in Express 5). */
export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, res, next) => {
    try {
      const out: Validated = {};
      if (schemas.params) out.params = schemas.params.parse(req.params);
      if (schemas.query) out.query = schemas.query.parse(req.query);
      if (schemas.body) out.body = schemas.body.parse(req.body ?? {});
      res.locals.validated = out;
      next();
    } catch (error) {
      next(error);
    }
  };

export function validated<T>(res: Response, key: keyof Validated): T {
  return (res.locals.validated as Validated)[key] as T;
}
