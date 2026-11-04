import { Router } from "express";
import { authenticate, optionalAuth, requireUser } from "../../middlewares/authenticate.js";
import { validate, validated } from "../../middlewares/validate-request.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { sendSuccess } from "../../utils/api-response.js";
import { idParamsSchema } from "../../utils/object-id.js";
import { createReview, createReviewSchema, listStudioReviews, reviewListQuery, type CreateReviewInput } from "./review.service.js";

// Mounted at /api/studios/:id/reviews
export const reviewRouter = Router({ mergeParams: true });

reviewRouter.get(
  "/",
  optionalAuth,
  validate({ params: idParamsSchema, query: reviewListQuery }),
  asyncHandler(async (req, res) => {
    const { id } = validated<{ id: string }>(res, "params");
    const { page, limit } = validated<{ page: number; limit: number }>(res, "query");
    const { items, meta, summary, reviewableBookingId } = await listStudioReviews(id, page, limit, req.authUser);
    sendSuccess(res, items, { meta: { ...meta, summary, reviewableBookingId } });
  }),
);

reviewRouter.post(
  "/",
  authenticate,
  validate({ params: idParamsSchema, body: createReviewSchema }),
  asyncHandler(async (req, res) => {
    const { id } = validated<{ id: string }>(res, "params");
    sendSuccess(res, await createReview(requireUser(req), id, validated<CreateReviewInput>(res, "body")), { status: 201 });
  }),
);
