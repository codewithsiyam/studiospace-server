import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { MulterError } from "multer";
import { AppError } from "../utils/app-error.js";
import { logger } from "../config/logger.js";
import { env } from "../config/env.js";

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;

  if (err instanceof AppError) {
    return res.status(err.status).json({ success: false, code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) });
  }
  if (err instanceof ZodError) {
    const errors = err.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    return res.status(400).json({ success: false, code: "VALIDATION_ERROR", message: errors[0]?.message ?? "Validation failed.", errors });
  }
  if (err instanceof MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE" ? "Image is too large. Maximum size is 5 MB." : "Invalid upload request.";
    return res.status(400).json({ success: false, code: "UPLOAD_ERROR", message });
  }
  if (err instanceof Error && err.message === "INVALID_IMAGE_TYPE") {
    return res.status(400).json({ success: false, code: "INVALID_IMAGE_TYPE", message: "Only JPG, PNG or WebP images are allowed." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, code: "INVALID_JSON", message: "Request body is not valid JSON." });
  }
  if (err.code === 11000) {
    return res.status(409).json({ success: false, code: "DUPLICATE", message: "This record already exists." });
  }

  logger.error({ err, method: req.method, path: req.path }, "Unhandled error");
  res.status(500).json({
    success: false,
    code: "INTERNAL_ERROR",
    message: "Something went wrong on our side. Please try again.",
    ...(env.isProd ? {} : { debug: err instanceof Error ? err.message : String(err) }),
  });
};
