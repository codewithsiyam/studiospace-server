import { describe, expect, it } from "vitest";
import { ObjectId } from "mongodb";
import { buildStudioFilter, buildStudioSort, escapeRegex } from "../modules/studios/studio.filters.js";
import { createStudioSchema, listStudiosQuerySchema, updateStudioSchema, type ListStudiosQuery } from "../modules/studios/studio.validation.js";
import { validatePasswordRules } from "../auth/auth.js";
import { calculatePricing } from "../utils/pricing.js";
import { intervalsOverlap } from "../utils/date-time.js";

const parseQuery = (q: Record<string, unknown>) => listStudiosQuerySchema.parse(q) as ListStudiosQuery;

const validStudio = {
  title: "Whitebox Cyclorama Studio",
  category: "photo-studio",
  description: "A bright cyclorama studio with natural light, a lighting kit and an easy load-in for shoots.",
  hourlyRate: 42,
  securityDeposit: 100,
  maxCapacity: 12,
  location: { address: "House 12, Road 5, Gulshan 2", city: "Dhaka" },
  imageUrl: "https://i.ibb.co/abc/studio.jpg",
};

describe("pricing", () => {
  it("calculates subtotal and estimated total on the server, deposit kept separate", () => {
    const p = calculatePricing(new Date("2030-01-01T04:00:00Z"), new Date("2030-01-01T07:30:00Z"), 40, 100);
    expect(p.durationHours).toBe(3.5);
    expect(p.rentalSubtotal).toBe(140);
    expect(p.securityDeposit).toBe(100);
    expect(p.estimatedTotal).toBe(240);
  });
});

describe("overlap rule (existing.start < req.end AND existing.end > req.start)", () => {
  const d = (h: number) => new Date(Date.UTC(2030, 0, 1, h));
  it("detects partial, containing and contained overlaps", () => {
    expect(intervalsOverlap(d(10), d(12), d(11), d(13))).toBe(true);
    expect(intervalsOverlap(d(10), d(14), d(11), d(12))).toBe(true);
    expect(intervalsOverlap(d(11), d(12), d(10), d(14))).toBe(true);
  });
  it("allows back-to-back bookings (touching edges)", () => {
    expect(intervalsOverlap(d(10), d(12), d(12), d(14))).toBe(false);
    expect(intervalsOverlap(d(12), d(14), d(10), d(12))).toBe(false);
  });
});

describe("studio validation", () => {
  it("accepts a valid studio and applies defaults", () => {
    const parsed = createStudioSchema.parse(validStudio);
    expect(parsed.status).toBe("active");
    expect(parsed.images).toEqual([]);
    expect(parsed.location.country).toBe("Bangladesh");
  });
  it("never lets the browser set owner identity or rating", () => {
    const parsed = createStudioSchema.parse({ ...validStudio, ownerId: "attacker", ownerEmail: "x@y.z", rating: 5, reviewCount: 999 });
    expect(parsed).not.toHaveProperty("ownerId");
    expect(parsed).not.toHaveProperty("ownerEmail");
    expect(parsed).not.toHaveProperty("rating");
    expect(parsed).not.toHaveProperty("reviewCount");
  });
  it("rejects bad input", () => {
    expect(createStudioSchema.safeParse({ ...validStudio, hourlyRate: 0 }).success).toBe(false);
    expect(createStudioSchema.safeParse({ ...validStudio, category: "castle" }).success).toBe(false);
    expect(createStudioSchema.safeParse({ ...validStudio, imageUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(createStudioSchema.safeParse({ ...validStudio, description: "too short" }).success).toBe(false);
  });
  it("rejects an empty PATCH body", () => {
    expect(updateStudioSchema.safeParse({}).success).toBe(false);
    expect(updateStudioSchema.safeParse({ status: "inactive" }).success).toBe(true);
  });
  it("PATCH only contains the fields that were sent (no defaults leak in and wipe data)", () => {
    expect(updateStudioSchema.parse({ title: "New title here" })).toEqual({ title: "New title here" });
    expect(updateStudioSchema.parse({ hourlyRate: "55" })).toEqual({ hourlyRate: 55 });
  });
});

describe("explore query", () => {
  it("applies defaults and ignores empty params", () => {
    const q = parseQuery({ category: "", q: "" });
    expect(q).toMatchObject({ page: 1, limit: 12, sort: "newest" });
    expect(q.category).toBeUndefined();
  });
  it("parses comma separated and repeated amenities", () => {
    expect(parseQuery({ amenities: "wifi,parking" }).amenities).toEqual(["wifi", "parking"]);
    expect(parseQuery({ amenities: ["wifi", "parking"] }).amenities).toEqual(["wifi", "parking"]);
  });
  it("rejects invalid values", () => {
    expect(listStudiosQuerySchema.safeParse({ category: "nope" }).success).toBe(false);
    expect(listStudiosQuerySchema.safeParse({ limit: "9999" }).success).toBe(false);
    expect(listStudiosQuerySchema.safeParse({ minPrice: "50", maxPrice: "10" }).success).toBe(false);
    expect(listStudiosQuerySchema.safeParse({ startAt: "2030-01-01T10:00:00Z" }).success).toBe(false);
  });
  it("builds a database filter: active only, escaped regex, $all amenities, availability exclusion", () => {
    const busy = [new ObjectId()];
    const f = buildStudioFilter(parseQuery({ category: "music-suite", minPrice: "20", maxPrice: "60", minCapacity: "4", minRating: "4", amenities: "wifi", q: "a.b(", location: "Gulshan" }), busy);
    expect(f.status).toBe("active");
    expect(f.category).toBe("music-suite");
    expect(f.hourlyRate).toEqual({ $gte: 20, $lte: 60 });
    expect(f.maxCapacity).toEqual({ $gte: 4 });
    expect(f.rating).toEqual({ $gte: 4 });
    expect(f.amenities).toEqual({ $all: ["wifi"] });
    expect(f._id).toEqual({ $nin: busy });
    expect(JSON.stringify(f.$and)).toContain("a\\\\.b\\\\(");
    expect(escapeRegex("a.b(")).toBe("a\\.b\\(");
  });
  it("maps sort options", () => {
    expect(buildStudioSort("price_asc")).toEqual({ hourlyRate: 1, _id: 1 });
    expect(buildStudioSort("rating")).toMatchObject({ rating: -1 });
  });
});

describe("server-side password policy", () => {
  it("enforces length, uppercase and lowercase", () => {
    expect(validatePasswordRules("Ab1")).toMatch(/6 characters/);
    expect(validatePasswordRules("abcdefg")).toMatch(/uppercase/);
    expect(validatePasswordRules("ABCDEFG")).toMatch(/lowercase/);
    expect(validatePasswordRules("Abcdef")).toBeNull();
  });
});
