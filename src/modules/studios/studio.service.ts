import { ObjectId } from "mongodb";
import { ACTIVITY_MATCH, CATEGORY_LABELS, CATEGORY_SLUGS, type ActivitySlug } from "../../constants.js";
import type { AuthUser } from "../../types/auth-user.js";
import { AppError } from "../../utils/app-error.js";
import { pageMeta } from "../../utils/api-response.js";
import { toObjectId } from "../../utils/object-id.js";
import * as repo from "./studio.repository.js";
import * as bookingRepo from "../bookings/booking.repository.js";
import { toStudioDto, type StudioDoc } from "./studio.model.js";
import { buildStudioFilter, buildStudioSort } from "./studio.filters.js";
import type { CreateStudioInput, ListStudiosQuery, UpdateStudioInput } from "./studio.validation.js";
import { removeStudioFromAllWishlists } from "../wishlist/wishlist.repository.js";

export async function listStudios(query: ListStudiosQuery) {
  // Availability filter: hide studios that already have a Confirmed booking overlapping the requested window.
  const busy = query.startAt && query.endAt ? await bookingRepo.findBusyStudioIds(new Date(query.startAt), new Date(query.endAt)) : [];
  const filter = buildStudioFilter(query, busy);
  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    repo.findStudios(filter, buildStudioSort(query.sort), skip, query.limit),
    repo.countStudios(filter),
  ]);
  return { items: docs.map((d) => toStudioDto(d)), meta: pageMeta(query.page, query.limit, total) };
}

/** Top-rated first, newest as the tie-breaker. The database applies the limit(6). */
export async function getFeatured() {
  const docs = await repo.findStudios({ status: "active" }, { rating: -1, createdAt: -1, _id: -1 }, 0, 6);
  return docs.map((d) => toStudioDto(d));
}

export async function getCategoryCounts() {
  const rows = await repo.categoryCounts();
  const byCategory = new Map(rows.map((r) => [r._id, r.count]));
  return CATEGORY_SLUGS.map((slug) => ({ slug, label: CATEGORY_LABELS[slug], count: byCategory.get(slug) ?? 0 }));
}

/** Creative Studio Match: maps an activity to categories, then reads real listings for those categories. */
export async function matchByActivity(activity: ActivitySlug) {
  const categories = ACTIVITY_MATCH[activity];
  const counts = await getCategoryCounts();
  const matches = await Promise.all(
    categories.map(async (slug) => {
      const docs = await repo.findStudios({ status: "active", category: slug }, { rating: -1, createdAt: -1 }, 0, 3);
      return { category: slug, label: CATEGORY_LABELS[slug], total: counts.find((c) => c.slug === slug)?.count ?? 0, studios: docs.map((d) => toStudioDto(d)) };
    }),
  );
  return { activity, primaryCategory: categories[0], matches };
}

export async function getStudioDetail(id: string, viewer?: AuthUser) {
  const doc = await repo.findStudioById(toObjectId(id));
  if (!doc) throw AppError.notFound("Studio not found.");
  const isOwner = viewer?.id === doc.ownerId;
  // Inactive listings are only visible to their owner.
  if (doc.status !== "active" && !isOwner) throw AppError.notFound("Studio not found.");
  const activeListings = await repo.countActiveByOwner(doc.ownerId);
  return {
    ...toStudioDto(doc, { includePrivate: isOwner }),
    isOwner,
    host: { id: doc.ownerId, name: doc.ownerName, image: doc.ownerImage, activeListings },
  };
}

export async function getMyListings(user: AuthUser) {
  const docs = await repo.findByOwner(user.id);
  const pending = await bookingRepo.pendingCountsByStudio(user.id);
  return docs.map((d) => ({ ...toStudioDto(d, { includePrivate: true }), pendingRequests: pending.get(d._id.toHexString()) ?? 0 }));
}

export async function createStudio(user: AuthUser, input: CreateStudioInput) {
  const now = new Date();
  const doc = await repo.insertStudio({
    // Owner fields come from the verified session, never from the request body.
    ownerId: user.id,
    ownerName: user.name,
    ownerEmail: user.email,
    ownerImage: user.image,
    ...input,
    rating: 0,
    reviewCount: 0,
    createdAt: now,
    updatedAt: now,
  });
  return toStudioDto(doc, { includePrivate: true });
}

async function loadOwned(user: AuthUser, id: string): Promise<StudioDoc> {
  const doc = await repo.findStudioById(toObjectId(id));
  if (!doc) throw AppError.notFound("Studio not found.");
  if (doc.ownerId !== user.id) throw AppError.forbidden("You can only manage your own studios.");
  return doc;
}

export async function updateStudio(user: AuthUser, id: string, input: UpdateStudioInput) {
  const doc = await loadOwned(user, id);
  const updated = await repo.updateStudioById(doc._id, input as Partial<StudioDoc>);
  if (!updated) throw AppError.notFound("Studio not found.");
  return toStudioDto(updated, { includePrivate: true });
}

export async function deleteStudio(user: AuthUser, id: string) {
  const doc = await loadOwned(user, id);
  // Protect booking history: a studio with live requests or upcoming confirmed sessions cannot disappear underneath guests.
  const open = await bookingRepo.countOpenBookings(doc._id, new Date());
  if (open > 0) {
    throw AppError.conflict(
      `This studio has ${open} pending or upcoming booking${open === 1 ? "" : "s"}. Resolve them first, or set the listing to Inactive to stop new requests.`,
      "STUDIO_HAS_OPEN_BOOKINGS",
    );
  }
  await repo.deleteStudioById(doc._id);
  await removeStudioFromAllWishlists(doc._id);
  // Past bookings keep their own studio snapshot (title, image, city), so history stays readable.
}

export { ObjectId };
