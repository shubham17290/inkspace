import { prisma } from "@/backend/lib/prisma";
import {
  destroyImageAsset,
  isCloudinaryConfigured,
  type UploadedImageAsset,
} from "@/backend/lib/cloudinary";
import {
  resolvePage,
  resolvePageSize,
  totalPagesFor,
} from "@/backend/lib/pagination";

/**
 * Media library store (Phase 07.2). PostgreSQL holds ownership +
 * Cloudinary metadata only; binaries never touch the database.
 * Every operation is scoped by userId — another user's media is
 * indistinguishable from missing media.
 */

export const MEDIA_PAGE_SIZE = 24;
export const MEDIA_PAGE_SIZE_MAX = 60;

export type MediaRecord = {
  id: string;
  publicId: string;
  secureUrl: string;
  format: string;
  width: number | null;
  height: number | null;
  bytes: number;
  filename: string | null;
  createdAt: Date;
};

const mediaSelect = {
  id: true,
  publicId: true,
  secureUrl: true,
  format: true,
  width: true,
  height: true,
  bytes: true,
  filename: true,
  createdAt: true,
} as const;

export async function recordMedia(input: {
  userId: string;
  asset: UploadedImageAsset;
  filename?: string | null;
}): Promise<MediaRecord> {
  return prisma.media.create({
    data: {
      userId: input.userId,
      publicId: input.asset.publicId,
      secureUrl: input.asset.secureUrl,
      format: input.asset.format,
      width: input.asset.width,
      height: input.asset.height,
      bytes: input.asset.bytes,
      filename: input.filename ?? null,
    },
    select: mediaSelect,
  });
}

export async function getUserMediaPage(
  userId: string,
  options?: { page?: number; pageSize?: number; query?: string },
) {
  const pageSize = resolvePageSize(
    options?.pageSize,
    MEDIA_PAGE_SIZE,
    MEDIA_PAGE_SIZE_MAX,
  );
  const query = options?.query?.trim().slice(0, 100) ?? "";

  const where = {
    userId,
    ...(query
      ? {
          OR: [
            { filename: { contains: query, mode: "insensitive" as const } },
            { format: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const total = await prisma.media.count({ where });
  const totalPages = totalPagesFor(total, pageSize);
  const page = resolvePage(options?.page, totalPages);

  const items =
    total === 0
      ? []
      : await prisma.media.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: mediaSelect,
        });

  return { items, total, totalPages, page, pageSize };
}

/**
 * Count articles — by ANY author — whose stored HTML references this
 * asset. Scoping to the media owner would let deletion break another
 * author's published article that hotlinked the image. Matching is on
 * the Cloudinary publicId (a substring of secureUrl and of every
 * transformed variant URL, e.g. `w_800`), not the full URL. The Prisma
 * `contains` filter is a coarse pre-filter (LIKE wildcards could
 * over-match); the exact substring check in JS is authoritative, so
 * counts never overstate references.
 */
async function countArticleReferences(
  publicId: string,
): Promise<{ total: number; published: number }> {
  const candidates = await prisma.blog.findMany({
    where: {
      OR: [
        { content: { contains: publicId } },
        { coverImage: { contains: publicId } },
      ],
    },
    select: { status: true, content: true, coverImage: true },
  });
  const referenced = candidates.filter(
    (blog) =>
      blog.content.includes(publicId) ||
      (blog.coverImage?.includes(publicId) ?? false),
  );
  return {
    total: referenced.length,
    published: referenced.filter((blog) => blog.status === "PUBLISHED")
      .length,
  };
}

export type DeleteMediaResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "not_found"
        | "referenced_by_published"
        | "not_configured"
        | "provider_failed";
      publishedRefs?: number;
      totalRefs?: number;
    };

/**
 * Delete one of the user's media assets:
 * 1. ownership-scoped lookup (foreign media = not_found),
 * 2. refuse while a *published* article references the URL (deleting
 *    would silently break live articles; draft-only references do not
 *    block, per product policy — the author can re-upload),
 * 3. destroy the Cloudinary asset (not-found counts as success so a
 *    retry after a partial failure converges),
 * 4. delete the metadata row.
 * Provider failures keep the row so the operation stays retryable.
 */
export async function deleteUserMedia(input: {
  mediaId: string;
  userId: string;
}): Promise<DeleteMediaResult> {
  const media = await prisma.media.findFirst({
    where: { id: input.mediaId, userId: input.userId },
    select: { id: true, publicId: true, secureUrl: true },
  });
  if (!media) {
    return { ok: false, reason: "not_found" };
  }

  const refs = await countArticleReferences(media.publicId);
  if (refs.published > 0) {
    return {
      ok: false,
      reason: "referenced_by_published",
      publishedRefs: refs.published,
      totalRefs: refs.total,
    };
  }

  if (!isCloudinaryConfigured()) {
    return { ok: false, reason: "not_configured" };
  }

  // Re-check immediately before destroying: an article referencing the
  // asset may have been published since the first count. (Still not
  // atomic with the provider call, but it narrows the window to the
  // destroy request itself.)
  const recheck = await countArticleReferences(media.publicId);
  if (recheck.published > 0) {
    return {
      ok: false,
      reason: "referenced_by_published",
      publishedRefs: recheck.published,
      totalRefs: recheck.total,
    };
  }

  let destroyed = false;
  try {
    destroyed = await destroyImageAsset(media.publicId);
  } catch {
    destroyed = false;
  }
  if (!destroyed) {
    return { ok: false, reason: "provider_failed" };
  }

  // deleteMany: a concurrent delete of the same row is success, not a
  // P2025 500.
  await prisma.media.deleteMany({ where: { id: media.id } });
  return { ok: true };
}
