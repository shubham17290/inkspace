import type { Prisma } from "@prisma/client";
import { prisma } from "@/backend/lib/prisma";
import {
  resolvePage,
  resolvePageSize,
  totalPagesFor,
} from "@/backend/lib/pagination";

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

export type DashboardTab = "published" | "drafts";

/** Default dashboard page size; hard maximum enforced regardless of input. */
export const DASHBOARD_PAGE_SIZE = 20;
export const DASHBOARD_PAGE_SIZE_MAX = 50;

/**
 * Writer-dashboard data with server-side pagination (Phase 06.5).
 *
 * Only the active tab's current page is fetched — metadata-only select
 * (never article content) — plus exact per-status counts for the stat
 * cards and tab badges. Ordering is stable (`updatedAt` desc with `id`
 * desc tiebreaker) so rows can't skip or duplicate across pages.
 * `page` is clamped into range; an out-of-range request lands on the
 * nearest real page instead of showing a phantom empty one.
 */
export async function getDashboardData(
  authorId: string,
  options?: { tab?: DashboardTab; page?: number; pageSize?: number },
) {
  const tab = options?.tab ?? "published";
  const pageSize = resolvePageSize(
    options?.pageSize,
    DASHBOARD_PAGE_SIZE,
    DASHBOARD_PAGE_SIZE_MAX,
  );

  const [profile, publishedCount, draftsCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: authorId },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        emailVerifiedAt: true,
        createdAt: true,
      },
    }),
    prisma.blog.count({ where: { authorId, status: "PUBLISHED" } }),
    prisma.blog.count({ where: { authorId, status: "DRAFT" } }),
  ]);

  const activeCount = tab === "drafts" ? draftsCount : publishedCount;
  const totalPages = totalPagesFor(activeCount, pageSize);
  const page = resolvePage(options?.page, totalPages);

  const blogs =
    activeCount === 0
      ? []
      : await prisma.blog.findMany({
          where: {
            authorId,
            status: tab === "drafts" ? "DRAFT" : "PUBLISHED",
          },
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: dashboardBlogSelect,
        });

  return {
    profile,
    blogs,
    publishedCount,
    draftsCount,
    tab,
    page,
    pageSize,
    totalPages,
  };
}
