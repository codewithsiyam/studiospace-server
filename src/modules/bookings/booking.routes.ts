import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { validate } from "../../middlewares/validate-request.js";
import { bookingLimiter } from "../../middlewares/rate-limit.js";
import * as c from "./booking.controller.js";
import { bookingIdParams, cancelBookingSchema, createBookingSchema, hostStatusSchema, listBookingsQuerySchema } from "./booking.validation.js";

export const bookingRouter = Router();

// Every booking endpoint requires a verified session (401 otherwise).
bookingRouter.use(authenticate);

bookingRouter.post("/", bookingLimiter, validate({ body: createBookingSchema }), c.create);
bookingRouter.get("/my-bookings", validate({ query: listBookingsQuerySchema }), c.myBookings);
bookingRouter.get("/host-requests", validate({ query: listBookingsQuerySchema }), c.hostRequests);
bookingRouter.get("/:id", validate({ params: bookingIdParams }), c.detail);
bookingRouter.patch("/:id/cancel", validate({ params: bookingIdParams, body: cancelBookingSchema }), c.cancel);
bookingRouter.patch("/:id/status", validate({ params: bookingIdParams, body: hostStatusSchema }), c.setStatus);
