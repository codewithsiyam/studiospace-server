/**
 * Live end-to-end check against a RUNNING API + seeded database (npm run seed, npm run dev).
 * Exercises the security and double-booking rules through real HTTP, real cookies and real MongoDB.
 *   API_URL=http://localhost:5000 npm run e2e
 */
const BASE = process.env.API_URL ?? "http://localhost:5000";
const ORIGIN = process.env.CLIENT_ORIGIN ?? "http://localhost:3000";
const PASSWORD = "Studio123";

type Json = { success?: boolean; data?: any; message?: string; code?: string; meta?: any };
const results: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function call(method: string, path: string, opts: { cookie?: string; body?: unknown } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, ...(opts.cookie ? { cookie: opts.cookie } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const json = (await res.json().catch(() => ({}))) as Json;
  return { status: res.status, json, headers: res.headers };
}

async function login(email: string) {
  const res = await call("POST", "/api/auth/sign-in/email", { body: { email, password: PASSWORD } });
  const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  if (res.status !== 200 || !cookies) throw new Error(`Login failed for ${email}: ${res.status}`);
  return cookies;
}

const hoursFromNow = (days: number, hour: number, plusHours = 0) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour + plusHours, 0, 0, 0);
  return d.toISOString();
};

async function main() {
  const [host, guest, examiner] = await Promise.all([login("host@studiospace.demo"), login("guest@studiospace.demo"), login("examiner@studiospace.demo")]);

  // A studio owned by the host account
  const mine = await call("GET", "/api/studios/my-listings", { cookie: host });
  const studio = (mine.json.data as any[]).find((s) => s.status === "active");
  if (!studio) throw new Error("Seed data missing: host has no active listing");
  const studioId: string = studio.id;
  const day = 30 + Math.floor(Math.random() * 60); // far enough away to avoid seeded bookings
  const book = (cookie: string, startH: number, endH: number) =>
    call("POST", "/api/bookings", { cookie, body: { studioId, startAt: hoursFromNow(day, startH), endAt: hoursFromNow(day, endH), timeZone: "UTC", attendees: 1, purpose: "E2E booking check" } });

  // --- Challenge 1: authentication ---
  check("POST /api/studios without cookie -> 401", (await call("POST", "/api/studios", { body: {} })).status === 401);
  check("DELETE /api/studios/:id without cookie -> 401", (await call("DELETE", `/api/studios/${studioId}`)).status === 401);
  check("POST /api/bookings without cookie -> 401", (await call("POST", "/api/bookings", { body: {} })).status === 401);
  check("Tampered session cookie -> 401", (await call("GET", "/api/bookings/my-bookings", { cookie: "studiospace.session_token=forged.value; studiospace.session_data=eyJhbGciOiJIUzI1NiJ9.e30.x" })).status === 401);
  check("Guest cannot delete someone else's studio -> 403", (await call("DELETE", `/api/studios/${studioId}`, { cookie: guest })).status === 403);
  check("Guest cannot edit someone else's studio -> 403", (await call("PATCH", `/api/studios/${studioId}`, { cookie: guest, body: { title: "Hacked title" } })).status === 403);
  check("Host cannot book their own studio -> 4xx", (await book(host, 10, 12)).status >= 400);

  // --- Booking lifecycle + Challenge 2 ---
  const first = await book(guest, 10, 12);
  check("Guest creates booking -> 201 Pending", first.status === 201 && first.json.data?.status === "Pending", `status ${first.status}`);
  const firstId: string = first.json.data?.id;
  check("Server computes price from studio rate", first.json.data?.rentalSubtotal === studio.hourlyRate * 2, `subtotal ${first.json.data?.rentalSubtotal}`);
  check("Guest cannot confirm their own booking -> 403", (await call("PATCH", `/api/bookings/${firstId}/status`, { cookie: guest, body: { status: "Confirmed" } })).status === 403);
  const confirm = await call("PATCH", `/api/bookings/${firstId}/status`, { cookie: host, body: { status: "Confirmed" } });
  check("Host confirms -> 200 Confirmed", confirm.status === 200 && confirm.json.data?.status === "Confirmed", `status ${confirm.status}`);

  const overlap = await book(examiner, 11, 13);
  check("Overlapping request against Confirmed slot -> 409", overlap.status === 409, `status ${overlap.status}: ${overlap.json.message}`);
  const adjacent = await book(examiner, 12, 14);
  check("Back-to-back slot (touching end/start) is allowed -> 201", adjacent.status === 201, `status ${adjacent.status}`);

  const avail = await call("GET", `/api/studios/${studioId}/availability?from=${encodeURIComponent(hoursFromNow(day, 0))}&to=${encodeURIComponent(hoursFromNow(day + 1, 0))}`);
  check("Availability lists the confirmed slot without guest details", avail.json.data?.slots?.length === 1 && !("guestId" in (avail.json.data.slots[0] ?? {})));

  // --- Concurrent confirmation race ---
  const a = await book(guest, 16, 18);
  const b = await book(examiner, 17, 19);
  check("Two overlapping Pending requests can coexist", a.status === 201 && b.status === 201, `${a.status}/${b.status}`);
  const [r1, r2] = await Promise.all([
    call("PATCH", `/api/bookings/${a.json.data.id}/status`, { cookie: host, body: { status: "Confirmed" } }),
    call("PATCH", `/api/bookings/${b.json.data.id}/status`, { cookie: host, body: { status: "Confirmed" } }),
  ]);
  const codes = [r1.status, r2.status].sort();
  check("Concurrent confirmations: exactly one 200 and one 409", codes[0] === 200 && codes[1] === 409, `got ${codes.join(", ")}`);

  // --- Guest cancellation rules ---
  const adjId: string = adjacent.json.data.id;
  check("Another user cannot cancel this booking -> 403", (await call("PATCH", `/api/bookings/${adjId}/cancel`, { cookie: guest, body: {} })).status === 403);
  const cancel = await call("PATCH", `/api/bookings/${adjId}/cancel`, { cookie: examiner, body: {} });
  check("Guest cancels own Pending booking -> 200 Cancelled", cancel.status === 200 && cancel.json.data?.status === "Cancelled", `status ${cancel.status}`);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
