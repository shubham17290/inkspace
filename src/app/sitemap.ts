import type { MetadataRoute } from "next";
import { getPublishedBlogs } from "@/backend/lib/blogs";

/* Querying the database means this route must never be statically cached. */
export const dynamic = "force-dynamic";

/**
 * XML sitemap for published stories. Drafts are never included (the query
 * filters to `PUBLISHED`). If the database is unreachable we still return the
 * home entry rather than failing the whole sitemap.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000";

  const entries: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
  ];

  try {
    const blogs = await getPublishedBlogs({ limit: 1000 });

    for (const blog of blogs) {
      entries.push({
        url: `${baseUrl}/blog/${blog.slug}`,
        lastModified: blog.publishedAt ?? blog.createdAt,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
  } catch (error) {
    console.error("Failed to build sitemap from published stories", error);
  }

  return entries;
}
