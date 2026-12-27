import type { MetadataRoute } from "next";
import { getPublishedBlogSummaries } from "@/backend/lib/blogs";
import { getAuthorSitemapEntries } from "@/backend/lib/authors";
import { getSiteUrl } from "@/backend/lib/constants";

/* Querying the database means this route must never be statically cached. */
export const dynamic = "force-dynamic";

/**
 * XML sitemap for published stories. Drafts are never included (the query
 * filters to `PUBLISHED`). If the database is unreachable we still return the
 * home entry rather than failing the whole sitemap.
 *
 * Batches through all published posts in pages of 1000 using the slim
 * slug/date projection — previously this silently truncated at the first
 * 1000 posts and loaded every full article body to do it.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();

  const entries: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
  ];

  try {
    const BATCH_SIZE = 1000;
    let skip = 0;
    for (;;) {
      const batch = await getPublishedBlogSummaries({
        skip,
        take: BATCH_SIZE,
      });

      for (const blog of batch) {
        entries.push({
          url: `${baseUrl}/blog/${blog.slug}`,
          lastModified: blog.publishedAt ?? blog.createdAt,
          changeFrequency: "weekly",
          priority: 0.7,
        });
      }

      if (batch.length < BATCH_SIZE) {
        break;
      }
      skip += batch.length;
    }
  } catch (error) {
    console.error("Failed to build sitemap from published stories", error);
  }

  // Author profiles with at least one published story (Phase 07.3).
  // Draft-only authors and username-less accounts are excluded.
  try {
    const BATCH_SIZE = 1000;
    let skip = 0;
    for (;;) {
      const batch = await getAuthorSitemapEntries({ skip, take: BATCH_SIZE });
      for (const author of batch) {
        entries.push({
          url: `${baseUrl}/author/${author.username}`,
          lastModified: author.lastModified,
          changeFrequency: "weekly",
          priority: 0.5,
        });
      }
      if (batch.length < BATCH_SIZE) {
        break;
      }
      skip += batch.length;
    }
  } catch (error) {
    console.error("Failed to build sitemap author entries", error);
  }

  return entries;
}
