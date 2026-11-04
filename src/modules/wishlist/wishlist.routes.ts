import { Router } from "express";
import { z } from "zod";
import { authenticate, requireUser } from "../../middlewares/authenticate.js";
import { validate, validated } from "../../middlewares/validate-request.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { sendSuccess } from "../../utils/api-response.js";
import { objectIdString } from "../../utils/object-id.js";
import * as service from "./wishlist.service.js";

export const wishlistRouter = Router();
wishlistRouter.use(authenticate);

const params = z.object({ studioId: objectIdString });

wishlistRouter.get("/", asyncHandler(async (req, res) => sendSuccess(res, await service.getWishlist(requireUser(req)))));
wishlistRouter.get("/ids", asyncHandler(async (req, res) => sendSuccess(res, await service.getWishlistIds(requireUser(req)))));

wishlistRouter.post(
  "/:studioId",
  validate({ params }),
  asyncHandler(async (req, res) => {
    const { studioId } = validated<{ studioId: string }>(res, "params");
    const result = await service.addStudio(requireUser(req), studioId);
    sendSuccess(res, result, { status: result.created ? 201 : 200 });
  }),
);

wishlistRouter.delete(
  "/:studioId",
  validate({ params }),
  asyncHandler(async (req, res) => {
    const { studioId } = validated<{ studioId: string }>(res, "params");
    sendSuccess(res, await service.removeStudio(requireUser(req), studioId));
  }),
);
