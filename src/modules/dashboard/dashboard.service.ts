import { db } from "../../config/database.js";
import type { AuthUser } from "../../types/auth-user.js";
import { addDays } from "../../utils/date-time.js";
import * as bookingRepo from "../bookings/booking.repository.js";
import { countWishlist } from "../wishlist/wishlist.repository.js";
import type { StudioDoc } from "../studios/studio.model.js";

/** Every number below is read from real collections for the signed-in user. Nothing is estimated or hard-coded. */
export async function getDashboardSummary(user: AuthUser) {
  const now = new Date();
  await Promise.all([bookingRepo.settleElapsedBookings("guestId", user.id, now), bookingRepo.settleElapsedBookings("ownerId", user.id, now)]);

  const studios = db.collection<StudioDoc>("studios");
  const [totalListings, activeListings, pendingRequests, upcomingConfirmedHosting, hoursNext30, activeBookings, completedBookings, totalBookings, wishlistCount, recent] =
    await Promise.all([
      studios.countDocuments({ ownerId: user.id }),
      studios.countDocuments({ ownerId: user.id, status: "active" }),
      bookingRepo.countBookings({ ownerId: user.id, status: "Pending" }),
      bookingRepo.countBookings({ ownerId: user.id, status: "Confirmed", startAt: { $gt: now } }),
      bookingRepo.sumHours({ ownerId: user.id, status: "Confirmed", startAt: { $gte: now, $lt: addDays(now, 30) } }),
      bookingRepo.countBookings({ guestId: user.id, status: { $in: ["Pending", "Confirmed"] }, endAt: { $gt: now } }),
      bookingRepo.countBookings({ guestId: user.id, status: "Completed" }),
      bookingRepo.countBookings({ guestId: user.id }),
      countWishlist(user.id),
      bookingRepo.recentBookingsForUser(user.id, 8),
    ]);

  return {
    user: { id: user.id, name: user.name, email: user.email, image: user.image },
    host: { totalListings, activeListings, inactiveListings: totalListings - activeListings, pendingRequests, upcomingConfirmed: upcomingConfirmedHosting, confirmedHoursNext30Days: hoursNext30 },
    guest: { activeBookings, completedBookings, totalBookings, savedStudios: wishlistCount },
    recentActivity: recent.map((b) => {
      const asHost = b.ownerId === user.id;
      return {
        id: b._id.toHexString(),
        kind: asHost ? "host-request" : "my-booking",
        status: b.status,
        studioTitle: b.studioTitle,
        otherParty: asHost ? b.guestName : b.ownerName,
        startAt: b.startAt,
        at: b.updatedAt,
      };
    }),
  };
}
