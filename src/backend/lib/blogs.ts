import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/backend/lib/prisma";
import type { BlogCategory } from "@/backend/lib/constants";
import { getExcerpt } from "@/backend/lib/content";
import {
  PUBLIC_BLOG_TAG,
  PUBLIC_CACHE_REVALIDATE_SECONDS,
} from "@/backend/lib/public-cache";

export const publicBlogSelect = {
  id: true,
  title: true,
  slug: true,
  content: true,
  coverImage: true,
  category: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  author: {
    select: {
      id: true,
      name: true,
      username: true,
      image: true,
    },
  },
  blogTags: {
    select: { tag: { select: { name: true, slug: true } } },
    orderBy: { tag: { name: "asc" } },
  },
} satisfies Prisma.BlogSelect;

export type PublicBlog = Prisma.BlogGetPayload<{
  select: typeof publicBlogSelect;
}>;

type PublishedBlogsOptions = {
  query?: string;
  category?: BlogCategory | "";
  /** Only articles carrying this tag slug (Phase 07.10/07.11). */
  tagSlug?: string;
  /** Only articles by the author with this username (Phase 07.10). */
  authorUsername?: string;
  limit?: number;
  skip?: number;
};

/** Shared filter for the list/count queries so they can never drift apart. */
function buildPublishedWhere(
  query: string | undefined,
  category: BlogCategory | "" | undefined,
  filters?: { tagSlug?: string; authorUsername?: string },
): Prisma.BlogWhereInput {
  const where: Prisma.BlogWhereInput = {
    status: "PUBLISHED",
  };

  const trimmedQuery = query?.trim();
  if (trimmedQuery) {
    where.OR = [
      { title: { contains: trimmedQuery, mode: "insensitive" } },
      { content: { contains: trimmedQuery, mode: "insensitive" } },
      {
        author: {
          is: { name: { contains: trimmedQuery, mode: "insensitive" } },
        },
      },
      // Advanced search covers tags too (Phase 07.10): a text query
      // matching a tag name/slug finds the article even when the word
      // never appears in the body.
      {
        blogTags: {
          some: {
            tag: {
              OR: [
                { name: { contains: trimmedQuery, mode: "insensitive" } },
                { slug: { contains: trimmedQuery.toLowerCase() } },
              ],
            },
          },
        },
      },
    ];
  }

  if (category) {
    where.category = category;
  }

  const tagSlug = filters?.tagSlug?.trim().toLowerCase();
  if (tagSlug) {
    where.blogTags = { some: { tag: { slug: tagSlug } } };
  }

  const authorUsername = filters?.authorUsername?.trim().toLowerCase();
  if (authorUsername) {
    where.author = { is: { username: authorUsername } };
  }

  return where;
}

export async function getPublishedBlogs({
  query,
  category,
  tagSlug,
  authorUsername,
  limit = 31,
  skip = 0,
}: PublishedBlogsOptions = {}): Promise<PublicBlog[]> {
  return prisma.blog.findMany({
    where: buildPublishedWhere(query, category, { tagSlug, authorUsername }),
    // `slug` is a unique final tiebreaker: posts sharing publishedAt and
    // createdAt (bulk imports, same-second publishes) otherwise page in
    // arbitrary order and can repeat or vanish between pages.
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }, { slug: "asc" }],
    skip,
    take: limit,
    select: publicBlogSelect,
  });
}

/** Total matching published posts — for accurate counts and pagination. */
export async function getPublishedBlogsCount({
  query,
  category,
  tagSlug,
  authorUsername,
}: Pick<
  PublishedBlogsOptions,
  "query" | "category" | "tagSlug" | "authorUsername"
> = {}): Promise<number> {
  return prisma.blog.count({
    where: buildPublishedWhere(query, category, { tagSlug, authorUsername }),
  });
}

/* ── Phase 09: tagged Data Cache reads for public listings ─────────────
   Identical queries/results to the direct functions above; the cache
   only skips re-running them while the `published-blogs` tag is fresh.
   Every blog mutation purges the tag (see lib/public-cache.ts), so
   listings never lag behind writes. The try/catch fallback keeps the
   functions correct outside a Next server context (tests/scripts),
   where unstable_cache has no store to read from. */

// unstable_cache is constructed lazily (and typeof-guarded): module
// graphs that stub `next/cache` (integration harness) or run outside a
// Next server must import this lib without crashing — the wrappers then
// degrade to the direct queries, which is the correct behavior there.
type PublishedBlogsCountArgs = Pick<
  PublishedBlogsOptions,
  "query" | "category" | "tagSlug" | "authorUsername"
>;

let cachedPublishedBlogsFn:
  | ((args: PublishedBlogsOptions) => Promise<PublicBlog[]>)
  | null
  | undefined;
let cachedPublishedBlogsCountFn:
  | ((args: PublishedBlogsCountArgs) => Promise<number>)
  | null
  | undefined;

