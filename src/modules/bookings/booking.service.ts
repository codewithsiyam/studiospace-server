import type { Filter } from "mongodb";
import type { AuthUser } from "../../types/auth-user.js";
import { AppError } from "../../utils/app-error.js";
import { pageMeta } from "../../utils/api-response.js";
import { addDays } from "../../utils/date-time.js";
import { withLock } from "../../utils/lock.js";
import { calculatePricing } from "../../utils/pricing.js";
import { toObjectId } from "../../utils/object-id.js";
import * as repo from "./booking.repository.js";
import * as studioRepo from "../studios/studio.repository.js";
import { toBookingDto, type ActorRole, type BookingDoc, type StatusHistoryEntry } from "./booking.model.js";
import type { CreateBookingInput, HostStatusInput, ListBookingsQuery } from "./booking.validation.js";

const studioLockKey = (studioId: { toHexString(): string }) => `studio:${studioId.toHexString()}`;

const entry = (status: BookingDoc["status"], user: AuthUser, byRole: ActorRole, note?: string): StatusHistoryEntry => ({
  status,
  at: new Date(),
  byId: user.id,
  byRole,
  ...(note ? { note } : {}),
});

export async function createBooking(user: AuthUser, input: CreateBookingInput) {
  const studio = await studioRepo.findStudioById(toObjectId(input.studioId));
  if (!studio) throw AppError.notFound("Studio not found.");
  if (studio.status !== "active") throw AppError.conflict("This studio is not accepting bookings right now.", "STUDIO_INACTIVE");
  if (studio.ownerId === user.id) throw AppError.forbidden("You cannot book your own studio.");
  if (input.attendees > studio.maxCapacity) {
    throw AppError.badRequest(`This studio fits up to ${studio.maxCapacity} people.`, "CAPACITY_EXCEEDED");
  }

  const startAt = new Date(input.startAt);
  const endAt = new Date(input.endAt);

  // Challenge 2: reject collisions with already-Confirmed bookings. Pending requests do not block the calendar,
  // so the host decides, and the same rule is re-checked (under a lock) when the host confirms.
  const clash = await repo.findConfirmedOverlap(studio._id, startAt, endAt);
  if (clash) {
    throw AppError.conflict("This time slot is already booked. Please choose a different time.", "BOOKING_CONFLICT");
  }
  const duplicate = await repo.findGuestLiveOverlap(studio._id, user.id, startAt, endAt);
  if (duplicate) {
    throw AppError.conflict("You already have a request for this studio at an overlapping time.", "DUPLICATE_REQUEST");
  }

  const pricing = calculatePricing(startAt, endAt, studio.hourlyRate, studio.securityDeposit); // never trust a client-sent total
  const now = new Date();
  const booking = await repo.insertBooking({
    studioId: studio._id,
    studioTitle: studio.title,
    studioImage: studio.imageUrl,
    studioCity: studio.location.city,
    guestId: user.id,
    guestName: user.name,
    guestEmail: user.email,
    ownerId: studio.ownerId,
    ownerName: studio.ownerName,
    ownerEmail: studio.ownerEmail,
    startAt,
    endAt,
    timeZone: input.timeZone,
    attendees: input.attendees,
    purpose: input.purpose,
    ...pricing,
    status: "Pending",
    statusHistory: [{ status: "Pending", at: now, byId: user.id, byRole: "guest" }],
    createdAt: now,
    updatedAt: now,
  });
  return toBookingDto(booking, user.id);
}

async function loadBooking(id: string) {
  const booking = await repo.findBookingById(toObjectId(id));
  if (!booking) throw AppError.notFound("Booking not found.");
  return booking;
}

export async function getBooking(user: AuthUser, id: string) {
  const booking = await loadBooking(id);
  if (booking.guestId !== user.id && booking.ownerId !== user.id) throw AppError.notFound("Booking not found.");
  return toBookingDto(booking, user.id);
}

export async function cancelOwnBooking(user: AuthUser, id: string, note?: string) {
  const booking = await loadBooking(id);
  if (booking.guestId !== user.id) throw AppError.forbidden("You can only cancel your own bookings.");
  if (booking.status !== "Pending") {
    throw AppError.conflict("Only pending bookings can be cancelled here. Please contact the host about confirmed sessions.", "NOT_CANCELLABLE");
  }
  const updated = await repo.transitionBooking(booking._id, ["Pending"], "Cancelled", entry("Cancelled", user, "guest", note), { cancelledBy: "guest" });
  if (!updated) throw AppError.conflict("This booking just changed (the host may have responded). Refresh to see its latest status.", "STATE_CHANGED");
  return toBookingDto(updated, user.id);
}

