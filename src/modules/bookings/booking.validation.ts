import { z } from "zod";
import { BOOKING_STATUSES, MAX_ADVANCE_DAYS, MAX_BOOKING_HOURS, MIN_BOOKING_HOURS } from "../../constants.js";
import { isValidTimeZone } from "../../utils/date-time.js";
import { idParamsSchema, objectIdString } from "../../utils/object-id.js";
import { cleanQuery } from "../studios/studio.validation.js";

const isoDate = z.iso.datetime({ offset: true, message: "Use an ISO date-time" });

export const createBookingSchema = z
  .object({
    studioId: objectIdString,
    startAt: isoDate,
    endAt: isoDate,
    timeZone: z.string().refine(isValidTimeZone, "Unknown time zone").default("UTC"),
    attendees: z.coerce.number().int("Guests must be a whole number").min(1, "At least 1 guest"),
    purpose: z.string().trim().min(3, "Tell the host briefly what you plan to do").max(500),
  })
  .superRefine((v, ctx) => {
    const start = new Date(v.startAt).getTime();
    const end = new Date(v.endAt).getTime();
    const hours = (end - start) / 3_600_000;
    if (start <= Date.now()) ctx.addIssue({ code: "custom", path: ["startAt"], message: "Start time must be in the future" });
    if (end <= start) ctx.addIssue({ code: "custom", path: ["endAt"], message: "End time must be after the start time" });
    else if (hours < MIN_BOOKING_HOURS) ctx.addIssue({ code: "custom", path: ["endAt"], message: `Minimum booking is ${MIN_BOOKING_HOURS} hour` });
    else if (hours > MAX_BOOKING_HOURS) ctx.addIssue({ code: "custom", path: ["endAt"], message: `Maximum booking is ${MAX_BOOKING_HOURS} hours` });
    if (start - Date.now() > MAX_ADVANCE_DAYS * 86_400_000) ctx.addIssue({ code: "custom", path: ["startAt"], message: `Bookings open up to ${MAX_ADVANCE_DAYS} days ahead` });
  });
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const hostStatusSchema = z.object({
  status: z.enum(["Confirmed", "Cancelled", "Completed"]),
  note: z.string().trim().max(300).optional(),
});
export type HostStatusInput = z.infer<typeof hostStatusSchema>;

export const cancelBookingSchema = z.object({ note: z.string().trim().max(300).optional() });

export const listBookingsQuerySchema = z.preprocess(
  cleanQuery,
  z.object({
    status: z.enum(BOOKING_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
);
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;

export const bookingIdParams = idParamsSchema;
