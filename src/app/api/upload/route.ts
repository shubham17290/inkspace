import { NextResponse } from "next/server";
import { getCurrentUser } from "@/backend/lib/session";
import { canUploadCover } from "@/backend/lib/content";
import { verifyImageSignature } from "@/backend/lib/image-signature";
import {
  getRateLimitKey,
  createLazyRateLimiter,
} from "@/backend/lib/rate-limit";
import { readRequestBodyWithLimit } from "@/backend/lib/request-body";
import {
  isCloudinaryConfigured,
  uploadImageAsset,
} from "@/backend/lib/cloudinary";
import { recordMedia } from "@/backend/lib/media";
import { logError } from "@/backend/lib/log";
import { jsonError, jsonOk } from "@/backend/lib/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

/**
 * Hard ceiling on the request body — must stay above whatever
 * `canUploadCover` enforces for `file.size`, to leave room for the multipart
 * envelope (boundary + headers + any extra fields). This is a DoS guard, not
 * the UX size limit; the UX limit lives in `canUploadCover`.
 *
 * Enforced while streaming (Phase 06.6): the body is read chunk-by-chunk
 * with a running byte counter that aborts past this cap, so memory stays
 * bounded (cap + one chunk) regardless of `Content-Length` — missing or
 * lying headers included. A present-and-oversized `Content-Length` is
 * additionally rejected up front as a cheap fast path.
 */
const MAX_REQUEST_BYTES = 15 * 1024 * 1024; // 15 MB

// Per-user cap: generous enough for a power user.
const userRateLimiter = createLazyRateLimiter("upload-user", {
  max: 60,
  windowMs: 15 * 60_000,
});
// Per-IP cap: defense against one person spinning up multiple accounts.
const ipRateLimiter = createLazyRateLimiter("upload-ip", {
  max: 30,
  windowMs: 15 * 60_000,
});

function tooMany(retryAfterMs: number) {
  return NextResponse.json(
    {
      success: false,
      error: "Too many uploads in a short time. Please try again later.",
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, Math.ceil(retryAfterMs / 1000))),
      },
    },
  );
}

export async function POST(request: Request) {
  /* ── 1. Authentication (DB-verified session; respects password-change
        invalidation from Phase 06) ───────────────────────────────────── */
  const currentUser = await getCurrentUser();
  const userId = currentUser?.id;
  if (!userId) {
    return jsonError("You need to sign in to upload an image.", 401);
  }

  /* ── 2. Cheap header fast-path: reject only when Content-Length is
        present AND already over the cap. Absence is safe now — the
        streaming reader below enforces the bound while reading. ──────── */
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
      return jsonError("The image exceeds the maximum size.", 413);
    }
  }

  /* ── 3. Rate limit — MUST run before the body is read so rapid-fire
        requests are throttled before any significant memory is spent. ─── */
  const ip = getRateLimitKey(request, "upload");
  const userHit = await userRateLimiter.hit(userId);
  if (!userHit.allowed) return tooMany(userHit.retryAfterMs);
  const ipHit = await ipRateLimiter.hit(ip);
  if (!ipHit.allowed) return tooMany(ipHit.retryAfterMs);

  /* ── 4. Stream-read the body with the byte cap enforced *during* the
        read. Oversized payloads abort mid-stream; memory is bounded by
        MAX_REQUEST_BYTES + one chunk no matter what the client sends. ─── */
  const read = await readRequestBodyWithLimit(
    request.body,
    MAX_REQUEST_BYTES,
  );
  if (!read.ok) {
    return read.reason === "too_large"
      ? jsonError("The image exceeds the maximum size.", 413)
      : jsonError("The upload could not be read. Please try again.", 400);
  }

  /* ── 5. Parse the (bounded) buffer as multipart ─────────────────────── */
  let formData: FormData;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    formData = await new Response(new Uint8Array(read.body), {
      headers: { "content-type": contentType },
    }).formData();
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

  /* ── 6. Shared validation (size, etc.) ──────────────────────────────── */
  const validation = canUploadCover({ size: file.size, type: file.type });
  if (!validation.ok) {
    return jsonError(validation.message ?? "Invalid image.", 400);
  }

  /* ── 7. Magic-byte verification ─────────────────────────────────────── */
  /* `file.type` is client-supplied and can lie. Verify the actual bytes.   */
  const buffer = Buffer.from(await file.arrayBuffer());
  const signature = verifyImageSignature(buffer, file.type);
  if (!signature.ok) {
    return jsonError(signature.message, 400);
  }

  /* ── 8. Cloudinary gate ─────────────────────────────────────────────── */
  /* Deliberately kept here (after validation, before upload) so invalid
     files are rejected identically whether or not Cloudinary is configured.
     An attacker probing config state still has to pass the validation
     gates — see notes. */
  if (!isCloudinaryConfigured()) {
    return jsonError(
      "Image uploads are not configured. Add your Cloudinary credentials or paste an image URL instead.",
      503,
    );
  }

  /* ── 9. Upload + record in the media library (Phase 07.1/07.2) ─────── */
  /* `kind=inline` marks in-body editor images; anything else is a cover. */
  const kind = formData.get("kind");
  const folder = kind === "inline" ? "inkspace/images" : "inkspace/covers";
  try {
    const asset = await uploadImageAsset(buffer, folder);

    // Metadata row for the owner's library. A recording failure must not
    // fail the upload — the image is live at the returned URL either way.
    let mediaId: string | null = null;
    try {
      const record = await recordMedia({
        userId,
        asset,
        filename: file.name ? file.name.slice(0, 255) : null,
      });
      mediaId = record.id;
    } catch (recordError) {
      logError("upload", "media record failed", {
        userId,
        error:
          recordError instanceof Error
            ? recordError.message
            : String(recordError),
      });
    }

    return jsonOk({
      url: asset.secureUrl,
      media: {
        id: mediaId,
        secureUrl: asset.secureUrl,
        publicId: asset.publicId,
        format: asset.format,
        width: asset.width,
        height: asset.height,
        bytes: asset.bytes,
      },
    });
  } catch (error) {
    logError("upload", "cloudinary failed", {
      userId,
      ip,
      size: file.size,
      type: file.type,
      error: error instanceof Error ? error.message : String(error),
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
    { status: 405, headers: { Allow: "POST" } },
  );
}

export {
  methodNotAllowed as GET,
  methodNotAllowed as HEAD,
  methodNotAllowed as PUT,
  methodNotAllowed as PATCH,
  methodNotAllowed as DELETE,
};
