import { NextResponse } from "next/server";
import { auth } from "@/backend/auth";
import { canUploadCover } from "@/backend/lib/content";
import { verifyImageSignature } from "@/backend/lib/image-signature";
import { getRateLimitKey, createRateLimiter } from "@/backend/lib/rate-limit";
import {
  isCloudinaryConfigured,
  uploadCoverImage
} from "@/backend/lib/cloudinary";
import { jsonError, jsonOk } from "@/backend/lib/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
]);

/**
 * Hard ceiling on the request body — must stay above whatever
 * `canUploadCover` enforces for `file.size`, to leave room for the multipart
 * envelope (boundary + headers + any extra fields). This is a DoS guard, not
 * the UX size limit; the UX limit lives in `canUploadCover`.
 */
const MAX_REQUEST_BYTES = 15 * 1024 * 1024; // 15 MB

// Per-user cap: generous enough for a power user.
const userRateLimiter = createRateLimiter({ max: 60, windowMs: 15 * 60_000 });
// Per-IP cap: defense against one person spinning up multiple accounts.
const ipRateLimiter = createRateLimiter({ max: 30, windowMs: 15 * 60_000 });

function tooMany(retryAfterMs: number) {
  return NextResponse.json(
    {
      success: false,
      error: "Too many uploads in a short time. Please try again later."
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, Math.ceil(retryAfterMs / 1000)))
      }
    }
  );
}

export async function POST(request: Request) {
  /* ── 1. Authentication ──────────────────────────────────────────────── */
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return jsonError("You need to sign in to upload an image.", 401);
  }

  /* ── 2. Cheap body-size pre-check (header only, no parsing) ─────────── */
  /* `Content-Length` is required: without it (chunked bodies) we cannot
     bound the payload before `formData()` buffers it all in memory, so
     reject outright instead of parsing an unbounded body. Browsers
     sending FormData always set Content-Length. */
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader === null) {
    return jsonError("The upload could not be read. Please try again.", 400);
  }
  const contentLength = Number(contentLengthHeader);
  if (!Number.isFinite(contentLength) || contentLength <= 0) {
    return jsonError("The upload could not be read. Please try again.", 400);
  }
  if (contentLength > MAX_REQUEST_BYTES) {
    return jsonError("The image exceeds the maximum size.", 413);
  }

  /* ── 3. Rate limit — MUST run before `formData()` so oversized or
        rapid-fire bodies can't exhaust memory before being throttled. ──── */
  const ip = getRateLimitKey(request, "upload");
  const userHit = userRateLimiter.hit(userId);
  if (!userHit.allowed) return tooMany(userHit.retryAfterMs);
  const ipHit = ipRateLimiter.hit(ip);
  if (!ipHit.allowed) return tooMany(ipHit.retryAfterMs);

  /* ── 4. Parse body ──────────────────────────────────────────────────── */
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
  if (file.size === 0) {
    return jsonError("The file is empty.", 400);
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return jsonError("Use a JPG, PNG, WebP, or GIF image.", 400);
  }

  /* ── 5. Shared validation (size, etc.) ──────────────────────────────── */
  const validation = canUploadCover({ size: file.size, type: file.type });
  if (!validation.ok) {
    return jsonError(validation.message ?? "Invalid image.", 400);
  }

  /* ── 6. Magic-byte verification ─────────────────────────────────────── */
  /* `file.type` is client-supplied and can lie. Verify the actual bytes.   */
  const buffer = Buffer.from(await file.arrayBuffer());
  const signature = verifyImageSignature(buffer, file.type);
  if (!signature.ok) {
    return jsonError(signature.message, 400);
  }

  /* ── 7. Cloudinary gate ─────────────────────────────────────────────── */
  /* Deliberately kept here (after validation, before upload) so invalid
     files are rejected identically whether or not Cloudinary is configured.
     An attacker probing config state still has to pass the validation
     gates — see notes. */
  if (!isCloudinaryConfigured()) {
    return jsonError(
      "Image uploads are not configured. Add your Cloudinary credentials or paste an image URL instead.",
      503
    );
  }

  /* ── 8. Upload ──────────────────────────────────────────────────────── */
  try {
    const url = await uploadCoverImage(buffer);
    return jsonOk({ url });
  } catch (error) {
    console.error("[upload] cloudinary failed", {
      userId,
      ip,
      size: file.size,
      type: file.type,
      error: error instanceof Error ? error.message : String(error)
    });
    return jsonError("The image could not be uploaded. Please try again.", 500);
  }
}

/* -------------------------------------------------------------------------- */
/*  Unsupported methods — explicit 405 with the correct `Allow` header        */
/*  (RFC 9110 §15.5.6 requires it on 405 responses).                          */
/* -------------------------------------------------------------------------- */

function methodNotAllowed() {
  return NextResponse.json(
    { success: false, error: "Method not allowed." },
    { status: 405, headers: { Allow: "POST" } }
  );
}

export {
  methodNotAllowed as GET,
  methodNotAllowed as HEAD,
  methodNotAllowed as PUT,
  methodNotAllowed as PATCH,
  methodNotAllowed as DELETE
};