export async function getCachedPublishedBlogs(
  args: PublishedBlogsOptions = {},
): Promise<PublicBlog[]> {
  try {
    if (cachedPublishedBlogsFn === undefined) {
      cachedPublishedBlogsFn =
        typeof unstable_cache === "function"
          ? unstable_cache(
              (a: PublishedBlogsOptions) => getPublishedBlogs(a),
              ["published-blogs-page"],
              {
                tags: [PUBLIC_BLOG_TAG],
                revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
              },
            )
          : null;
    }
    if (cachedPublishedBlogsFn) return await cachedPublishedBlogsFn(args);
  } catch {
    /* fall through to the direct query */
  }
  return getPublishedBlogs(args);
}

export async function getCachedPublishedBlogsCount(
  args: PublishedBlogsCountArgs = {},
): Promise<number> {
  try {
    if (cachedPublishedBlogsCountFn === undefined) {
      cachedPublishedBlogsCountFn =
        typeof unstable_cache === "function"
          ? unstable_cache(
              (a: PublishedBlogsCountArgs) => getPublishedBlogsCount(a),
              ["published-blogs-count"],
              {
                tags: [PUBLIC_BLOG_TAG],
                revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
              },
            )
          : null;
    }
    if (cachedPublishedBlogsCountFn)
      return await cachedPublishedBlogsCountFn(args);
  } catch {
    /* fall through to the direct query */
  }
  return getPublishedBlogsCount(args);
}

/**
 * Metadata-only projection for list surfaces (search results, author
 * archives). Deliberately excludes `content`: excerpts are attached
 * afterwards for just the visible page (see attachExcerpts), so a
 * 200 KB body is never hauled for rows that pagination discards.
 */
export const publicBlogListSelect = {
  id: true,
  title: true,
  slug: true,
  coverImage: true,
  category: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  author: {
    select: { id: true, name: true, username: true, image: true },
  },
  blogTags: {
    select: { tag: { select: { name: true, slug: true } } },
    orderBy: { tag: { name: "asc" } },
  },
} satisfies Prisma.BlogSelect;

export type PublicBlogListItem = Prisma.BlogGetPayload<{
  select: typeof publicBlogListSelect;
}> & { excerpt: string };

/**
 * Attach plain-text excerpts to a page of list rows by fetching bodies
 * for exactly those ids (bounded by the page size), then discarding
 * them. Keeps listing queries metadata-only while cards still get
 * excerpts (Phase 07.4/07.10).
 */
export async function attachExcerpts<T extends { id: string }>(
  rows: T[],
): Promise<Array<T & { excerpt: string }>> {
  if (rows.length === 0) return [];
  const bodies = await prisma.blog.findMany({
    // Status-scoped: an article unpublished between the list query and
    // this fetch must not leak its excerpt.
    where: { id: { in: rows.map((row) => row.id) }, status: "PUBLISHED" },
    select: { id: true, content: true },
  });
  const excerptById = new Map<string, string>(
    bodies.map((body) => [body.id, getExcerpt(body.content, 180)]),
  );
  return rows.map((row) => ({
    ...row,
    excerpt: excerptById.get(row.id) ?? "",
  }));
}

type SearchPublishedOptions = Omit<
  PublishedBlogsOptions,
  "limit" | "skip"
> & {
  limit?: number;
  skip?: number;
};

/**
 * Advanced public search (Phase 07.10): text match across title,
 * content, and author name (existing behavior), plus optional
 * category / tag / author filters. Published-only is enforced by the
 * shared where builder; the text query is a Prisma parameterized
 * `contains` (no raw SQL), and bodies are fetched only for the
 * returned page to build excerpts.
 */
export async function searchPublishedBlogs({
  query,
  category,
  tagSlug,
  authorUsername,
  limit = 20,
  skip = 0,
}: SearchPublishedOptions = {}): Promise<PublicBlogListItem[]> {
  // Clamp in the library layer, not just at call sites: an unbounded
  // take would haul full bodies for every row via attachExcerpts, and
  // Prisma treats negative take as from-the-end.
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit) || 20));
  const safeSkip = Math.max(0, Math.floor(skip) || 0);
  const rows = await prisma.blog.findMany({
    where: buildPublishedWhere(query, category, { tagSlug, authorUsername }),
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }, { slug: "asc" }],
    skip: safeSkip,
    take: safeLimit,
    select: publicBlogListSelect,
  });
  return attachExcerpts(rows);
}

export type PublishedBlogSummary = {
  slug: string;
  publishedAt: Date | null;
  createdAt: Date;
};

/**
 * Slim slug/date projection for the sitemap. Deliberately excludes the
 * full `content` column (up to 200 KB per post) that `getPublishedBlogs`
 * returns — the sitemap previously hauled every body just to read slugs.
 */
export async function getPublishedBlogSummaries({
  skip = 0,
  take = 1000,
}: { skip?: number; take?: number } = {}): Promise<PublishedBlogSummary[]> {
  return prisma.blog.findMany({
    where: { status: "PUBLISHED" },
    // Same unique tiebreaker as getPublishedBlogs — the sitemap batches
    // with offset pagination and needs a stable order across batches.
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }, { slug: "asc" }],
    skip,
    take,
    select: { slug: true, publishedAt: true, createdAt: true },
  });
}

export const getPublishedBlogBySlug = cache(
  async (slug: string): Promise<PublicBlog | null> => {
    if (!slug) {
      return null;
    }

    return prisma.blog.findFirst({
      where: {
        slug,
        status: "PUBLISHED",
      },
      select: publicBlogSelect,
    });
  },
);
