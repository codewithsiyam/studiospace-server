import { db } from "../config/database.js";

/** Idempotent. Each index maps to a real query pattern (listed in the comments). */
export async function ensureIndexes() {
  const studios = db.collection("studios");
  await Promise.all([
    studios.createIndex({ status: 1, createdAt: -1 }, { name: "public_newest" }), // /studios newest, featured fallback
    studios.createIndex({ status: 1, category: 1, createdAt: -1 }, { name: "public_category_newest" }), // category pages
    studios.createIndex({ status: 1, rating: -1, reviewCount: -1 }, { name: "public_top_rated" }), // featured, sort=rating
    studios.createIndex({ status: 1, hourlyRate: 1 }, { name: "public_price" }), // price sort + range
    studios.createIndex({ ownerId: 1, createdAt: -1 }, { name: "owner_listings" }), // my-listings, dashboard
  ]);

  const bookings = db.collection("bookings");
  await Promise.all([
    bookings.createIndex({ studioId: 1, status: 1, startAt: 1, endAt: 1 }, { name: "overlap_check" }), // double-booking check
    bookings.createIndex({ status: 1, startAt: 1, endAt: 1 }, { name: "busy_studios_by_window" }), // availability filter on /studios
    bookings.createIndex({ guestId: 1, createdAt: -1 }, { name: "guest_bookings" }), // my-bookings
    bookings.createIndex({ ownerId: 1, status: 1, createdAt: -1 }, { name: "host_requests" }), // host-requests, pending counts
  ]);

  await Promise.all([
    db.collection("reviews").createIndex({ studioId: 1, createdAt: -1 }, { name: "studio_reviews" }),
    // One review per booking. Partial so demo reviews (bookingId = null) are not constrained.
    db.collection("reviews").createIndex({ bookingId: 1 }, { name: "one_review_per_booking", unique: true, partialFilterExpression: { bookingId: { $type: "objectId" } } }),
    db.collection("wishlists").createIndex({ userId: 1, studioId: 1 }, { name: "unique_favorite", unique: true }),
    db.collection("wishlists").createIndex({ userId: 1, createdAt: -1 }, { name: "user_wishlist" }),
    db.collection("newsletter_subscribers").createIndex({ email: 1 }, { name: "unique_subscriber", unique: true }),
    db.collection("locks").createIndex({ expiresAt: 1 }, { name: "lock_ttl", expireAfterSeconds: 60 }),
  ]);
}

// Allow `npm run indexes`
if (process.argv[1]?.endsWith("create-indexes.ts") || process.argv[1]?.endsWith("create-indexes.js")) {
  const { connectDatabase, closeDatabase } = await import("../config/database.js");
  await connectDatabase();
  await ensureIndexes();
  console.log("Indexes ensured.");
  await closeDatabase();
}
