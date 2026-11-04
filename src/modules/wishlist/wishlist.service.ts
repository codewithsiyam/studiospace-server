import type { AuthUser } from "../../types/auth-user.js";
import { AppError } from "../../utils/app-error.js";
import { toObjectId } from "../../utils/object-id.js";
import * as repo from "./wishlist.repository.js";
import * as studioRepo from "../studios/studio.repository.js";
import { toStudioDto } from "../studios/studio.model.js";

export async function getWishlistIds(user: AuthUser) {
  return (await repo.listWishlist(user.id)).map((w) => w.studioId.toHexString());
}

export async function getWishlist(user: AuthUser) {
  const entries = await repo.listWishlist(user.id);
  const studios = await studioRepo.findStudiosByIds(entries.map((e) => e.studioId));
  const byId = new Map(studios.map((s) => [s._id.toHexString(), s]));
  // Keep "saved" order and silently skip listings that were deleted or switched to inactive.
  return entries.flatMap((e) => {
    const s = byId.get(e.studioId.toHexString());
    return s && s.status === "active" ? [toStudioDto(s)] : [];
  });
}

export async function addStudio(user: AuthUser, studioId: string) {
  const id = toObjectId(studioId);
  const studio = await studioRepo.findStudioById(id);
  if (!studio || studio.status !== "active") throw AppError.notFound("Studio not found.");
  const created = await repo.addToWishlist(user.id, id);
  return { studioId, saved: true, created };
}

export async function removeStudio(user: AuthUser, studioId: string) {
  await repo.removeFromWishlist(user.id, toObjectId(studioId));
  return { studioId, saved: false };
}
