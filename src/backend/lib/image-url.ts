/**
 * Render-time image delivery optimization (Phase 09).
 *
 * Article covers uploaded through InkSpace live on Cloudinary at their
 * original dimensions (often multi-megapixel phone photos). Serving
 * that original to every card/hero view wastes bandwidth and layout
 * time. When — and only when — the URL is a Cloudinary *upload* URL
 * with no transformation segment yet, this inserts a delivery
 * transformation (`w_<width>,q_auto,f_auto`): width-capped,
 * quality-auto, format-auto (WebP/AVIF where supported), still
 * delivered by Cloudinary's CDN.
 *
 * Safety properties:
 * - Pure string transform; the stored URL is never modified, so
 *   media-library ownership/deletion guards (exact URL matching
 *   against stored HTML) are unaffected.
 * - Non-Cloudinary URLs (user-supplied https covers, same-origin
 *   paths) pass through untouched — no new external hosts.
 * - Idempotent: URLs that already carry a transformation segment
 *   after `/image/upload/` are returned unchanged.
 * - Inline article-body images are deliberately NOT transformed here:
 *   the sanitizer owns their stored form, and delivery transforms
 *   must never change what deletion guards match against.
 */

const CLOUDINARY_UPLOAD_RE =
  /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/(.+)$/;
// A transformation segment begins with a known short parameter key
// followed by `_` (w_800, q_auto, f_auto, c_fill, ...).
const EXISTING_TRANSFORM_RE = /^(w|c|h|q|f|e|g|r|a|d|u|l|o|z|x|y)_/;

export function optimizeCloudinaryUrl(src: string, width: number): string {
  if (!src || !Number.isFinite(width) || width <= 0) return src;
  const match = CLOUDINARY_UPLOAD_RE.exec(src);
  if (!match) return src;
  const rest = match[1];
  if (EXISTING_TRANSFORM_RE.test(rest)) return src;
  const w = Math.round(width);
  return src.replace(
    "/image/upload/",
    `/image/upload/w_${w},q_auto,f_auto/`,
  );
}
