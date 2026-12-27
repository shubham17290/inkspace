import {
  FEED_DEFAULT_LIMIT,
  FEED_MAX_LIMIT,
  SITE_DESCRIPTION,
  SITE_NAME,
} from "@/backend/lib/constants";
import { unstable_cache } from "next/cache";
import { getExcerpt } from "@/backend/lib/content";
import {
  PUBLIC_BLOG_TAG,
  PUBLIC_CACHE_REVALIDATE_SECONDS,
} from "@/backend/lib/public-cache";

/**
 * RSS 2.0 feed (Phase 07.5): pure XML builder + the published-only
 * query behind it. Author names ride in <dc:creator> so email
 * addresses are never exposed in the feed.
 */

export type RssItem = {
  title: string;
  slug: string;
  description: string;
  publishedAt: Date;
  authorName: string;
  category: string;
  tags: string[];
};

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Parse + clamp the FEED_ITEM_LIMIT env value (default 20, max 50). */
export function resolveFeedLimit(raw: string | undefined): number {
  if (raw === undefined) return FEED_DEFAULT_LIMIT;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return FEED_DEFAULT_LIMIT;
  return Math.min(FEED_MAX_LIMIT, parsed);
}

export function buildRssFeed(input: {
  siteUrl: string;
  title?: string;
  description?: string;
  language?: string;
  items: RssItem[];
}): string {
  const siteUrl = input.siteUrl.replace(/\/+$/, "");
  const title = input.title ?? SITE_NAME;
  const description = input.description ?? SITE_DESCRIPTION;
  const language = input.language ?? "en";

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    "  <channel>",
    `    <title>${escapeXml(title)}</title>`,
    `    <link>${escapeXml(siteUrl)}</link>`,
    `    <description>${escapeXml(description)}</description>`,
    `    <language>${escapeXml(language)}</language>`,
  ];

  if (input.items.length > 0) {
    const latest = input.items.reduce(
      (max, item) => (item.publishedAt > max ? item.publishedAt : max),
      input.items[0].publishedAt,
    );
    lines.push(
      `    <lastBuildDate>${latest.toUTCString()}</lastBuildDate>`,
    );
  }

  for (const item of input.items) {
    const url = `${siteUrl}/blog/${item.slug}`;
    lines.push("    <item>");
    lines.push(`      <title>${escapeXml(item.title)}</title>`);
    lines.push(`      <link>${escapeXml(url)}</link>`);
    lines.push(
      `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
    );
    lines.push(
      `      <description>${escapeXml(item.description)}</description>`,
    );
    lines.push(
      `      <pubDate>${item.publishedAt.toUTCString()}</pubDate>`,
    );
    lines.push(
      `      <dc:creator>${escapeXml(item.authorName)}</dc:creator>`,
    );
    if (item.category) {
      lines.push(
        `      <category>${escapeXml(item.category)}</category>`,
      );
    }
    for (const tag of item.tags) {
      lines.push(`      <category>${escapeXml(tag)}</category>`);
    }
    lines.push("    </item>");
  }

  lines.push("  </channel>", "</rss>", "");
  return lines.join("\n");
}

export async function getFeedItems(limit: number): Promise<RssItem[]> {
  const { prisma } = await import("@/backend/lib/prisma");
  const rows = await prisma.blog.findMany({
    where: { status: "PUBLISHED" },
    // Same stable ordering as the public listings (unique slug tiebreak).
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }, { slug: "asc" }],
    take: limit,
    select: {
      title: true,
      slug: true,
      content: true,
      category: true,
      publishedAt: true,
      createdAt: true,
      author: { select: { name: true } },
      blogTags: {
        select: { tag: { select: { name: true } } },
        orderBy: { tag: { name: "asc" } },
      },
    },
  });

  return rows.map((row) => ({
    title: row.title,
    slug: row.slug,
    description: getExcerpt(row.content, 200),
    publishedAt: row.publishedAt ?? row.createdAt,
    authorName: row.author.name,
    category: row.category,
    tags: row.blogTags.map((link) => link.tag.name),
  }));
}


/* ── Phase 09: tagged cache read for feed items ───────────────────────
   The feed route already sends HTTP cache headers; this additionally
   avoids rebuilding items at the origin on edge-cache misses. */

// Lazily constructed + typeof-guarded (see blogs.ts).
let cachedFeedItemsFn: ((limit: number) => Promise<RssItem[]>) | null | undefined;

export async function getCachedFeedItems(limit: number): Promise<RssItem[]> {
  try {
    if (cachedFeedItemsFn === undefined) {
      cachedFeedItemsFn =
        typeof unstable_cache === "function"
          ? unstable_cache(
              (n: number) => getFeedItems(n),
              ["rss-feed-items"],
              {
                tags: [PUBLIC_BLOG_TAG],
                revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
              },
            )
          : null;
    }
    if (cachedFeedItemsFn) return await cachedFeedItemsFn(limit);
  } catch {
    /* fall through to the direct query */
  }
  return getFeedItems(limit);
}
