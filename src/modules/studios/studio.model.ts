import type { ObjectId } from "mongodb";
import type { CategorySlug } from "../../constants.js";

export type StudioStatus = "active" | "inactive";

export interface StudioDoc {
  _id: ObjectId;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerImage: string | null;

  title: string;
  category: CategorySlug;
  description: string;

  hourlyRate: number; // USD
  securityDeposit: number; // USD, shown separately from rental cost
  maxCapacity: number;

  location: { address: string; city: string; state: string; country: string };

  imageUrl: string;
  images: string[];

  amenities: string[];
  rules: string[];

  // Denormalised from the reviews collection so listings can be sorted/filtered by rating efficiently.
  rating: number;
  reviewCount: number;

  status: StudioStatus;
  isSeed?: boolean;

  createdAt: Date;
  updatedAt: Date;
}

export function toStudioDto(doc: StudioDoc, options: { includePrivate?: boolean } = {}) {
  const { _id, ownerEmail, isSeed: _isSeed, ...rest } = doc;
  return {
    id: _id.toHexString(),
    ...rest,
    ...(options.includePrivate ? { ownerEmail } : {}),
  };
}
export type StudioDto = ReturnType<typeof toStudioDto>;
