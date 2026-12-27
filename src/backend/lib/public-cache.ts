import { revalidateTag } from "next/cache";

/**
 * Shared cache tag for all PUBLIC published-content reads (Phase 09):
 * homepage listings, author archives, RSS items, sitemap entries.
 * Every blog mutation (create / update / publish / unpublish / delete)
 * and profile change purges the tag, so public surfaces never serve
 * content the writer has already changed. The 3600s `revalidate`
 * backstop on readers only caps damage from a missed purge path.
 *
 * Only published, public projections are ever cached under this tag —
 * drafts, dashboard data, sessions, and previews are never cached here.
 * The article page itself stays `force-dynamic` (single indexed slug
 * lookup; freshness beats the micro-win).
 */
export const PUBLIC_BLOG_TAG = "published-blogs";

/** Backstop TTL (seconds) for tagged public reads. */
export const PUBLIC_CACHE_REVALIDATE_SECONDS = 3600;

/**
 * Purge every tagged public read. Safe to call outside a request
 * context (integration tests run actions directly): Next's cache API
 * throws there, and the correct behavior in that environment is a
 * no-op — direct queries are already the fallback path.
 */
export function revalidatePublishedContent(): void {
  try {
    revalidateTag(PUBLIC_BLOG_TAG);
  } catch {
    /* no incremental-cache context (tests/scripts) */
  }
}
