import { Router } from "express";
import { authenticate, requireUser } from "../../middlewares/authenticate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { sendSuccess } from "../../utils/api-response.js";
import { getDashboardSummary } from "./dashboard.service.js";

export const dashboardRouter = Router();
dashboardRouter.get("/summary", authenticate, asyncHandler(async (req, res) => sendSuccess(res, await getDashboardSummary(requireUser(req)))));
