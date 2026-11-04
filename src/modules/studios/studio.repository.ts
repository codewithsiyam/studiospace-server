import type { Filter, ObjectId, Sort } from "mongodb";
import { db } from "../../config/database.js";
import type { StudioDoc } from "./studio.model.js";

const col = () => db.collection<StudioDoc>("studios");

export const insertStudio = async (doc: Omit<StudioDoc, "_id">) => {
  const result = await col().insertOne(doc as StudioDoc);
  return { ...doc, _id: result.insertedId } as StudioDoc;
};

export const findStudioById = (id: ObjectId) => col().findOne({ _id: id });
export const findStudiosByIds = (ids: ObjectId[]) => col().find({ _id: { $in: ids } }).toArray();

export const findStudios = (filter: Filter<StudioDoc>, sort: Sort, skip: number, limit: number) =>
  col().find(filter).sort(sort).skip(skip).limit(limit).toArray();

export const countStudios = (filter: Filter<StudioDoc>) => col().countDocuments(filter);

export const findByOwner = (ownerId: string) => col().find({ ownerId }).sort({ createdAt: -1 }).limit(200).toArray();

export const updateStudioById = (id: ObjectId, set: Partial<StudioDoc>) =>
  col().findOneAndUpdate({ _id: id }, { $set: { ...set, updatedAt: new Date() } }, { returnDocument: "after" });

export const deleteStudioById = (id: ObjectId) => col().deleteOne({ _id: id });

export const setStudioRating = (id: ObjectId, rating: number, reviewCount: number) =>
  col().updateOne({ _id: id }, { $set: { rating, reviewCount } });

export const categoryCounts = () =>
  col()
    .aggregate<{ _id: string; count: number }>([{ $match: { status: "active" } }, { $group: { _id: "$category", count: { $sum: 1 } } }])
    .toArray();

export const countActiveByOwner = (ownerId: string) => col().countDocuments({ ownerId, status: "active" });
