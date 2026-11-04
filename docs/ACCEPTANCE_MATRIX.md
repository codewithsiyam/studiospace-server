# Requirement-to-implementation acceptance matrix (server side)

Status legend: **Auto** = covered by an automated test that passes; **Manual** = needs a live database / browser / deployment and is still to be run; **Client** = belongs to the Next.js client phase (not built yet).

| # | Requirement | Implementation | Test | Status |
|---|---|---|---|---|
| 1 | Better Auth + MongoDB adapter, Google provider | `src/auth/auth.ts` | `/api/auth/ok` smoke test; Google login: sign in via client | Auto (boot) / Manual (Google) |
| 2 | Password: 6+ chars, upper + lower case, enforced server-side | `validatePasswordRules` + Better Auth `before` hook | `studio.test.ts` password policy; smoke test (weak password -> 400) | Auto |
| 3 | After register go to Login (no auto sign-in), no email verification | `autoSignIn: false`, `requireEmailVerification: false` | Register then login via client | Manual / Client |
| 4 | JWT in HTTPOnly cookies, 401 on unauthorized (POST /api/studios, DELETE /api/studios/:id, POST /api/bookings + all private routes) | `cookieCache.strategy = "jwt"`, `authenticate` middleware, `defaultCookieAttributes` | `auth.test.ts`: 17 protected routes return 401 | Auto (401) / Manual (cookie flags in browser) |
| 5 | Never trust browser identity | Owner/guest fields from session; Zod strips unknown keys | `studio.test.ts` "never lets the browser set owner identity" | Auto |
| 6 | Add studio (all fields), saved in MongoDB, owner name/email read-only | `POST /api/studios`, `studio.service.createStudio` | Validation tests; create via client | Auto (validation) / Manual (DB) |
| 7 | Explore: backend filtering, sorting, pagination, query params | `GET /api/studios`, `studio.filters.ts` | `studio.test.ts` explore query + filter builder | Auto |
| 8 | Featured: up to 6 from DB with `.limit(6)` | `getFeatured` -> `findStudios(..., 0, 6)` | Manual: seeded DB returns 6 | Manual |
| 9 | Category links `/studios?category=<slug>` | `CATEGORY_SLUGS`, `GET /api/studios/categories` | Query validation test | Auto / Client |
| 10 | Studio details: gallery, amenities, host, reviews | `GET /api/studios/:id`, `/reviews` | Manual / Client | Manual |
| 11 | My listings only for the owner | `GET /api/studios/my-listings` (`ownerId` from session) | 401 test; Manual with two accounts | Auto / Manual |
| 12 | Update with ownership check | `PATCH/PUT /api/studios/:id` -> `loadOwned` | PATCH keeps untouched fields test; 403 Manual | Auto / Manual |
| 13 | Delete with ownership check, protect booking history | `deleteStudio` (409 when open bookings; bookings snapshot studio data) | Manual with seeded data | Manual |
| 14 | Booking saved as Pending, price from server, validations (future start, end after start, capacity, active studio, not own studio) | `booking.service.createBooking`, `booking.validation.ts` | `booking.test.ts` (creation + 5 rejection cases + validation cases) | Auto |
| 15 | **Double booking**: 409 against Confirmed overlap | `findConfirmedOverlap` | `booking.test.ts` conflict case; `studio.test.ts` overlap rule | Auto (logic) / Manual (real DB query) |
| 16 | Re-check on host confirmation, concurrency-safe as far as architecture allows | `updateStatusAsHost` + `withLock` + atomic transition | `booking.test.ts` confirm cases; `lock.test.ts` serialisation | Auto (logic) / Manual |
| 17 | Host confirm / decline / complete, actor recorded | `PATCH /api/bookings/:id/status`, `statusHistory` | `booking.test.ts` host cases | Auto |
| 18 | Guest cancels only own Pending booking | `PATCH /api/bookings/:id/cancel` | `booking.test.ts` cancellation | Auto |
| 19 | Active / Inactive listings; inactive cannot be booked or seen publicly | `status` field, `buildStudioFilter`, `getStudioDetail` | `booking.test.ts` inactive; filter test | Auto |
| 20 | Availability calendar data from real confirmed bookings | `GET /api/studios/:id/availability` | Manual (needs DB) | Manual |
| 21 | Transparent pricing (rate, duration, subtotal, deposit, total) | `utils/pricing.ts`; booking document fields | `studio.test.ts` pricing; booking creation test | Auto |
| 22 | Creative Studio Match from real data | `GET /api/studios/match` | Manual (needs DB) | Manual |
| 23 | Host command center statistics from DB | `GET /api/dashboard/summary` | Manual (needs DB) | Manual |
| 24 | Reviews only after a completed booking; demo content labelled | `review.service.ts`, `isDemo` flag | Manual with seeded Completed booking | Manual |
| 25 | Wishlist, no duplicates | `wishlist.*`, unique index | Manual | Manual |
| 26 | Image upload through server, key hidden, type/size checks | `upload.*`, `config/upload.ts` | 401 test; real upload Manual (needs imgbb key) | Auto (401) / Manual |
| 27 | Consistent JSON errors, no stack traces in production | `error-handler.ts` | `auth.test.ts` 400/404 cases | Auto |
| 28 | Separate deployable repos, README, env example | `README.md`, `.env.example` | Deploy check | Manual |
| 29 | Seed data across all categories + examiner account | `src/scripts/seed.ts` | Run `npm run seed` against Atlas | Manual |
| 30 | Light/dark theme, hero slider, navbar, footer, loading/404/empty states, forms, dashboard UI, PDF invoice | n/a for server | n/a | **Client** |
