import { getSiteUrl } from "@/backend/lib/constants";
import { buildRssFeed, getCachedFeedItems, resolveFeedLimit } from "@/backend/lib/rss";
import { logError } from "@/backend/lib/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * RSS 2.0 feed (Phase 07.5) at /feed.xml. Published articles only
 * (enforced in getFeedItems), most recent first, size clamped by
 * FEED_ITEM_LIMIT (default 20, max 50). Publicly cacheable — this is
 * fully public content; private/draft data never reaches the query.
 */
export async function GET() {
  const limit = resolveFeedLimit(process.env.FEED_ITEM_LIMIT);

  let xml: string;
  try {
    const items = await getCachedFeedItems(limit);
    xml = buildRssFeed({ siteUrl: getSiteUrl(), items });
  } catch (error) {
    logError("feed", "failed to build RSS feed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return new Response("Feed temporarily unavailable.", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control":
        "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
