/**
 * Demo data for examiners and local development.
 *   npm run seed            -> creates demo accounts + listings (skips if already seeded)
 *   npm run seed -- --reset -> removes previously seeded listings/bookings/reviews first, then re-seeds
 *
 * Seeded listings and reviews are flagged (isSeed / isDemo) so the UI can label demonstration content honestly.
 * Studio image paths point at /images/studios/<slug>-N.svg in the Next.js client's public folder.
 */
import { ObjectId } from "mongodb";
import { auth } from "../auth/auth.js";
import { closeDatabase, connectDatabase, db } from "../config/database.js";
import type { CategorySlug, BookingStatus } from "../constants.js";
import { calculatePricing } from "../utils/pricing.js";
import { ensureIndexes } from "./create-indexes.js";
import type { StudioDoc } from "../modules/studios/studio.model.js";
import type { BookingDoc, StatusHistoryEntry } from "../modules/bookings/booking.model.js";
import type { ReviewDoc } from "../modules/reviews/review.model.js";
import { recomputeStudioRating } from "../modules/reviews/review.repository.js";

const DEMO_PASSWORD = "Studio123"; // demo accounts only. Never reuse real passwords.
const accounts = {
  examiner: { name: "Demo Examiner", email: "examiner@studiospace.demo" },
  host: { name: "Nusrat Jahan", email: "host@studiospace.demo" },
  guest: { name: "Rafi Ahmed", email: "guest@studiospace.demo" },
} as const;
type AccountKey = keyof typeof accounts;

async function ensureUser(key: AccountKey) {
  const { name, email } = accounts[key];
  try {
    const res = await auth.api.signUpEmail({ body: { name, email, password: DEMO_PASSWORD } });
    return { id: res.user.id, name, email };
  } catch {
    const res = await auth.api.signInEmail({ body: { email, password: DEMO_PASSWORD } });
    return { id: res.user.id, name: res.user.name, email };
  }
}

interface Seed {
  slug: string;
  owner: "examiner" | "host";
  category: CategorySlug;
  title: string;
  address: string;
  city: string;
  rate: number;
  deposit: number;
  capacity: number;
  amenities: string[];
  rules: string[];
  description: string;
  status?: "active" | "inactive";
}

