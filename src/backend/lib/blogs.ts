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
};

export async function getPublishedBlogs({
  query,
  category,
  limit = 31,
}: PublishedBlogsOptions = {}): Promise<PublicBlog[]> {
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

  return prisma.blog.findMany({
    where,
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: limit,
    select: publicBlogSelect,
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
