import { asyncHandler } from "../../utils/async-handler.js";
import { sendSuccess } from "../../utils/api-response.js";
import { AppError } from "../../utils/app-error.js";
import { uploadToImgbb } from "./upload.service.js";

export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw AppError.badRequest("Attach an image in the `image` field.", "NO_FILE");
  sendSuccess(res, await uploadToImgbb(req.file.buffer, req.file.originalname), { status: 201 });
});
