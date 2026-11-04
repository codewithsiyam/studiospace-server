import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/app-error.js";

/** Checks the real file signature, not just the client-declared MIME type. */
export function detectImageType(buf: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

export async function uploadToImgbb(file: Buffer, originalName: string) {
  if (!env.IMGBB_API_KEY) throw new AppError(503, "Image uploads are not configured on this server.", "UPLOAD_NOT_CONFIGURED");
  if (!detectImageType(file)) throw AppError.badRequest("That file is not a valid JPG, PNG or WebP image.", "INVALID_IMAGE_TYPE");

  const form = new FormData();
  form.append("image", file.toString("base64"));
  form.append("name", originalName.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 60) || "studio");

  let response: Response;
  try {
    // The API key stays on the server; it is never sent to the browser.
    response = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(env.IMGBB_API_KEY)}`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    logger.error({ err: (error as Error).message }, "imgbb request failed");
    throw new AppError(502, "The image host did not respond. Please try again.", "UPLOAD_PROVIDER_UNAVAILABLE");
  }

  const payload = (await response.json().catch(() => null)) as { success?: boolean; data?: { url?: string; display_url?: string; thumb?: { url?: string } } } | null;
  const url = payload?.data?.display_url ?? payload?.data?.url;
  if (!response.ok || !payload?.success || !url) {
    logger.error({ status: response.status }, "imgbb rejected the upload");
    throw new AppError(502, "The image host rejected the upload. Try a different image.", "UPLOAD_PROVIDER_ERROR");
  }
  return { url, thumbUrl: payload.data?.thumb?.url ?? url };
}
