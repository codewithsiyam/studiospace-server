import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { sendSuccess } from "../../utils/api-response.js";
import { requireUser } from "../../middlewares/authenticate.js";
import { validated } from "../../middlewares/validate-request.js";
import * as service from "./studio.service.js";
import * as bookingService from "../bookings/booking.service.js";
import type { CreateStudioInput, ListStudiosQuery, UpdateStudioInput } from "./studio.validation.js";
import type { ActivitySlug } from "../../constants.js";

export const list = asyncHandler(async (_req: Request, res: Response) => {
  const { items, meta } = await service.listStudios(validated<ListStudiosQuery>(res, "query"));
  sendSuccess(res, items, { meta });
});

export const featured = asyncHandler(async (_req, res) => sendSuccess(res, await service.getFeatured()));
export const categories = asyncHandler(async (_req, res) => sendSuccess(res, await service.getCategoryCounts()));

export const match = asyncHandler(async (_req, res) => {
  const { activity } = validated<{ activity: ActivitySlug }>(res, "query");
  sendSuccess(res, await service.matchByActivity(activity));
});

export const detail = asyncHandler(async (req, res) => {
  const { id } = validated<{ id: string }>(res, "params");
  sendSuccess(res, await service.getStudioDetail(id, req.authUser));
});

export const myListings = asyncHandler(async (req, res) => sendSuccess(res, await service.getMyListings(requireUser(req))));

export const create = asyncHandler(async (req, res) => {
  const studio = await service.createStudio(requireUser(req), validated<CreateStudioInput>(res, "body"));
  sendSuccess(res, studio, { status: 201 });
});

export const update = asyncHandler(async (req, res) => {
  const { id } = validated<{ id: string }>(res, "params");
  sendSuccess(res, await service.updateStudio(requireUser(req), id, validated<UpdateStudioInput>(res, "body")));
});

export const remove = asyncHandler(async (req, res) => {
  const { id } = validated<{ id: string }>(res, "params");
  await service.deleteStudio(requireUser(req), id);
  sendSuccess(res, { deleted: true });
});

export const availability = asyncHandler(async (_req, res) => {
  const { id } = validated<{ id: string }>(res, "params");
  const { from, to } = validated<{ from?: string; to?: string }>(res, "query");
  sendSuccess(res, await bookingService.getAvailability(id, from, to));
});
