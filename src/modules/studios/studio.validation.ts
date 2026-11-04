import { z } from "zod";
import { AMENITY_SLUGS, ACTIVITY_SLUGS, CATEGORY_SLUGS } from "../../constants.js";
import { idParamsSchema } from "../../utils/object-id.js";

// Accept absolute https URLs (imgbb) or site-relative paths for bundled demo images.
const imageRef = z
  .string()
  .max(600)
  .refine((v) => /^https:\/\/\S+$/i.test(v) || /^\/images\/\S+$/.test(v), "Image must be an https URL");

const rule = z.string().trim().min(2).max(200);

// Shape WITHOUT defaults. Zod re-applies .default() inside .partial(), which would silently reset
// images/amenities/rules/status on every PATCH, so defaults are added only for the create schema.
const studioShape = {
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(100),
  category: z.enum(CATEGORY_SLUGS, "Choose a valid category"),
  description: z.string().trim().min(30, "Overview must be at least 30 characters").max(4000),
  hourlyRate: z.coerce.number().positive("Hourly rate must be greater than 0").max(10_000),
  securityDeposit: z.coerce.number().min(0, "Deposit cannot be negative").max(100_000),
  maxCapacity: z.coerce.number().int("Capacity must be a whole number").min(1).max(500),
  location: z.object({
    address: z.string().trim().min(5, "Address is too short").max(200),
    city: z.string().trim().min(2, "City is required").max(80),
    state: z.string().trim().max(80).default(""),
    country: z.string().trim().min(2).max(80).default("Bangladesh"),
  }),
  imageUrl: imageRef,
  images: z.array(imageRef).max(8, "You can add up to 8 gallery images"),
  amenities: z.array(z.enum(AMENITY_SLUGS)).max(AMENITY_SLUGS.length),
  rules: z.array(rule).max(10),
  status: z.enum(["active", "inactive"]),
};

export const createStudioSchema = z.object({
  ...studioShape,
  images: studioShape.images.default([]),
  amenities: studioShape.amenities.default([]),
  rules: studioShape.rules.default([]),
  status: studioShape.status.default("active"),
});

export const updateStudioSchema = z
  .object(studioShape)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");

export type CreateStudioInput = z.infer<typeof createStudioSchema>;
export type UpdateStudioInput = z.infer<typeof updateStudioSchema>;

const isoDate = z.iso.datetime({ offset: true, message: "Use an ISO date-time" });

// Query strings: drop empty values and join repeated keys (?amenities=a&amenities=b) so the UI can send either style.
export const cleanQuery = (value: unknown) => {
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => [k, Array.isArray(v) ? v.join(",") : v] as const)
      .filter(([, v]) => v !== "" && v !== undefined),
  );
};

const csv = z.string().transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean));

export const listStudiosQuerySchema = z.preprocess(
  cleanQuery,
  z
    .object({
      q: z.string().trim().max(80).optional(),
      category: z.enum(CATEGORY_SLUGS).optional(),
      location: z.string().trim().max(80).optional(),
      city: z.string().trim().max(80).optional(),
      minPrice: z.coerce.number().min(0).optional(),
      maxPrice: z.coerce.number().min(0).optional(),
      minCapacity: z.coerce.number().int().min(1).optional(),
      minRating: z.coerce.number().min(0).max(5).optional(),
      amenities: csv.pipe(z.array(z.enum(AMENITY_SLUGS)).max(12)).optional(),
      startAt: isoDate.optional(),
      endAt: isoDate.optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(48).default(12),
      sort: z.enum(["newest", "price_asc", "price_desc", "rating"]).default("newest"),
    })
    .refine((v) => (v.startAt === undefined) === (v.endAt === undefined), "startAt and endAt must be provided together")
    .refine((v) => !v.startAt || !v.endAt || new Date(v.endAt) > new Date(v.startAt), "endAt must be after startAt")
    .refine((v) => v.minPrice === undefined || v.maxPrice === undefined || v.minPrice <= v.maxPrice, "minPrice cannot exceed maxPrice"),
);
export type ListStudiosQuery = z.infer<typeof listStudiosQuerySchema>;

export const matchQuerySchema = z.object({ activity: z.enum(ACTIVITY_SLUGS) });

export const availabilityQuerySchema = z.preprocess(
  cleanQuery,
  z.object({ from: isoDate.optional(), to: isoDate.optional() }),
);

export const studioIdParams = idParamsSchema;
