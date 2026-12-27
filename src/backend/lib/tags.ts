import type { Prisma } from "@prisma/client";
import { generateSlug } from "@/backend/lib/slug";

/**
 * Article tags (Phase 07.11). Pure validation/slug helpers plus the
 * find-or-create + association sync used by the blog write actions.
 * Slugs are globally unique; the display name keeps the casing of
 * whichever author created the tag first.
 */

import {
  MAX_TAGS_PER_ARTICLE,
  MAX_TAG_NAME_LENGTH,
  MAX_TAG_SLUG_LENGTH,
} from "@/backend/lib/constants";

export { MAX_TAGS_PER_ARTICLE, MAX_TAG_NAME_LENGTH, MAX_TAG_SLUG_LENGTH };

export type NormalizedTag = { name: string; slug: string };

export type TagListValidation =
  | { ok: true; tags: NormalizedTag[] }
  | { ok: false; message: string };

/**
 * Validate + normalize a raw tag list from the client: trims, collapses
 * whitespace, rejects names that produce no slug characters, dedupes by
 * slug (first casing wins), and enforces the per-article cap.
 */
export function normalizeTagList(input: unknown): TagListValidation {
  if (input === undefined || input === null) {
    return { ok: true, tags: [] };
  }
  if (!Array.isArray(input)) {
    return { ok: false, message: "Tags must be a list." };
  }
  if (input.length > MAX_TAGS_PER_ARTICLE) {
    return {
      ok: false,
      message: `An article can have at most ${MAX_TAGS_PER_ARTICLE} tags.`,
    };
  }

  const bySlug = new Map<string, NormalizedTag>();
  for (const raw of input) {
    if (typeof raw !== "string") {
      return { ok: false, message: "Each tag must be text." };
    }
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) continue;
    if (name.length > MAX_TAG_NAME_LENGTH) {
      return {
        ok: false,
        message: `Tags must be ${MAX_TAG_NAME_LENGTH} characters or fewer.`,
      };
    }
    // Control characters have no place in a display name or slug.
    if (/[\u0000-\u001f\u007f]/.test(name)) {
      return { ok: false, message: "Tags contain invalid characters." };
    }
    const slug = generateSlug(name, MAX_TAG_SLUG_LENGTH);
    if (slug === "untitled") {
      return {
        ok: false,
        message: "Tags need at least one letter or number.",
      };
    }
    if (!bySlug.has(slug)) {
      bySlug.set(slug, { name, slug });
    }
  }
  return { ok: true, tags: [...bySlug.values()] };
}

type TagRecord = { id: string; name: string; slug: string };

/**
 * Find-or-create every tag (upsert by unique slug). Concurrent authors
 * creating the same tag race on the unique index; callers wrap sync in
 * a bounded P2002 retry (see syncBlogTags).
 */
async function resolveTags(
  tx: Prisma.TransactionClient,
  tags: NormalizedTag[],
): Promise<TagRecord[]> {
  const resolved: TagRecord[] = [];
  for (const tag of tags) {
    const record = await tx.tag.upsert({
      where: { slug: tag.slug },
      create: { name: tag.name, slug: tag.slug },
      update: {},
      select: { id: true, name: true, slug: true },
    });
    resolved.push(record);
  }
  return resolved;
}

/**
 * Non-transactional find-or-create used on the create path, where tags
 * are then connected to the new article by id inside the same INSERT.
 * Sequential upserts; a concurrent creator racing the same new slug
 * surfaces P2002 to the caller's retry loop.
 */
export async function findOrCreateTags(
  tags: NormalizedTag[],
): Promise<TagRecord[]> {
  const { prisma } = await import("@/backend/lib/prisma");
  const resolved: TagRecord[] = [];
  for (const tag of tags) {
    resolved.push(
      await prisma.tag.upsert({
        where: { slug: tag.slug },
        create: { name: tag.name, slug: tag.slug },
        update: {},
        select: { id: true, name: true, slug: true },
      }),
    );
  }
  return resolved;
}

const TAG_SYNC_ATTEMPTS = 3;

/**
 * Replace a blog's tag associations inside a transaction. Retries on
 * unique-constraint races (two authors creating the same new tag at the
 * same moment). Throws after the bounded retries so the caller can
 * surface an honest error instead of silently dropping tags.
 */
export async function syncBlogTags(
  blogId: string,
  tags: NormalizedTag[],
): Promise<void> {
  const { prisma } = await import("@/backend/lib/prisma");
  const { Prisma } = await import("@prisma/client");
  for (let attempt = 0; attempt < TAG_SYNC_ATTEMPTS; attempt += 1) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.blogTag.deleteMany({ where: { blogId } });
        if (tags.length === 0) return;
        const resolved = await resolveTags(tx, tags);
        await tx.blogTag.createMany({
          data: resolved.map((tag) => ({ blogId, tagId: tag.id })),
          skipDuplicates: true,
        });
      });
      return;
    } catch (error) {
      const isUniqueRace =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002";
      if (!isUniqueRace || attempt === TAG_SYNC_ATTEMPTS - 1) {
        throw error;
      }
    }
  }
}
