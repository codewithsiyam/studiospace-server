import type { Filter, ObjectId, Sort } from "mongodb";
import type { StudioDoc } from "./studio.model.js";
import type { ListStudiosQuery } from "./studio.validation.js";

export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Pure function: turns validated query params into a MongoDB filter. Only active listings are ever public. */
export function buildStudioFilter(query: ListStudiosQuery, excludeIds: ObjectId[] = []): Filter<StudioDoc> {
  const filter: Filter<StudioDoc> = { status: "active" };
  const and: Filter<StudioDoc>[] = [];

  if (query.category) filter.category = query.category;
  if (query.city) filter["location.city"] = { $regex: `^${escapeRegex(query.city)}$`, $options: "i" };
  if (query.minCapacity !== undefined) filter.maxCapacity = { $gte: query.minCapacity };
  if (query.minRating !== undefined && query.minRating > 0) filter.rating = { $gte: query.minRating };

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.hourlyRate = {
      ...(query.minPrice !== undefined ? { $gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}),
    };
  }
  if (query.amenities?.length) filter.amenities = { $all: query.amenities };

  if (query.location) {
    const rx = { $regex: escapeRegex(query.location), $options: "i" };
    and.push({ $or: [{ "location.city": rx }, { "location.address": rx }, { "location.state": rx }] });
  }
  if (query.q) {
    const rx = { $regex: escapeRegex(query.q), $options: "i" };
    and.push({ $or: [{ title: rx }, { description: rx }, { "location.city": rx }, { "location.address": rx }] });
  }
  if (and.length) filter.$and = and;
  if (excludeIds.length) filter._id = { $nin: excludeIds };
  return filter;
}

export function buildStudioSort(sort: ListStudiosQuery["sort"]): Sort {
  switch (sort) {
    case "price_asc":
      return { hourlyRate: 1, _id: 1 };
    case "price_desc":
      return { hourlyRate: -1, _id: 1 };
    case "rating":
      return { rating: -1, reviewCount: -1, _id: 1 };
    default:
      return { createdAt: -1, _id: -1 };
  }
}
