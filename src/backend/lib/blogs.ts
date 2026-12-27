import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/backend/lib/prisma";
import type { BlogCategory } from "@/backend/lib/constants";

export const publicBlogSelect = {
  id: true,
  title: true,
  slug: true,
  content: true,
  coverImage: true,
  category: true,
  publishedAt: true,
  createdAt: true,
  author: {
    select: {
      id: true,
      name: true,
    },
  },
} satisfies Prisma.BlogSelect;

export type PublicBlog = Prisma.BlogGetPayload<{
  select: typeof publicBlogSelect;
}>;

type PublishedBlogsOptions = {
  query?: string;
  category?: BlogCategory | "";
  limit?: number;
  skip?: number;
};

/** Shared filter for the list/count queries so they can never drift apart. */
function buildPublishedWhere(
  query: string | undefined,
  category: BlogCategory | "" | undefined,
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
    ];
  }

  if (category) {
    where.category = category;
  }

  return where;
}

export async function getPublishedBlogs({
  query,
  category,
  limit = 31,
  skip = 0,
}: PublishedBlogsOptions = {}): Promise<PublicBlog[]> {
  return prisma.blog.findMany({
    where: buildPublishedWhere(query, category),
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
}: Pick<PublishedBlogsOptions, "query" | "category"> = {}): Promise<number> {
  return prisma.blog.count({
    where: buildPublishedWhere(query, category),
  });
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
