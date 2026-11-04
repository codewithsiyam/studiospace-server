import { ObjectId } from "mongodb";
import { z } from "zod";
import { AppError } from "./app-error.js";

export const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");
export const idParamsSchema = z.object({ id: objectIdString });

export function toObjectId(value: string): ObjectId {
  if (!ObjectId.isValid(value) || value.length !== 24) throw AppError.badRequest("Invalid id.");
  return new ObjectId(value);
}
