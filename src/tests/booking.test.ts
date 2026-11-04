import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";

vi.mock("../modules/bookings/booking.repository.js");
vi.mock("../modules/studios/studio.repository.js");
vi.mock("../utils/lock.js", () => ({ withLock: vi.fn((_key: string, fn: () => unknown) => fn()) }));

import * as bookingRepo from "../modules/bookings/booking.repository.js";
import * as studioRepo from "../modules/studios/studio.repository.js";
import { cancelOwnBooking, createBooking, updateStatusAsHost } from "../modules/bookings/booking.service.js";
import { createBookingSchema } from "../modules/bookings/booking.validation.js";
import type { BookingDoc } from "../modules/bookings/booking.model.js";
import type { StudioDoc } from "../modules/studios/studio.model.js";

const guest = { id: "guest-1", name: "Guest One", email: "guest@example.com", image: null };
const host = { id: "host-1", name: "Host One", email: "host@example.com", image: null };

const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000);
const studioId = new ObjectId();

const studio = (over: Partial<StudioDoc> = {}) =>
  ({
    _id: studioId, ownerId: host.id, ownerName: host.name, ownerEmail: host.email, ownerImage: null,
    title: "Test Studio", category: "photo-studio", description: "x".repeat(40), hourlyRate: 40, securityDeposit: 100, maxCapacity: 10,
    location: { address: "Road 1", city: "Dhaka", state: "", country: "Bangladesh" }, imageUrl: "/images/a.jpg", images: [], amenities: [], rules: [],
    rating: 0, reviewCount: 0, status: "active", createdAt: new Date(), updatedAt: new Date(), ...over,
  }) as StudioDoc;

const input = (over: Record<string, unknown> = {}) => ({
  studioId: studioId.toHexString(), startAt: hoursFromNow(48).toISOString(), endAt: hoursFromNow(51).toISOString(),
  timeZone: "Asia/Dhaka", attendees: 4, purpose: "Product photo shoot", ...over,
});

const booking = (over: Partial<BookingDoc> = {}) =>
  ({
    _id: new ObjectId(), studioId, studioTitle: "Test Studio", studioImage: "/i.jpg", studioCity: "Dhaka",
    guestId: guest.id, guestName: guest.name, guestEmail: guest.email, ownerId: host.id, ownerName: host.name, ownerEmail: host.email,
    startAt: hoursFromNow(48), endAt: hoursFromNow(51), timeZone: "Asia/Dhaka", attendees: 4, purpose: "Shoot",
    durationHours: 3, hourlyRate: 40, rentalSubtotal: 120, securityDeposit: 100, estimatedTotal: 220,
    status: "Pending", statusHistory: [], createdAt: new Date(), updatedAt: new Date(), ...over,
  }) as BookingDoc;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(studioRepo.findStudioById).mockResolvedValue(studio());
  vi.mocked(bookingRepo.findConfirmedOverlap).mockResolvedValue(null);
  vi.mocked(bookingRepo.findGuestLiveOverlap).mockResolvedValue(null);
  vi.mocked(bookingRepo.insertBooking).mockImplementation(async (d) => ({ ...d, _id: new ObjectId() }) as BookingDoc);
});

const parse = (over?: Record<string, unknown>) => createBookingSchema.parse(input(over));

describe("createBooking (Challenge 2: double-booking prevention)", () => {
  it("creates a Pending booking with server-calculated pricing, ignoring any client total", async () => {
    const dto = await createBooking(guest, parse({ estimatedTotal: 1, hourlyRate: 1 }));
    expect(dto.status).toBe("Pending");
    expect(dto.durationHours).toBe(3);
    expect(dto.rentalSubtotal).toBe(120);
    expect(dto.securityDeposit).toBe(100);
    expect(dto.estimatedTotal).toBe(220);
    expect(vi.mocked(bookingRepo.insertBooking).mock.calls[0]![0].guestId).toBe(guest.id);
  });

  it("returns 409 and does not insert when a Confirmed booking overlaps", async () => {
    vi.mocked(bookingRepo.findConfirmedOverlap).mockResolvedValue(booking({ status: "Confirmed" }));
    await expect(createBooking(guest, parse())).rejects.toMatchObject({ status: 409, code: "BOOKING_CONFLICT" });
    expect(bookingRepo.insertBooking).not.toHaveBeenCalled();
  });

  it("blocks booking your own studio (403)", async () => {
    await expect(createBooking(host, parse())).rejects.toMatchObject({ status: 403 });
  });
  it("blocks inactive studios (409)", async () => {
    vi.mocked(studioRepo.findStudioById).mockResolvedValue(studio({ status: "inactive" }));
    await expect(createBooking(guest, parse())).rejects.toMatchObject({ status: 409, code: "STUDIO_INACTIVE" });
  });
  it("blocks attendees over capacity (400)", async () => {
    await expect(createBooking(guest, parse({ attendees: 11 }))).rejects.toMatchObject({ status: 400, code: "CAPACITY_EXCEEDED" });
  });
  it("404 for an unknown studio", async () => {
    vi.mocked(studioRepo.findStudioById).mockResolvedValue(null);
    await expect(createBooking(guest, parse())).rejects.toMatchObject({ status: 404 });
  });
});

