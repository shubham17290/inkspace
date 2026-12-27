import { prisma } from "@/backend/lib/prisma";
import { generateAuthToken, hashAuthToken } from "@/backend/lib/auth-tokens";
import { PREVIEW_LINK_TTL_MS } from "@/backend/lib/constants";

/**
 * Draft preview links (Phase 07.9). Same token hygiene as password
 * reset, different lifecycle: a preview token is a *view* capability
 * that stays valid until it expires or is revoked (it is not consumed
 * by viewing), because authors share it with editors/reviewers who may
 * open it more than once. At most one active token exists per article:
 * issuing a new link revokes the previous one atomically, and revoking
 * is a single conditional update — replay after revoke/expiry fails.
 * Only SHA-256 hashes are stored; raw tokens are never logged.
 */

export type IssuedPreviewLink = {
  rawToken: string;
  expiresAt: Date;
};

export async function issuePreviewLink(input: {
  blogId: string;
  userId: string;
}): Promise<IssuedPreviewLink> {
  const rawToken = generateAuthToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PREVIEW_LINK_TTL_MS);

  await prisma.$transaction([
    prisma.blogPreviewToken.updateMany({
      where: { blogId: input.blogId, revokedAt: null },
      data: { revokedAt: now },
    }),
    prisma.blogPreviewToken.create({
      data: {
        blogId: input.blogId,
        userId: input.userId,
        tokenHash: hashAuthToken(rawToken),
        expiresAt,
      },
    }),
  ]);

  return { rawToken, expiresAt };
}

/** Revoke the active preview link for an article (owner-scoped). */
export async function revokePreviewLink(input: {
  blogId: string;
  userId: string;
}): Promise<boolean> {
  const result = await prisma.blogPreviewToken.updateMany({
    where: {
      blogId: input.blogId,
      userId: input.userId,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
  return result.count > 0;
}

/** Expiry of the currently active link (for UI status), or null. */
export async function getActivePreviewLink(input: {
  blogId: string;
  userId: string;
}): Promise<{ expiresAt: Date } | null> {
  const row = await prisma.blogPreviewToken.findFirst({
    where: {
      blogId: input.blogId,
      userId: input.userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { expiresAt: true },
    orderBy: { createdAt: "desc" },
  });
  return row ?? null;
}

export type PreviewBlog = {
  id: string;
  title: string;
  slug: string;
  content: string;
  coverImage: string | null;
  category: string;
  status: "DRAFT" | "PUBLISHED";
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  author: { name: string; username: string | null };
  expiresAt: Date;
};

const previewBlogSelect = {
  id: true,
  title: true,
  slug: true,
  content: true,
  coverImage: true,
  category: true,
  status: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { name: true, username: true } },
} as const;

/**
 * Resolve a raw preview token to the article it unlocks, or null when
 * the token is unknown, revoked, or expired. Lookup is by hash only;
 * the blog row itself carries no marker that it was reached via preview.
 */
export async function getPreviewBlog(
  rawToken: string,
): Promise<PreviewBlog | null> {
  if (!rawToken) return null;
  const row = await prisma.blogPreviewToken.findUnique({
    where: { tokenHash: hashAuthToken(rawToken) },
    select: {
      expiresAt: true,
      revokedAt: true,
      blog: { select: previewBlogSelect },
    },
  });
  if (!row || row.revokedAt !== null) return null;
  if (row.expiresAt.getTime() <= Date.now()) return null;
  return { ...row.blog, expiresAt: row.expiresAt };
}
