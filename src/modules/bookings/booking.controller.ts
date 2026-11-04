import { asyncHandler } from "../../utils/async-handler.js";
import { sendSuccess } from "../../utils/api-response.js";
import { requireUser } from "../../middlewares/authenticate.js";
import { validated } from "../../middlewares/validate-request.js";
import * as service from "./booking.service.js";
import type { CreateBookingInput, HostStatusInput, ListBookingsQuery } from "./booking.validation.js";

export const create = asyncHandler(async (req, res) => {
  const booking = await service.createBooking(requireUser(req), validated<CreateBookingInput>(res, "body"));
  sendSuccess(res, booking, { status: 201 });
});

export const myBookings = asyncHandler(async (req, res) => {
  const { items, meta } = await service.listMyBookings(requireUser(req), validated<ListBookingsQuery>(res, "query"));
  sendSuccess(res, items, { meta });
});

export const hostRequests = asyncHandler(async (req, res) => {
  const { items, meta } = await service.listHostRequests(requireUser(req), validated<ListBookingsQuery>(res, "query"));
  sendSuccess(res, items, { meta });
});

export const detail = asyncHandler(async (req, res) => {
  const { id } = validated<{ id: string }>(res, "params");
  sendSuccess(res, await service.getBooking(requireUser(req), id));
});

export const cancel = asyncHandler(async (req, res) => {
  const { id } = validated<{ id: string }>(res, "params");
  const { note } = validated<{ note?: string }>(res, "body");
  sendSuccess(res, await service.cancelOwnBooking(requireUser(req), id, note));
});

export const setStatus = asyncHandler(async (req, res) => {
  const { id } = validated<{ id: string }>(res, "params");
  sendSuccess(res, await service.updateStatusAsHost(requireUser(req), id, validated<HostStatusInput>(res, "body")));
});
