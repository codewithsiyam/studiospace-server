# StudioSpace API

Express + MongoDB + Better Auth backend for **StudioSpace**, a peer-to-peer marketplace for creative studios
(photo studios, film & sound stages, podcast lounges, music suites, art workshops).

> Assignment: Programming Hero AI-Driven Full Stack Web Engineering, Batch 14, B14-A8-Cat_Harry.
> This repository is the **server**. The Next.js client lives in a separate repository (`studiospace-client`).

## Tech stack

Node.js 20+, Express 5, TypeScript, MongoDB (Atlas), Better Auth (MongoDB adapter, Google OAuth), Zod,
Helmet, CORS, express-rate-limit, Multer (memory storage), Pino, Vitest + Supertest.

## Project layout

```
src/
  config/        env (validated with Zod), database, cors, logger, upload
  auth/          Better Auth instance + session resolver
  middlewares/   authenticate, validate-request, error-handler, rate-limit, not-found
  modules/       studios | bookings | reviews | wishlist | uploads | dashboard
                 (routes -> controller -> service -> repository, validation next to each module)
  utils/         AppError, API response helpers, pricing, overlap helpers, per-studio lock
  scripts/       create-indexes.ts, seed.ts
  tests/         Vitest suites
docs/            ACCEPTANCE_MATRIX.md
COMMIT_PLAN.md   suggested commit sequence for this repo
```

## Local setup

```bash
npm install
cp .env.example .env     # then fill in the values below
npm run dev              # http://localhost:5000
npm run seed             # demo accounts + 13 listings across all categories
npm test                 # 57 tests, no database required
npm run build && npm start
```

### MongoDB Atlas

