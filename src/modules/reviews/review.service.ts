import { z } from "zod";
import type { AuthUser } from "../../types/auth-user.js";
import { AppError } from "../../utils/app-error.js";
import { pageMeta } from "../../utils/api-response.js";
import { objectIdString, toObjectId } from "../../utils/object-id.js";
import * as repo from "./review.repository.js";
import * as studioRepo from "../studios/studio.repository.js";
import * as bookingRepo from "../bookings/booking.repository.js";
import { toReviewDto } from "./review.model.js";
import { db } from "../../config/database.js";
import type { BookingDoc } from "../bookings/booking.model.js";

export const createReviewSchema = z.object({
  bookingId: objectIdString,
  rating: z.coerce.number().int().min(1, "Choose 1 to 5 stars").max(5),
  comment: z.string().trim().min(10, "Please write at least 10 characters").max(1000),
});
export type CreateReviewInput = z.infer<typeof createReviewSchema>;

export const reviewListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

export async function listStudioReviews(studioId: string, page: number, limit: number, viewer?: AuthUser) {
  const id = toObjectId(studioId);
  const studio = await studioRepo.findStudioById(id);
  if (!studio) throw AppError.notFound("Studio not found.");
  const [docs, total] = await Promise.all([repo.listReviews(id, (page - 1) * limit, limit), repo.countReviews(id)]);

  // Tell the UI whether this viewer has a completed, not-yet-reviewed booking for the studio.
  let reviewableBookingId: string | null = null;
  if (viewer) {
    const completed = await db
      .collection<BookingDoc>("bookings")
      .find({ studioId: id, guestId: viewer.id, status: "Completed" })
      .sort({ endAt: -1 })
      .limit(10)
      .toArray();
    for (const b of completed) {
      if (!(await repo.findReviewByBooking(b._id))) {
        reviewableBookingId = b._id.toHexString();
        break;
      }
    }
  }

  return {
    items: docs.map(toReviewDto),
    meta: pageMeta(page, limit, total),
    summary: { rating: studio.rating, reviewCount: studio.reviewCount },
    reviewableBookingId,
  };
}

export async function createReview(user: AuthUser, studioId: string, input: CreateReviewInput) {
  const id = toObjectId(studioId);
  const studio = await studioRepo.findStudioById(id);
  if (!studio) throw AppError.notFound("Studio not found.");

  const booking = await bookingRepo.findBookingById(toObjectId(input.bookingId));
  if (!booking || booking.studioId.toHexString() !== studioId) throw AppError.notFound("Booking not found for this studio.");
  if (booking.guestId !== user.id) throw AppError.forbidden("You can only review studios you have booked.");
  if (booking.status !== "Completed") throw AppError.conflict("You can leave a review once the booking is completed.", "BOOKING_NOT_COMPLETED");
  if (await repo.findReviewByBooking(booking._id)) throw AppError.conflict("You have already reviewed this booking.", "ALREADY_REVIEWED");

  const review = await repo.insertReview({
    studioId: id,
    bookingId: booking._id,
    userId: user.id,
    userName: user.name,
    userImage: user.image,
    rating: input.rating,
    comment: input.comment,
    isDemo: false,
    createdAt: new Date(),
  });
  const summary = await repo.recomputeStudioRating(id);
  return { review: toReviewDto(review), summary };
}
