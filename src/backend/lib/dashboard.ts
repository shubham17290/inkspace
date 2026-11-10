import type { Prisma } from "@prisma/client";
import { prisma } from "@/backend/lib/prisma";

export const dashboardBlogSelect = {
  id: true,
  title: true,
  slug: true,
  status: true,
  category: true,
  coverImage: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BlogSelect;

export type DashboardBlog = Prisma.BlogGetPayload<{
  select: typeof dashboardBlogSelect;
}>;

export async function getDashboardData(authorId: string) {
  const [profile, blogs] = await Promise.all([
    prisma.user.findUnique({
      where: { id: authorId },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    }),
    prisma.blog.findMany({
      where: { authorId },
      orderBy: { updatedAt: "desc" },
      select: dashboardBlogSelect,
    }),
  ]);

  return {
    profile,
    blogs,
    published: blogs.filter((blog) => blog.status === "PUBLISHED"),
    drafts: blogs.filter((blog) => blog.status === "DRAFT"),
  };
}
