import type { Response } from "express";

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function sendSuccess<T>(res: Response, data: T, options: { status?: number; meta?: object } = {}) {
  const { status = 200, meta } = options;
  return res.status(status).json({ success: true, data, ...(meta ? { meta } : {}) });
}

export function pageMeta(page: number, limit: number, total: number): PageMeta {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