describe("booking input validation", () => {
  it("rejects past start, reversed times, too-short and too-long bookings", () => {
    expect(createBookingSchema.safeParse(input({ startAt: hoursFromNow(-2).toISOString(), endAt: hoursFromNow(1).toISOString() })).success).toBe(false);
    expect(createBookingSchema.safeParse(input({ startAt: hoursFromNow(50).toISOString(), endAt: hoursFromNow(48).toISOString() })).success).toBe(false);
    expect(createBookingSchema.safeParse(input({ endAt: hoursFromNow(48.5).toISOString() })).success).toBe(false);
    expect(createBookingSchema.safeParse(input({ endAt: hoursFromNow(70).toISOString() })).success).toBe(false);
    expect(createBookingSchema.safeParse(input({ attendees: 0 })).success).toBe(false);
    expect(createBookingSchema.safeParse(input({ timeZone: "Mars/Olympus" })).success).toBe(false);
  });
});

describe("host confirmation re-checks availability", () => {
  it("returns 409 if another confirmed booking now occupies the slot", async () => {
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(booking());
    vi.mocked(bookingRepo.findConfirmedOverlap).mockResolvedValue(booking({ status: "Confirmed" }));
    await expect(updateStatusAsHost(host, "a".repeat(24), { status: "Confirmed" })).rejects.toMatchObject({ status: 409, code: "BOOKING_CONFLICT" });
    expect(bookingRepo.transitionBooking).not.toHaveBeenCalled();
  });
  it("confirms when the slot is free, via an atomic Pending -> Confirmed transition", async () => {
    const b = booking();
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(b);
    vi.mocked(bookingRepo.transitionBooking).mockResolvedValue({ ...b, status: "Confirmed" });
    const dto = await updateStatusAsHost(host, "a".repeat(24), { status: "Confirmed" });
    expect(dto.status).toBe("Confirmed");
    expect(bookingRepo.transitionBooking).toHaveBeenCalledWith(b._id, ["Pending"], "Confirmed", expect.objectContaining({ byRole: "host" }));
  });
  it("409 if the booking changed between read and write (compare-and-set failed)", async () => {
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(booking());
    vi.mocked(bookingRepo.transitionBooking).mockResolvedValue(null);
    await expect(updateStatusAsHost(host, "a".repeat(24), { status: "Confirmed" })).rejects.toMatchObject({ status: 409, code: "STATE_CHANGED" });
  });
  it("403 when someone other than the studio owner tries to manage the request", async () => {
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(booking());
    await expect(updateStatusAsHost(guest, "a".repeat(24), { status: "Confirmed" })).rejects.toMatchObject({ status: 403 });
    await expect(updateStatusAsHost({ ...guest, id: "stranger" }, "a".repeat(24), { status: "Cancelled" })).rejects.toMatchObject({ status: 403 });
  });
  it("cannot confirm a request whose start time already passed", async () => {
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(booking({ startAt: hoursFromNow(-3), endAt: hoursFromNow(-1) }));
    await expect(updateStatusAsHost(host, "a".repeat(24), { status: "Confirmed" })).rejects.toMatchObject({ status: 409, code: "REQUEST_EXPIRED" });
  });
  it("host decline records the actor as host", async () => {
    const b = booking();
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(b);
    vi.mocked(bookingRepo.transitionBooking).mockResolvedValue({ ...b, status: "Cancelled", cancelledBy: "host" });
    await updateStatusAsHost(host, "a".repeat(24), { status: "Cancelled", note: "Studio is under maintenance" });
    expect(bookingRepo.transitionBooking).toHaveBeenCalledWith(b._id, ["Pending", "Confirmed"], "Cancelled", expect.objectContaining({ byRole: "host", note: "Studio is under maintenance" }), { cancelledBy: "host" });
  });
  it("completion only after the session ended", async () => {
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(booking({ status: "Confirmed" }));
    await expect(updateStatusAsHost(host, "a".repeat(24), { status: "Completed" })).rejects.toMatchObject({ status: 409, code: "TOO_EARLY" });
  });
});

describe("guest cancellation", () => {
  it("cancels own pending booking", async () => {
    const b = booking();
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(b);
    vi.mocked(bookingRepo.transitionBooking).mockResolvedValue({ ...b, status: "Cancelled", cancelledBy: "guest" });
    expect((await cancelOwnBooking(guest, "a".repeat(24))).status).toBe("Cancelled");
  });
  it("403 for someone else's booking, 409 for non-pending", async () => {
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(booking());
    await expect(cancelOwnBooking({ ...guest, id: "other" }, "a".repeat(24))).rejects.toMatchObject({ status: 403 });
    vi.mocked(bookingRepo.findBookingById).mockResolvedValue(booking({ status: "Confirmed" }));
    await expect(cancelOwnBooking(guest, "a".repeat(24))).rejects.toMatchObject({ status: 409, code: "NOT_CANCELLABLE" });
  });
});