const studiosSeed: Seed[] = [
  { slug: "whitebox-cyclorama", owner: "host", category: "photo-studio", title: "Whitebox Cyclorama Studio", address: "House 14, Road 90, Gulshan 2", city: "Dhaka", rate: 42, deposit: 100, capacity: 12,
    amenities: ["lighting-equipment", "cyclorama-wall", "backdrops", "air-conditioning", "wifi", "dressing-room", "parking"],
    rules: ["No food or drinks on the cyclorama floor", "Shoe covers are provided at the entrance", "Pack-down time is included in your booking"],
    description: "A 900 sq ft white cyclorama with three continuous-light heads, two strobes and a changing room. Ideal for fashion lookbooks, product catalogues and portrait sessions that need a clean, shadowless canvas." },
  { slug: "daylight-garden", owner: "examiner", category: "photo-studio", title: "Daylight Garden Studio", address: "Road 8/A, Dhanmondi", city: "Dhaka", rate: 30, deposit: 60, capacity: 8,
    amenities: ["lighting-equipment", "backdrops", "wifi", "air-conditioning", "kitchenette"],
    rules: ["Natural-light shoots are best between 9 am and 4 pm", "Please reset props before leaving"],
    description: "A bright first-floor studio with tall north-facing windows and a small garden terrace. Great for lifestyle, food and newborn photography that benefits from soft natural light." },
  { slug: "noir-portrait", owner: "host", category: "photo-studio", title: "Noir Portrait Room", address: "Block C, Road 11, Banani", city: "Dhaka", rate: 35, deposit: 80, capacity: 6,
    amenities: ["lighting-equipment", "camera-equipment", "backdrops", "makeup-room", "wifi", "air-conditioning"],
    rules: ["Maximum six people on set", "Dark backdrops are fragile, so no tape on the paper"],
    description: "A moody, low-key portrait room with dark textured walls, a vanity corner and a modifier kit for dramatic lighting. Popular with portrait photographers and personal-brand shoots." },
  { slug: "stage-nine", owner: "host", category: "sound-stage", title: "Stage 9 Film Floor", address: "Plot 22, Block D, Bashundhara R/A", city: "Dhaka", rate: 95, deposit: 400, capacity: 40,
    amenities: ["lighting-equipment", "green-screen", "soundproofing", "power-backup", "parking", "air-conditioning", "dressing-room", "makeup-room"],
    rules: ["Crew list must be shared with the host 24 hours before the shoot", "No open flames or smoke machines without approval", "Generator fuel is charged separately"],
    description: "A 2,400 sq ft soundproofed stage with a 12 ft grid, a 20 ft green screen wall and three-phase power. Suited to short films, music videos and commercial productions that need controlled sound and light." },
  { slug: "blackbox-virtual", owner: "host", category: "sound-stage", title: "Blackbox Production Stage", address: "Sector 11, Mirpur DOHS", city: "Dhaka", rate: 80, deposit: 300, capacity: 25,
    amenities: ["lighting-equipment", "green-screen", "soundproofing", "editing-suite", "wifi", "power-backup", "air-conditioning"],
    rules: ["Rigging only from the installed grid points", "Leave the floor swept and cables coiled"],
    description: "A fully blacked-out stage with a lighting grid, a green screen and an attached editing room for same-day review of takes. Works well for interviews, ads and small narrative productions." },
  { slug: "pod-lounge", owner: "examiner", category: "podcast-lounge", title: "The Pod Lounge", address: "Sector 7, Uttara", city: "Dhaka", rate: 22, deposit: 40, capacity: 5,
    amenities: ["soundproofing", "recording-equipment", "camera-equipment", "wifi", "air-conditioning"],
    rules: ["Phones on silent inside the booth", "Water only near the microphones"],
    description: "A treated four-microphone podcast room with a comfortable lounge area and two locked-off cameras for video episodes. Walk in with your laptop and record the same hour." },
  { slug: "quietcast", owner: "host", category: "podcast-lounge", title: "Quietcast Studio", address: "Tajmahal Road, Mohammadpur", city: "Dhaka", rate: 18, deposit: 30, capacity: 4,
    amenities: ["soundproofing", "recording-equipment", "wifi", "air-conditioning"],
    rules: ["Please arrive 10 minutes early for mic setup", "No food in the recording room"],
    description: "A compact, quiet room built for two-person interviews and voice-over work. Includes two dynamic microphones, a small mixer and acoustic panels tuned for speech." },
  { slug: "soundtree-suite", owner: "host", category: "music-suite", title: "Soundtree Vocal & Audio Suite", address: "Road 27, Dhanmondi", city: "Dhaka", rate: 50, deposit: 150, capacity: 8,
    amenities: ["soundproofing", "recording-equipment", "editing-suite", "air-conditioning", "wifi", "power-backup"],
    rules: ["Bring your own headphones or storage drive unless listed with the booking", "An in-house audio engineer is available on request (extra charge)"],
    description: "A control room and live vocal booth with a 16-channel interface, studio monitors and acoustic isolation. Built for nasheed recording, voiceover sessions and clean audio production." },
  { slug: "rehearsal-a", owner: "host", category: "music-suite", title: "Acoustic & Vocal Studio A", address: "Road 12, Block E, Banani", city: "Dhaka", rate: 20, deposit: 40, capacity: 6,
    amenities: ["soundproofing", "air-conditioning", "wifi", "power-backup"],
    rules: ["Condenser microphones and pop filters included", "Sessions end ten minutes early for changeover"],
    description: "A sound-treated vocal and spoken-word room with studio microphones, acoustic panels and a clean PA system. A practical, affordable base for nasheed practice, audiobook recording and vocal sessions." },
  { slug: "mix-master", owner: "host", category: "music-suite", title: "Mix & Master Suite", address: "Baridhara Diplomatic Zone", city: "Dhaka", rate: 65, deposit: 200, capacity: 5,
    amenities: ["soundproofing", "recording-equipment", "editing-suite", "air-conditioning", "power-backup", "accessible-entrance"],
    rules: ["Bring sessions on a labelled external drive", "No outside speakers or cables without checking with the host"],
    description: "An acoustically treated mixing and mastering room with nearfield monitors and a calibrated listening position. Best for producers who want to finish a track in a controlled space." },
  { slug: "creative-loft", owner: "examiner", category: "art-workshop", title: "The Creative Loft", address: "Sector 13, Uttara", city: "Dhaka", rate: 28, deposit: 50, capacity: 20,
    amenities: ["wifi", "air-conditioning", "kitchenette", "parking", "accessible-entrance"],
    rules: ["Aprons and floor protection provided", "Clean brushes and tables before you leave"],
    description: "A loft-style workshop room with tall windows, long work tables and wall space for display. Hosts painting classes, craft workshops and small community art events." },
  { slug: "clay-canvas", owner: "host", category: "art-workshop", title: "Clay & Canvas Atelier", address: "Road 10, Mirpur", city: "Dhaka", rate: 24, deposit: 40, capacity: 15,
    amenities: ["wifi", "air-conditioning", "kitchenette", "backdrops"],
    rules: ["Kiln use is not included in the hourly rate", "Please bring your own clay and canvases"],
    description: "A messy-friendly atelier with sinks, drying racks and easels for up to fifteen people. A good fit for pottery sessions, sketch meet-ups and weekend workshops." },
  { slug: "rehearsal-b", owner: "host", category: "music-suite", title: "Rehearsal Room B (temporarily closed)", address: "Road 12, Block E, Banani", city: "Dhaka", rate: 18, deposit: 30, capacity: 5, status: "inactive",
    amenities: ["soundproofing", "air-conditioning"],
    rules: ["Currently closed for acoustic treatment"],
    description: "A second rehearsal room that is temporarily switched to Inactive while new acoustic panels are installed. It demonstrates that inactive listings are hidden from search and cannot be booked." },
];

