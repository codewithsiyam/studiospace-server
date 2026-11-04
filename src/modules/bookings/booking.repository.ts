import type { Filter, ObjectId } from "mongodb";
import { db } from "../../config/database.js";
import type { BookingStatus } from "../../constants.js";
import type { BookingDoc, StatusHistoryEntry } from "./booking.model.js";

const col = () => db.collection<BookingDoc>("bookings");

export const insertBooking = async (doc: Omit<BookingDoc, "_id">) => {
  const result = await col().insertOne(doc as BookingDoc);
  return { ...doc, _id: result.insertedId } as BookingDoc;
};

export const findBookingById = (id: ObjectId) => col().findOne({ _id: id });

/**
 * The double-booking rule from the assignment:
 *   existing.startAt < requested.endAt AND existing.endAt > requested.startAt AND existing.status = "Confirmed"
 */
export const findConfirmedOverlap = (studioId: ObjectId, startAt: Date, endAt: Date, excludeId?: ObjectId) =>
  col().findOne({
    studioId,
    status: "Confirmed",
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  });

/** A guest should not stack several live requests for the same studio at overlapping times. */
export const findGuestLiveOverlap = (studioId: ObjectId, guestId: string, startAt: Date, endAt: Date) =>
  col().findOne({ studioId, guestId, status: { $in: ["Pending", "Confirmed"] }, startAt: { $lt: endAt }, endAt: { $gt: startAt } });

export const findBusyStudioIds = async (startAt: Date, endAt: Date): Promise<ObjectId[]> =>
  col().distinct("studioId", { status: "Confirmed", startAt: { $lt: endAt }, endAt: { $gt: startAt } });

export const findConfirmedSlots = (studioId: ObjectId, from: Date, to: Date) =>
  col()
    .find({ studioId, status: "Confirmed", startAt: { $lt: to }, endAt: { $gt: from } }, { projection: { startAt: 1, endAt: 1 } })
    .sort({ startAt: 1 })
    .limit(500)
    .toArray();

export const listBookings = (filter: Filter<BookingDoc>, skip: number, limit: number) =>
  col().find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).toArray();

export const countBookings = (filter: Filter<BookingDoc>) => col().countDocuments(filter);

export const recentBookingsForUser = (userId: string, limit: number) =>
  col()
    .find({ $or: [{ guestId: userId }, { ownerId: userId }] })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .toArray();

/** Atomic compare-and-set: the update only applies if the booking is still in one of the expected states. */
export const transitionBooking = (id: ObjectId, from: BookingStatus[], to: BookingStatus, entry: StatusHistoryEntry, extra: Partial<BookingDoc> = {}) =>
  col().findOneAndUpdate(
    { _id: id, status: { $in: from } },
    { $set: { ...extra, status: to, updatedAt: entry.at }, $push: { statusHistory: entry } },
    { returnDocument: "after" },
  );

/**
 * Keeps statuses honest without a cron job: confirmed sessions whose end time has passed become Completed,
 * and unanswered requests whose start time has passed become Cancelled (recorded as "system").
 */
export async function settleElapsedBookings(field: "guestId" | "ownerId", userId: string, now = new Date()) {
  const system = (status: BookingStatus): StatusHistoryEntry => ({ status, at: now, byId: "system", byRole: "system" });
  await col().updateMany(
    { [field]: userId, status: "Confirmed", endAt: { $lte: now } },
    { $set: { status: "Completed", updatedAt: now }, $push: { statusHistory: system("Completed") } },
  );
  await col().updateMany(
    { [field]: userId, status: "Pending", startAt: { $lte: now } },
    { $set: { status: "Cancelled", cancelledBy: "system", updatedAt: now }, $push: { statusHistory: { ...system("Cancelled"), note: "Request expired before the host responded" } } },
  );
}

/** Pending requests, or confirmed sessions that have not ended yet. */
export const countOpenBookings = (studioId: ObjectId, now: Date) =>
  col().countDocuments({ studioId, $or: [{ status: "Pending", startAt: { $gt: now } }, { status: "Confirmed", endAt: { $gt: now } }] });

export async function pendingCountsByStudio(ownerId: string): Promise<Map<string, number>> {
  const rows = await col()
    .aggregate<{ _id: ObjectId; count: number }>([
      { $match: { ownerId, status: "Pending" } },
      { $group: { _id: "$studioId", count: { $sum: 1 } } },
    ])
    .toArray();
  return new Map(rows.map((r) => [r._id.toHexString(), r.count]));
}

export async function sumHours(filter: Filter<BookingDoc>): Promise<number> {
  const rows = await col().aggregate<{ total: number }>([{ $match: filter }, { $group: { _id: null, total: { $sum: "$durationHours" } } }]).toArray();
  return rows[0]?.total ?? 0;
}
