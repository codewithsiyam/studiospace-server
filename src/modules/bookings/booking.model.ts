import type { ObjectId } from "mongodb";
import type { BookingStatus } from "../../constants.js";

export type ActorRole = "guest" | "host" | "system";

export interface StatusHistoryEntry {
  status: BookingStatus;
  at: Date;
  byId: string;
  byRole: ActorRole;
  note?: string;
}

export interface BookingDoc {
  _id: ObjectId;

  studioId: ObjectId;
  // Snapshot so booking history stays readable even if the listing is later deleted.
  studioTitle: string;
  studioImage: string;
  studioCity: string;

  guestId: string;
  guestName: string;
  guestEmail: string;

  ownerId: string;
  ownerName: string;
  ownerEmail: string;

  startAt: Date; // stored in UTC
  endAt: Date; // stored in UTC
  timeZone: string; // IANA zone the guest booked from, used only for display

  attendees: number;
  purpose: string;

  durationHours: number;
  hourlyRate: number;
  rentalSubtotal: number;
  securityDeposit: number;
  estimatedTotal: number;

  status: BookingStatus;
  cancelledBy?: ActorRole;
  statusHistory: StatusHistoryEntry[];
  isSeed?: boolean;

  createdAt: Date;
  updatedAt: Date;
}

export function toBookingDto(doc: BookingDoc, viewerId: string, now = new Date()) {
  const isGuest = viewerId === doc.guestId;
  const isHost = viewerId === doc.ownerId;
  const pending = doc.status === "Pending";
  const confirmed = doc.status === "Confirmed";
  return {
    id: doc._id.toHexString(),
    studioId: doc.studioId.toHexString(),
    studioTitle: doc.studioTitle,
    studioImage: doc.studioImage,
    studioCity: doc.studioCity,
    guestId: doc.guestId,
    guestName: doc.guestName,
    ownerId: doc.ownerId,
    ownerName: doc.ownerName,
    startAt: doc.startAt,
    endAt: doc.endAt,
    timeZone: doc.timeZone,
    attendees: doc.attendees,
    purpose: doc.purpose,
    durationHours: doc.durationHours,
    hourlyRate: doc.hourlyRate,
    rentalSubtotal: doc.rentalSubtotal,
    securityDeposit: doc.securityDeposit,
    estimatedTotal: doc.estimatedTotal,
    status: doc.status,
    cancelledBy: doc.cancelledBy,
    statusHistory: doc.statusHistory,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    role: isGuest ? "guest" : isHost ? "host" : null,
    // Contact details are shared only with the other party once the host has confirmed.
    contactEmail: confirmed || doc.status === "Completed" ? (isHost ? doc.guestEmail : isGuest ? doc.ownerEmail : undefined) : undefined,
    // UI hints only. Every mutation re-checks ownership and state on the server.
    permissions: {
      canCancel: isGuest && pending,
      canConfirm: isHost && pending && doc.startAt > now,
      canDecline: isHost && pending,
      canHostCancel: isHost && confirmed,
      canComplete: isHost && confirmed && doc.endAt <= now,
      canReview: isGuest && doc.status === "Completed",
    },
  };
}
export type BookingDto = ReturnType<typeof toBookingDto>;