/** Host workflow: confirm, decline/cancel, or complete. Only the studio owner may call this. */
export async function updateStatusAsHost(user: AuthUser, id: string, input: HostStatusInput) {
  const booking = await loadBooking(id);
  if (booking.ownerId !== user.id) throw AppError.forbidden("Only the studio host can manage this request.");
  const now = new Date();

  if (input.status === "Confirmed") {
    if (booking.status !== "Pending") throw AppError.conflict(`Only pending requests can be confirmed (this one is ${booking.status}).`, "INVALID_TRANSITION");
    if (booking.startAt <= now) throw AppError.conflict("This request's start time has already passed.", "REQUEST_EXPIRED");

    // Re-check availability at confirmation time, inside a per-studio lock so two concurrent confirmations cannot both pass.
    return withLock(studioLockKey(booking.studioId), async () => {
      const clash = await repo.findConfirmedOverlap(booking.studioId, booking.startAt, booking.endAt, booking._id);
      if (clash) {
        throw AppError.conflict("Another confirmed booking already uses this time. Decline this request or ask the guest to pick another slot.", "BOOKING_CONFLICT");
      }
      const updated = await repo.transitionBooking(booking._id, ["Pending"], "Confirmed", entry("Confirmed", user, "host", input.note));
      if (!updated) throw AppError.conflict("This request just changed. Refresh and try again.", "STATE_CHANGED");
      return toBookingDto(updated, user.id);
    });
  }

  if (input.status === "Cancelled") {
    if (booking.status !== "Pending" && booking.status !== "Confirmed") {
      throw AppError.conflict(`A ${booking.status.toLowerCase()} booking cannot be cancelled.`, "INVALID_TRANSITION");
    }
    const updated = await repo.transitionBooking(booking._id, ["Pending", "Confirmed"], "Cancelled", entry("Cancelled", user, "host", input.note), { cancelledBy: "host" });
    if (!updated) throw AppError.conflict("This booking just changed. Refresh and try again.", "STATE_CHANGED");
    return toBookingDto(updated, user.id);
  }

  // Completed
  if (booking.status !== "Confirmed") throw AppError.conflict("Only confirmed bookings can be marked completed.", "INVALID_TRANSITION");
  if (booking.endAt > now) throw AppError.conflict("A booking can be marked completed only after it has ended.", "TOO_EARLY");
  const updated = await repo.transitionBooking(booking._id, ["Confirmed"], "Completed", entry("Completed", user, "host", input.note));
  if (!updated) throw AppError.conflict("This booking just changed. Refresh and try again.", "STATE_CHANGED");
  return toBookingDto(updated, user.id);
}

async function listFor(field: "guestId" | "ownerId", user: AuthUser, query: ListBookingsQuery) {
  await repo.settleElapsedBookings(field, user.id);
  const filter: Filter<BookingDoc> = { [field]: user.id, ...(query.status ? { status: query.status } : {}) };
  const [docs, total] = await Promise.all([repo.listBookings(filter, (query.page - 1) * query.limit, query.limit), repo.countBookings(filter)]);
  return { items: docs.map((d) => toBookingDto(d, user.id)), meta: pageMeta(query.page, query.limit, total) };
}

export const listMyBookings = (user: AuthUser, query: ListBookingsQuery) => listFor("guestId", user, query);
export const listHostRequests = (user: AuthUser, query: ListBookingsQuery) => listFor("ownerId", user, query);

/** Public availability: only time ranges of Confirmed bookings, never guest details. */
export async function getAvailability(studioId: string, from?: string, to?: string) {
  const studio = await studioRepo.findStudioById(toObjectId(studioId));
  if (!studio) throw AppError.notFound("Studio not found.");
  const start = from ? new Date(from) : new Date();
  const end = to ? new Date(to) : addDays(start, 60);
  if (end <= start) throw AppError.badRequest("`to` must be after `from`.");
  if (end.getTime() - start.getTime() > 120 * 86_400_000) throw AppError.badRequest("Availability can be requested for at most 120 days at a time.");
  const slots = await repo.findConfirmedSlots(studio._id, start, end);
  return {
    studioId,
    from: start,
    to: end,
    slots: slots.map((s) => ({ startAt: s.startAt, endAt: s.endAt })),
    note: "Slots are confirmed bookings. Pending requests do not block the calendar until the host confirms them.",
  };
}
