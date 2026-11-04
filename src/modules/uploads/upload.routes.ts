import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { uploadLimiter } from "../../middlewares/rate-limit.js";
import { imageUpload } from "../../config/upload.js";
import { uploadImage } from "./upload.controller.js";

export const uploadRouter = Router();

// Auth first, so anonymous visitors cannot spend the imgbb quota.
uploadRouter.post("/image", authenticate, uploadLimiter, imageUpload.single("image"), uploadImage);
