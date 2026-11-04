import type { ObjectId } from "mongodb";
import { db } from "../../config/database.js";
import type { ReviewDoc } from "./review.model.js";
import { setStudioRating } from "../studios/studio.repository.js";

const col = () => db.collection<ReviewDoc>("reviews");

export const insertReview = async (doc: Omit<ReviewDoc, "_id">) => {
  const result = await col().insertOne(doc as ReviewDoc);
  return { ...doc, _id: result.insertedId } as ReviewDoc;
};
export const listReviews = (studioId: ObjectId, skip: number, limit: number) =>
  col().find({ studioId }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray();
export const countReviews = (studioId: ObjectId) => col().countDocuments({ studioId });
export const findReviewByBooking = (bookingId: ObjectId) => col().findOne({ bookingId });

/** Recomputes the denormalised rating on the studio from the real review documents. */
export async function recomputeStudioRating(studioId: ObjectId) {
  const rows = await col()
    .aggregate<{ avg: number; count: number }>([{ $match: { studioId } }, { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } }])
    .toArray();
  const avg = rows[0] ? Math.round(rows[0].avg * 10) / 10 : 0;
  await setStudioRating(studioId, avg, rows[0]?.count ?? 0);
  return { rating: avg, reviewCount: rows[0]?.count ?? 0 };
}
