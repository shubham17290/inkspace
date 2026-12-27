import { unstable_cache } from "next/cache";
import { prisma } from "@/backend/lib/prisma";
import {
  PUBLIC_BLOG_TAG,
  PUBLIC_CACHE_REVALIDATE_SECONDS,
} from "@/backend/lib/public-cache";
import { getExcerpt, getReadingTimeMinutes } from "@/backend/lib/content";
import {
  publicBlogListSelect,
  type PublicBlogListItem,
} from "@/backend/lib/blogs";
import {
  resolvePage,
  resolvePageSize,
  totalPagesFor,
} from "@/backend/lib/pagination";
import { isValidUsernameFormat } from "@/backend/lib/username";

/**
 * Public author profiles (Phase 07.3/07.4). Only explicitly public
 * fields are ever selected — no email, password hash, or token state.
 * Listings are published-only by construction (status filter) and
 * paginated server-side with metadata-only selects.
 */

export const AUTHOR_PAGE_SIZE = 20;
export const AUTHOR_PAGE_SIZE_MAX = 50;

export type PublicAuthor = {
  id: string;
  name: string;
  username: string;
  bio: string | null;
  image: string | null;
  createdAt: Date;
};

const publicAuthorSelect = {
  id: true,
  name: true,
  username: true,
  bio: true,
  image: true,
  createdAt: true,
} as const;

export async function getPublicAuthor(
  username: string,
): Promise<PublicAuthor | null> {
  const normalized = username.trim().toLowerCase();
  if (!isValidUsernameFormat(normalized)) return null;
  const author = await prisma.user.findUnique({
    where: { username: normalized },
    select: publicAuthorSelect,
  });
  if (!author?.username) return null;
  return { ...author, username: author.username };
}

export type AuthorPage = {
  author: PublicAuthor;
  blogs: Array<
    PublicBlogListItem & { readingTimeMinutes: number }
  >;
  total: number;
  totalPages: number;
  page: number;
  pageSize: number;
};

export async function getAuthorPublishedPage(
  username: string,
  options?: { page?: number; pageSize?: number },
): Promise<AuthorPage | null> {
  const author = await getPublicAuthor(username);
  if (!author) return null;

  const pageSize = resolvePageSize(
    options?.pageSize,
    AUTHOR_PAGE_SIZE,
    AUTHOR_PAGE_SIZE_MAX,
  );
  const where = { authorId: author.id, status: "PUBLISHED" as const };

  const total = await prisma.blog.count({ where });
  const totalPages = totalPagesFor(total, pageSize);
  const page = resolvePage(options?.page, totalPages);

  const rows =
    total === 0
      ? []
      : await prisma.blog.findMany({
          where,
          orderBy: [
            { publishedAt: "desc" },
            { createdAt: "desc" },
            { slug: "asc" },
          ],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: publicBlogListSelect,
        });

  // One bounded, page-sized body fetch feeds both excerpts and
  // reading times; bodies are discarded immediately after mapping.
  const bodies =
    rows.length === 0
      ? []
      : await prisma.blog.findMany({
          where: { id: { in: rows.map((row) => row.id) } },
          select: { id: true, content: true },
        });
  const bodyById = new Map(bodies.map((body) => [body.id, body.content]));

  return {
    author,
    blogs: rows.map((blog) => {
      const content = bodyById.get(blog.id) ?? "";
      return {
        ...blog,
        excerpt: getExcerpt(content, 180),
        readingTimeMinutes: getReadingTimeMinutes(content),
      };
    }),
    total,
    totalPages,
    page,
    pageSize,
  };
}

export type AuthorSitemapEntry = {
  username: string;
  lastModified: Date;
};

/**
 * Authors with at least one published article, for sitemap entries
 * (Phase 07.3). `lastModified` uses the author's latest published
 * article date when available, else the profile update time.
 */
export async function getAuthorSitemapEntries({
  skip = 0,
  take = 1000,
}: { skip?: number; take?: number } = {}): Promise<AuthorSitemapEntry[]> {
  const authors = await prisma.user.findMany({
    where: {
      username: { not: null },
      blogs: { some: { status: "PUBLISHED" } },
    },
    orderBy: [{ username: "asc" }],
    skip,
    take,
    select: {
      username: true,
      updatedAt: true,
      blogs: {
        where: { status: "PUBLISHED" },
        select: { publishedAt: true, updatedAt: true },
        orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
        take: 1,
      },
    },
  });

  const entries: AuthorSitemapEntry[] = [];
  for (const author of authors) {
    if (!author.username) continue;
    const latest = author.blogs[0];
    entries.push({
      username: author.username,
      lastModified: latest?.publishedAt ?? latest?.updatedAt ?? author.updatedAt,
    });
  }
  return entries;
}


/* ── Phase 09: tagged cache reads for public author surfaces ──────────
   Same results as the direct queries; purged by the shared
   `published-blogs` tag on any blog/profile mutation. */

// Lazily constructed + typeof-guarded (see blogs.ts): importing this
// lib must never depend on a working Data Cache store.
let cachedPublicAuthorFn:
  | ((username: string) => Promise<PublicAuthor | null>)
  | null
  | undefined;
let cachedAuthorPublishedPageFn:
  | ((
      username: string,
      options?: { page?: number; pageSize?: number },
    ) => Promise<AuthorPage | null>)
  | null
  | undefined;

export async function getCachedPublicAuthor(
  username: string,
): Promise<PublicAuthor | null> {
  try {
    if (cachedPublicAuthorFn === undefined) {
      cachedPublicAuthorFn =
        typeof unstable_cache === "function"
          ? unstable_cache(
              (u: string) => getPublicAuthor(u),
              ["public-author"],
              {
                tags: [PUBLIC_BLOG_TAG],
                revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
              },
            )
          : null;
    }
    if (cachedPublicAuthorFn) return await cachedPublicAuthorFn(username);
  } catch {
    /* fall through to the direct query */
  }
  return getPublicAuthor(username);
}

export async function getCachedAuthorPublishedPage(
  username: string,
  options?: { page?: number; pageSize?: number },
): Promise<AuthorPage | null> {
  try {
    if (cachedAuthorPublishedPageFn === undefined) {
      cachedAuthorPublishedPageFn =
        typeof unstable_cache === "function"
          ? unstable_cache(
              (u: string, o?: { page?: number; pageSize?: number }) =>
                getAuthorPublishedPage(u, o),
              ["author-published-page"],
              {
                tags: [PUBLIC_BLOG_TAG],
                revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
              },
            )
          : null;
    }
    if (cachedAuthorPublishedPageFn)
      return await cachedAuthorPublishedPageFn(username, options);
  } catch {
    /* fall through to the direct query */
  }
  return getAuthorPublishedPage(username, options);
}
