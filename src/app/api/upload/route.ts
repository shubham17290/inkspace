import { NextResponse } from "next/server";
import { auth } from "@/backend/auth";
import { canUploadCover } from "@/backend/lib/content";
import { verifyImageSignature } from "@/backend/lib/image-signature";
import { getRateLimitKey, createRateLimiter } from "@/backend/lib/rate-limit";
import {
  isCloudinaryConfigured,
  uploadCoverImage,
} from "@/backend/lib/cloudinary";
import { jsonError, jsonOk } from "@/backend/lib/api-response";

export const runtime = "nodejs";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

// 60 uploads / 15 minutes / user.
const uploadRateLimiter = createRateLimiter({ max: 60, windowMs: 15 * 60_000 });

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return jsonError("You need to sign in to upload an image.", 401);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("The upload could not be read.", 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return jsonError("Choose an image file to upload.", 400);
  }

  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return jsonError("Use a JPG, PNG, WebP, or GIF image.", 400);
  }

  const validation = canUploadCover({ size: file.size, type: file.type });
  if (!validation.ok) {
    return jsonError(validation.message ?? "Invalid image.", 400);
  }

  const rateKey = session.user.id ?? getRateLimitKey(request, "upload");
  const attempt = uploadRateLimiter.hit(rateKey);
  if (!attempt.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many uploads in a short time. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil(attempt.retryAfterMs / 1000)) },
      },
    );
  }

  // Verify the actual file bytes — file.type is client-supplied and may lie.
  const buffer = Buffer.from(await file.arrayBuffer());
  const signature = verifyImageSignature(buffer, file.type);
  if (!signature.ok) {
    return jsonError(signature.message, 400);
  }

  // Everything upstream (401/400/429) is validated before the environment
  // gate: invalid files are rejected identically whether or not Cloudinary
  // is configured, and valid files get the graceful 503 when it is not.
  if (!isCloudinaryConfigured()) {
    return jsonError(
      "Image uploads are not configured. Add your Cloudinary credentials or paste an image URL instead.",
      503,
    );
  }

  try {
    const url = await uploadCoverImage(buffer);
    return jsonOk({ url });
  } catch (error) {
    console.error("Cloudinary upload failed", error);
    return jsonError("The image could not be uploaded. Please try again.", 500);
  }
}

// Make unsupported methods explicit and consistent.
export async function GET() {
  return jsonError("Method not allowed.", 405);
}