1. Create a free cluster, add a database user, and allow your IP (Render free instances have no fixed IP, so use `0.0.0.0/0` for the demo).
2. Copy the connection string into `MONGODB_URI`. Indexes are created automatically on server start (`npm run indexes` runs them manually).

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `MONGODB_URI`, `DB_NAME` | yes | MongoDB connection |
| `BETTER_AUTH_SECRET` | yes | 32+ random characters (`openssl rand -base64 32`). Signs sessions |
| `BETTER_AUTH_URL` | yes | The **public origin the browser uses for `/api/auth/*`**: the Next.js site (see "Deployment") |
| `CLIENT_URL` | yes | Allowed browser origin(s), comma separated. Used for CORS and Better Auth `trustedOrigins` |
| `CROSS_SITE_COOKIES` | no | `true` only if browsers call this API directly from another site (`SameSite=None; Secure`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | for Google login | OAuth credentials |
| `IMGBB_API_KEY` | for uploads | Stays on the server, never `NEXT_PUBLIC_*` |

No secrets are committed. `.env` is git-ignored.

## API overview

All responses: `{ success: true, data, meta? }` or `{ success: false, code, message, errors? }`.
Status codes used: 200, 201, 400 (validation), 401, 403, 404, 409 (conflict), 429, 500, 502/503 (image provider).

| Method | Path | Auth | Notes |
|---|---|---|---|
| `*` | `/api/auth/*` | | Better Auth (sign-up, sign-in, Google OAuth, sign-out, session) |
| GET | `/api/health` | | `?deep=1` also pings MongoDB |
| GET | `/api/studios` | | Server-side filtering/sorting/pagination: `q, category, location, city, minPrice, maxPrice, minCapacity, minRating, amenities, startAt, endAt, page, limit, sort` |
| GET | `/api/studios/featured` | | Up to 6, top rated then newest, `limit(6)` in the database query |
| GET | `/api/studios/categories` | | Category slugs with live listing counts |
| GET | `/api/studios/match?activity=` | | Creative Studio Match: `photography, filming, podcasting, music-recording, workshop` |
| GET | `/api/studios/my-listings` | yes | Only the caller's listings, with pending request counts |
| GET | `/api/studios/:id` | optional | Inactive listings visible only to the owner |
| GET | `/api/studios/:id/availability` | | Confirmed time ranges only (no guest data) |
| POST | `/api/studios` | **yes** | Owner fields come from the session, never the body |
| PATCH / PUT | `/api/studios/:id` | **yes** | Owner only (403 otherwise) |
| DELETE | `/api/studios/:id` | **yes** | Owner only; 409 while pending or upcoming bookings exist |
| GET / POST | `/api/studios/:id/reviews` | POST yes | Review only after your own Completed booking, one per booking |
| POST | `/api/bookings` | **yes** | Creates `Pending`; price computed on the server; 409 on overlap with a Confirmed booking |
| GET | `/api/bookings/my-bookings` | yes | `?status=&page=&limit=` |
| GET | `/api/bookings/host-requests` | yes | Requests for the caller's studios |
| GET | `/api/bookings/:id` | yes | Guest or host only |
| PATCH | `/api/bookings/:id/cancel` | yes | Guest cancels own **Pending** booking |
| PATCH | `/api/bookings/:id/status` | yes | Host only: `Confirmed`, `Cancelled` (decline/cancel), `Completed` |
| GET / POST / DELETE | `/api/wishlist`, `/api/wishlist/ids`, `/api/wishlist/:studioId` | yes | Unique index prevents duplicates |
| POST | `/api/uploads/image` | yes | multipart field `image`, JPG/PNG/WebP, max 5 MB, forwarded to imgbb |
| GET | `/api/dashboard/summary` | yes | Host + guest statistics and recent activity from real records |

## Authentication and security (Challenge 1)

Better Auth's session cookie is **not** a JWT by default, so this is exactly what the project does:

| Cookie | Content | Lifetime | Flags |
|---|---|---|---|
| `studiospace.session_token` | Opaque, signed session id. The session itself lives in MongoDB | 7 days (refreshed daily) | HttpOnly, Secure in production, SameSite=Lax |
| `studiospace.session_data` | A **JWT (HS256)** produced by Better Auth's documented `session.cookieCache` with `strategy: "jwt"`: a short-lived signed copy of the session | 5 minutes | HttpOnly, Secure in production, SameSite=Lax |

(In production Better Auth may add a `__Secure-` prefix to the names.)

- **How Express validates a request:** `authenticate` calls `auth.api.getSession()` with the request headers. Better Auth verifies the cookie signature and expiry, serves the cached JWT when it is fresh, and otherwise reads the session from MongoDB. No session means `AppError.unauthorized()` and an HTTP **401**.
- **Persistence after refresh:** cookies are HttpOnly and sent automatically. The client never reads or stores tokens; there is no `localStorage` token.
- **No second auth system:** there is no separate hand-rolled JWT. The JWT is Better Auth's own cookie-cache format. The Better Auth `jwt()` plugin (JWKS/asymmetric keys) is deliberately not used, because the assignment does not need third-party verification.
- **Trade-off, stated plainly:** with the cookie cache on, a revoked session can remain valid for up to 5 minutes on that browser. Sign-out clears the cookies in the same response.
- **Never trusting the browser:** `ownerId`, `ownerEmail`, `ownerName`, `guestId`, `rating`, prices and statuses are all derived on the server. Zod strips unknown fields.
- **Authorization on every mutation:** studio update/delete require `studio.ownerId === session.user.id`; only the booking's host may confirm/decline/complete; only the booking's guest may cancel (and only while Pending).
- Also: Helmet, strict CORS with credentials, rate limits (general, bookings, uploads), generic 500 messages in production, server-side password policy (6+ chars, upper and lower case) enforced through a Better Auth hook.

## Double-booking prevention (Challenge 2)

- **On request:** overlap query against `Confirmed` bookings of the same studio: `startAt < requested.endAt AND endAt > requested.startAt`. A hit returns **409** `BOOKING_CONFLICT` and nothing is stored. Back-to-back bookings (touching edges) are allowed.
- **On confirmation:** the host's confirm action re-runs the same check (excluding the booking itself) inside a **per-studio lock**, then flips `Pending -> Confirmed` with an atomic compare-and-set (`findOneAndUpdate` with `status: "Pending"` in the filter).
- **Concurrency, honestly:** the lock is a MongoDB document claimed with an atomic upsert (works on Atlas and standalone, across several Node instances, with a 10 s expiry and a TTL index). It prevents two simultaneous confirmations for one studio from both passing the check. It is application-level mutual exclusion, not a database constraint: if a process stalled longer than the lock expiry, the guarantee would weaken. A stricter design would use multi-document transactions with a studio-level write conflict, or pre-allocated time slots with a unique index. The lock logic is unit-tested against an in-memory stand-in; it has **not** been load-tested against a live MongoDB cluster.
- Pending requests do not block the calendar (assignment rule); the host decides.

## Data model

Collections: Better Auth (`user`, `session`, `account`, `verification`), plus `studios`, `bookings`, `reviews`, `wishlists`, `locks`.
Dates are stored as UTC `Date`; bookings keep an IANA `timeZone` string for display. Bookings snapshot studio title/image/city so history survives listing deletion.
Indexes (see `src/scripts/create-indexes.ts`) match the real query patterns: public newest/category/top-rated/price, owner listings, booking overlap, guest and host booking lists, one review per booking, one favorite per user+studio.

## Seed data

`npm run seed` creates three demo accounts (password `Studio123`, demo only), 13 listings (all 5 categories plus one Inactive listing), 9 bookings in every status, and 7 reviews flagged `isDemo: true` (the client must label them as demonstration content). Image paths are `/images/studios/<slug>-N.jpg` and are served by the client's `public/` folder.

| Account | Use it to test |
|---|---|
| `examiner@studiospace.demo` | Both roles: owns 3 listings, has bookings in every status, one Completed booking you can review |
| `host@studiospace.demo` | Host with pending requests |
| `guest@studiospace.demo` | Guest sending requests to the examiner's studios |

## Deployment (Render + Vercel + Atlas)

1. **Render** (Web Service): build `npm ci && npm run build`, start `npm start`, health check `/api/health`. Add the env vars above. Free instances sleep, so the first request after idle is slow.
2. **Cookies across Vercel and Render:** the two default hostnames are different registrable domains, so a cookie set by Render would not be first-party for the Vercel site. Recommended setup: the Next.js app proxies `/api/*` to Render using `rewrites` in `next.config.ts`, so the browser only ever talks to the Vercel origin.
   - `BETTER_AUTH_URL` = your Vercel URL (e.g. `https://studiospace.vercel.app`)
   - `CLIENT_URL` = the same Vercel URL
   - Google Cloud Console: authorized redirect URI `https://<your-vercel-domain>/api/auth/callback/google` (and `http://localhost:3000/api/auth/callback/google` for local work)
   - Keep `CROSS_SITE_COOKIES=false`.
3. This proxy design follows Better Auth's and Next.js' documented behavior but **must be confirmed in a real browser on the deployed URLs** (login, reload a private page, logout). It has not been deployed or tested yet.

## What has been verified

- `tsc` type-check and build pass; **57 automated tests pass** (validation, filters, pricing, overlap rule, booking service rules with mocked repositories, lock serialisation, and HTTP-level 401/400/404/CORS checks through the real Express app).
- The real Better Auth instance boots with the JWT cookie-cache config; `/api/auth/ok` responds and a weak password is rejected by the server hook.
- **Not yet verified:** anything that needs a live MongoDB, Google OAuth, imgbb, or a deployed URL (registration/login end to end, seeding, real overlap queries, uploads, production cookies).

## Troubleshooting: "Studios are taking a moment to load" on the homepage

That message means the Next.js server could not get a good answer from this API. Check in this order:

1. **Is MongoDB running?** Without it the API refuses to start and prints `Cannot connect to MongoDB at ...` after about 8 seconds. Start `mongod`, or use a MongoDB Atlas string in `MONGODB_URI` (and allow your IP under Atlas Network Access).
2. **Is the API running?** `npm run dev` in this folder must print `StudioSpace API listening on :5000`. Test: open `http://127.0.0.1:5000/api/health?deep=1`, it should say `"database":"up"`.
3. **Is there data?** Run `npm run seed` once. Then `http://127.0.0.1:5000/api/studios/featured` returns 6 studios.
4. **Does the client point to it?** In `studiospace-client`, `API_URL` must be this API's address (default `http://127.0.0.1:5000`). `npm run check:api` in the client folder tests all of the above in one go.
5. **Rate limit:** older builds allowed only 600 requests per 15 minutes per IP and also counted server-side page renders, so heavy refreshing during development could trigger `RATE_LIMITED`. The limits are now generous in production and effectively off in development.

Port 5000 is used by AirPlay on recent macOS. If you see `403` or `EADDRINUSE`, set `PORT=5001` here and `API_URL=http://127.0.0.1:5001` in the client.

## Git history

`make-commits.sh` creates the 12 commits in logical steps with your own identity (`git config user.name` and `user.email` must be set). Then create the empty GitHub repository `codewithsiyam/studiospace-server` and run `git push -u origin main`. Never force-push over an existing repository.

## Troubleshooting: `querySrv ECONNREFUSED _mongodb._tcp.<cluster>.mongodb.net`

**What it means.** A `mongodb+srv://` string needs two DNS queries (SRV and TXT). The MongoDB driver does not ask Windows for them: it asks the DNS servers that Node itself lists (`require("dns").getServers()`), directly over UDP. If that list is only `127.0.0.1` and nothing answers DNS there, you get exactly this error. `nslookup`, browsers and `Test-NetConnection` keep working because they use the operating-system resolver, which has other servers.

**Diagnose.** `npm run db:check` prints the DNS servers Node uses, the SRV/TXT result, a TCP test and a real connect + ping, and never prints your password.

**Fix the cause.** A loopback DNS entry is set by something on your PC: a VPN or WARP client, a DNS filter or proxy (AdGuard, Acrylic, dnscrypt), Docker Desktop, WSL or a Hyper-V virtual adapter. Find it with
`Get-DnsClientServerAddress -AddressFamily IPv4 | Where-Object ServerAddresses -contains '127.0.0.1'`, reset that adapter's DNS to automatic (or stop that tool), and open a new terminal.

**Or avoid SRV.** In Atlas: Connect > Drivers > choose "Node.js 2.2.12 or later" and put that standard `mongodb://host1,host2,host3/...` string in `MONGODB_URI`. It needs no SRV/TXT lookup. This is also fine for production.

The server deliberately does not call `dns.setServers()` with public DNS addresses: that would hide a broken network setup, ignore company or VPN DNS rules, and behave differently on every machine.

Other messages: `bad auth` means wrong database user or password (URL-encode special characters); `Server selection timed out` against Atlas usually means your IP is not in Network Access (use `0.0.0.0/0` for Render).
