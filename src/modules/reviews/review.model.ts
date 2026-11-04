import type { ObjectId } from "mongodb";

export interface ReviewDoc {
  _id: ObjectId;
  studioId: ObjectId;
  bookingId: ObjectId | null; // null only for clearly-labelled demo content
  userId: string;
  userName: string;
  userImage: string | null;
  rating: number; // 1..5
  comment: string;
  isDemo: boolean; // seeded demonstration content, shown with a "Demo" label by the UI
  createdAt: Date;
}

export const toReviewDto = (doc: ReviewDoc) => ({
  id: doc._id.toHexString(),
  studioId: doc.studioId.toHexString(),
  userName: doc.userName,
  userImage: doc.userImage,
  rating: doc.rating,
  comment: doc.comment,
  isDemo: doc.isDemo,
  createdAt: doc.createdAt,
});
