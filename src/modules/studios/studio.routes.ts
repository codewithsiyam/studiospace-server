import { Router } from "express";
import { authenticate, optionalAuth } from "../../middlewares/authenticate.js";
import { validate } from "../../middlewares/validate-request.js";
import { availabilityLimiter } from "../../middlewares/rate-limit.js";
import * as c from "./studio.controller.js";
import {
  availabilityQuerySchema,
  createStudioSchema,
  listStudiosQuerySchema,
  matchQuerySchema,
  studioIdParams,
  updateStudioSchema,
} from "./studio.validation.js";

export const studioRouter = Router();

// Static paths must be declared before "/:id".
studioRouter.get("/", validate({ query: listStudiosQuerySchema }), c.list);
studioRouter.get("/featured", c.featured);
studioRouter.get("/categories", c.categories);
studioRouter.get("/match", validate({ query: matchQuerySchema }), c.match);
studioRouter.get("/my-listings", authenticate, c.myListings);

studioRouter.post("/", authenticate, validate({ body: createStudioSchema }), c.create);

studioRouter.get("/:id", optionalAuth, validate({ params: studioIdParams }), c.detail);
studioRouter.get("/:id/availability", availabilityLimiter, validate({ params: studioIdParams, query: availabilityQuerySchema }), c.availability);
studioRouter.patch("/:id", authenticate, validate({ params: studioIdParams, body: updateStudioSchema }), c.update);
studioRouter.put("/:id", authenticate, validate({ params: studioIdParams, body: updateStudioSchema }), c.update);
studioRouter.delete("/:id", authenticate, validate({ params: studioIdParams }), c.remove);
