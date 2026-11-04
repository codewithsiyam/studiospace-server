import type { ObjectId } from "mongodb";
import { db } from "../../config/database.js";
import type { WishlistDoc } from "./wishlist.model.js";

const col = () => db.collection<WishlistDoc>("wishlists");

/** Upsert guarded by a unique (userId, studioId) index, so duplicates are impossible even under concurrent clicks. */
export async function addToWishlist(userId: string, studioId: ObjectId): Promise<boolean> {
  const result = await col().updateOne({ userId, studioId }, { $setOnInsert: { createdAt: new Date() } }, { upsert: true });
  return result.upsertedCount > 0;
}

export const removeFromWishlist = async (userId: string, studioId: ObjectId) => (await col().deleteOne({ userId, studioId })).deletedCount > 0;
export const listWishlist = (userId: string) => col().find({ userId }).sort({ createdAt: -1 }).limit(200).toArray();
export const countWishlist = (userId: string) => col().countDocuments({ userId });
export const removeStudioFromAllWishlists = (studioId: ObjectId) => col().deleteMany({ studioId });