const demoReviews: [string, string, number, string][] = [
  ["whitebox-cyclorama", "Sample reviewer A", 5, "Clean cyclorama and plenty of power for strobes. Setup took ten minutes."],
  ["whitebox-cyclorama", "Sample reviewer B", 4, "Great space for catalogue shots. Parking is limited on weekdays."],
  ["stage-nine", "Sample reviewer C", 5, "Soundproofing is excellent and the grid made lighting easy for our short film."],
  ["soundtree-suite", "Sample reviewer D", 5, "Control room sounds honest and the isolation booth is well treated."],
  ["soundtree-suite", "Sample reviewer E", 4, "Good value for a full tracking day."],
  ["pod-lounge", "Sample reviewer F", 5, "Recorded two episodes in one afternoon with no background noise."],
  ["creative-loft", "Sample reviewer G", 4, "Bright room with enough table space for twenty people."],
];

/** Dhaka is UTC+6, so a Dhaka wall-clock hour maps to hour-6 in UTC. */
const slot = (dayOffset: number, startHourDhaka: number, hours: number) => {
  const n = new Date();
  const start = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + dayOffset, startHourDhaka - 6));
  return { startAt: start, endAt: new Date(start.getTime() + hours * 3_600_000) };
};

async function main() {
  await connectDatabase();
  await ensureIndexes();

  const studios = db.collection<StudioDoc>("studios");
  const bookings = db.collection<BookingDoc>("bookings");
  const reviews = db.collection<ReviewDoc>("reviews");

  if (process.argv.includes("--reset")) {
    const ids = (await studios.find({ isSeed: true }, { projection: { _id: 1 } }).toArray()).map((s) => s._id);
    await Promise.all([
      studios.deleteMany({ isSeed: true }),
      bookings.deleteMany({ isSeed: true }),
      reviews.deleteMany({ isDemo: true }),
      db.collection("wishlists").deleteMany({ studioId: { $in: ids } }),
    ]);
    console.log("Removed previous seed data.");
  } else if ((await studios.countDocuments({ isSeed: true })) > 0) {
    console.log("Seed data already present. Use `npm run seed -- --reset` to rebuild it.");
    await closeDatabase();
    return;
  }

  const users = { examiner: await ensureUser("examiner"), host: await ensureUser("host"), guest: await ensureUser("guest") };
  const now = new Date();
  const bySlug = new Map<string, StudioDoc>();

  for (const [i, s] of studiosSeed.entries()) {
    const owner = users[s.owner];
    const created = new Date(now.getTime() - (studiosSeed.length - i) * 86_400_000);
    const doc: StudioDoc = {
      _id: new ObjectId(),
      ownerId: owner.id, ownerName: owner.name, ownerEmail: owner.email, ownerImage: null,
      title: s.title, category: s.category, description: s.description,
      hourlyRate: s.rate, securityDeposit: s.deposit, maxCapacity: s.capacity,
      location: { address: s.address, city: s.city, state: "Dhaka Division", country: "Bangladesh" },
      imageUrl: `/images/studios/${s.slug}-1.svg`,
      images: [1, 2, 3].map((n) => `/images/studios/${s.slug}-${n}.svg`),
      amenities: s.amenities, rules: s.rules, rating: 0, reviewCount: 0,
      status: s.status ?? "active", isSeed: true, createdAt: created, updatedAt: created,
    };
    bySlug.set(s.slug, doc);
  }
  await studios.insertMany([...bySlug.values()]);

  const make = (slug: string, guest: AccountKey, when: { startAt: Date; endAt: Date }, status: BookingStatus, purpose: string, attendees: number): BookingDoc => {
    const st = bySlug.get(slug)!;
    const g = users[guest];
    const created = new Date(Math.min(now.getTime(), when.startAt.getTime()) - 3 * 86_400_000);
    const step = (s: BookingStatus, by: string, role: "guest" | "host", offsetH: number, note?: string): StatusHistoryEntry => ({ status: s, at: new Date(created.getTime() + offsetH * 3_600_000), byId: by, byRole: role, ...(note ? { note } : {}) });
    const history: StatusHistoryEntry[] = [step("Pending", g.id, "guest", 0)];
    let cancelledBy: BookingDoc["cancelledBy"];
    if (status === "Confirmed" || status === "Completed") history.push(step("Confirmed", st.ownerId, "host", 5));
    if (status === "Completed") history.push({ status: "Completed", at: when.endAt, byId: "system", byRole: "system" });
    if (status === "Cancelled") { history.push(step("Cancelled", g.id, "guest", 8)); cancelledBy = "guest"; }
    return {
      _id: new ObjectId(), studioId: st._id, studioTitle: st.title, studioImage: st.imageUrl, studioCity: st.location.city,
      guestId: g.id, guestName: g.name, guestEmail: g.email, ownerId: st.ownerId, ownerName: st.ownerName, ownerEmail: st.ownerEmail,
      ...when, timeZone: "Asia/Dhaka", attendees, purpose,
      ...calculatePricing(when.startAt, when.endAt, st.hourlyRate, st.securityDeposit),
      status, ...(cancelledBy ? { cancelledBy } : {}), statusHistory: history, isSeed: true, createdAt: created, updatedAt: history.at(-1)!.at,
    };
  };

  const bookingDocs = [
    make("whitebox-cyclorama", "guest", slot(2, 10, 3), "Pending", "Lookbook shoot for a clothing label", 6),
    make("stage-nine", "guest", slot(4, 14, 4), "Confirmed", "Short film pickup shots", 14),
    make("whitebox-cyclorama", "examiner", slot(6, 9, 3), "Confirmed", "Product catalogue photography", 4),
    make("soundtree-suite", "examiner", slot(7, 16, 3), "Pending", "Vocal tracking session", 3),
    make("quietcast", "examiner", slot(-10, 11, 2), "Completed", "Podcast pilot episode", 2),
    make("noir-portrait", "examiner", slot(5, 13, 2), "Cancelled", "Portrait session (rescheduled)", 2),
    make("daylight-garden", "guest", slot(3, 11, 2), "Pending", "Food photography for a menu", 3),
    make("pod-lounge", "guest", slot(5, 15, 2), "Pending", "Interview recording", 3),
    make("pod-lounge", "guest", slot(-14, 10, 2), "Completed", "Weekly show recording", 3),
  ];
  await bookings.insertMany(bookingDocs);

  await reviews.insertMany(
    demoReviews.map(([slug, userName, rating, comment], i): ReviewDoc => ({
      _id: new ObjectId(), studioId: bySlug.get(slug)!._id, bookingId: null, userId: "demo-reviewer", userName, userImage: null,
      rating, comment, isDemo: true, createdAt: new Date(now.getTime() - (i + 3) * 86_400_000),
    })),
  );
  for (const slug of new Set(demoReviews.map((r) => r[0]))) await recomputeStudioRating(bySlug.get(slug)!._id);

  console.log(`Seeded ${bySlug.size} studios, ${bookingDocs.length} bookings, ${demoReviews.length} demo reviews.`);
  console.log(`\nDemo accounts (password for all: ${DEMO_PASSWORD})`);
  for (const a of Object.values(accounts)) console.log(`  ${a.email}`);
  await closeDatabase();
}

main().catch(async (err) => {
  console.error("Seed failed:", err);
  await closeDatabase().catch(() => undefined);
  process.exit(1);
});
