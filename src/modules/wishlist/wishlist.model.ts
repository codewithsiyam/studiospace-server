import type { ObjectId } from "mongodb";

export interface WishlistDoc {
  _id: ObjectId;
  userId: string;
  studioId: ObjectId;
  createdAt: Date;
}
