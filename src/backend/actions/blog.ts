"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/backend/lib/session";
import { isEmailVerificationRequired } from "@/backend/lib/env";
import { prisma } from "@/backend/lib/prisma";
import { sanitizeBlogContent } from "@/backend/lib/content";
import { revalidatePublishedContent } from "@/backend/lib/public-cache";
import { logError } from "@/backend/lib/log";
import { generateSlug, slugCandidate } from "@/backend/lib/slug";
import { MAX_SLUG_LENGTH } from "@/backend/lib/constants";
import {
  blogInputSchema,
  type BlogInput,
} from "@/backend/lib/validations/blog";
import {
  findOrCreateTags,
  normalizeTagList,
  syncBlogTags,
  type NormalizedTag,
  type TagListValidation,
} from "@/backend/lib/tags";

type BlogField =
  | "title"
  | "slug"
  | "content"
  | "coverImage"
  | "category"
  | "status"
  | "tags";

export type BlogActionResult =
  | {
      success: true;
      id: string;
      slug: string;
      status: "DRAFT" | "PUBLISHED";
      /** ISO timestamp of the saved row — the client's next concurrency token. */
      updatedAt: string;
    }
  | {
      success: false;
      message: string;
      fieldErrors?: Partial<Record<BlogField, string[]>>;
      /**
       * Present when the article row was saved but a follow-up step
       * (tag sync) failed: the fresh concurrency token, so the client
       * can re-save instead of hitting the optimistic-lock guard with
       * its now-stale token.
       */
      updatedAt?: string;
    };

export type DeleteBlogResult =
  | { success: true }
  | { success: false; message: string };

function normalizeBlogInput(input: unknown): unknown {
  if (!input || typeof input !== "object") {
    return input;
  }

  const record = input as Record<string, unknown>;
  if (typeof record.content === "string") {
    return {
      ...record,
      content: sanitizeBlogContent(record.content),
    };
  }

  return input;
}

function mapFieldErrors(
  issues: { path: PropertyKey[]; message: string }[],
): Partial<Record<BlogField, string[]>> {
  const fieldErrors: Partial<Record<BlogField, string[]>> = {};

  for (const issue of issues) {
    const field = issue.path[0];
    if (
      typeof field === "string" &&
      [
        "title",
        "slug",
        "content",
        "coverImage",
        "category",
        "status",
        "tags",
      ].includes(field)
    ) {
      const key = field as BlogField;
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
  }

  return fieldErrors;
}

/**
 * Find the first free slug by probing candidates (`base`, `base-2`, …)
 * against the unique index — one indexed lookup in the common case.
 * The previous implementation fetched *every* slug sharing the base
 * prefix (`startsWith`), which for a short base like "a" hauls back a
 * large slice of the table on every save. Probing is bounded (50 tries,
 * then a timestamped fallback) and produces identical results; the
 * callers' P2002 retry loop still covers the race where a candidate is
 * taken between probing and inserting.
 */
const MAX_SLUG_PROBES = 50;

async function resolveUniqueSlug(
  requestedSlug: string,
  title: string,
  excludeId?: string,
): Promise<string> {
  const base = requestedSlug || title;

  for (let attempt = 1; attempt <= MAX_SLUG_PROBES; attempt += 1) {
    const candidate = slugCandidate(base, attempt, MAX_SLUG_LENGTH);
    const taken = await prisma.blog.findFirst({
      where: {
        slug: candidate,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (!taken) {
      return candidate;
    }
  }

  return `${generateSlug(base, MAX_SLUG_LENGTH - 6)}-${Date.now()
    .toString()
    .slice(-5)}`;
}

function revalidateBlogViews(slug: string, previousSlug?: string | null) {
  // Phase 09: purge tagged public reads (listings/archives/RSS/sitemap)
  // alongside route revalidation — published content changed.
  revalidatePublishedContent();
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath(`/blog/${slug}`);
  if (previousSlug && previousSlug !== slug) {
    revalidatePath(`/blog/${previousSlug}`);
  }
}

type BlogWriteData = {
  title: string;
  slug: string;
  content: string;
  coverImage: string | null;
  category: BlogInput["category"];
  status: BlogInput["status"];
  publishedAt: Date | null;
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Slug resolution + insert/update is inherently racy: two concurrent
 * saves with the same title both resolve the same "unique" slug, and the
 * loser hits the DB unique constraint. Retry a bounded number of times,
 * re-resolving the slug each attempt (the winner's slug is visible by
 * then, so the next attempt gets the `-2` suffix instead of an error).
 */
const SLUG_RETRY_ATTEMPTS = 3;

async function createBlogWithUniqueSlug(
  data: BlogWriteData & { authorId: string },
  tags: NormalizedTag[] = [],
) {
  for (let attempt = 0; attempt < SLUG_RETRY_ATTEMPTS; attempt += 1) {
    const resolvedSlug = await resolveUniqueSlug(data.slug, data.title);
    try {
      // Resolve tags by id first so the article INSERT + tag links are
      // one atomic statement; a P2002 here means either the slug or a
      // brand-new tag slug lost a race — both retry cleanly.
      const tagRecords = tags.length ? await findOrCreateTags(tags) : [];
      return await prisma.blog.create({
        data: {
          ...data,
          slug: resolvedSlug,
          ...(tagRecords.length
            ? {
                blogTags: {
                  create: tagRecords.map((tag) => ({
                    tag: { connect: { id: tag.id } },
                  })),
                },
              }
            : {}),
        },
        select: { id: true, slug: true, status: true, updatedAt: true },
      });
    } catch (error) {
      if (isUniqueConstraintError(error) && attempt < SLUG_RETRY_ATTEMPTS - 1) {
        continue;
      }
      throw error;
    }
  }
  throw new Error("Unreachable: slug retry loop exhausted without a result.");
}

/** Thrown when `expectedUpdatedAt` no longer matches — someone else saved first. */
class BlogConflictError extends Error {
  constructor() {
    super("Blog was modified since it was loaded.");
    this.name = "BlogConflictError";
  }
}

/**
 * Update with optimistic concurrency: the `where` clause pins `updatedAt`
 * to the value the client loaded (or last saved), via `updateMany` whose
 * affected-row count tells us whether the row still matched. A count of
 * 0 means another tab/session saved first — we surface a conflict instead
 * of silently clobbering their version. Legacy callers without a token
 * skip the check (`expectedUpdatedAt` undefined).
 */
async function updateBlogWithUniqueSlug(
  id: string,
  data: BlogWriteData,
  expectedUpdatedAt?: Date,
) {
  for (let attempt = 0; attempt < SLUG_RETRY_ATTEMPTS; attempt += 1) {
    const resolvedSlug = await resolveUniqueSlug(data.slug, data.title, id);
    try {
      const result = await prisma.blog.updateMany({
        where: {
          id,
          ...(expectedUpdatedAt ? { updatedAt: expectedUpdatedAt } : {}),
        },
        data: { ...data, slug: resolvedSlug },
      });
      if (result.count === 0) {
        throw new BlogConflictError();
      }
      return await prisma.blog.findUniqueOrThrow({
        where: { id },
        select: { id: true, slug: true, status: true, updatedAt: true },
      });
    } catch (error) {
      if (error instanceof BlogConflictError) {
        throw error;
      }
      if (isUniqueConstraintError(error) && attempt < SLUG_RETRY_ATTEMPTS - 1) {
        continue;
      }
      throw error;
    }
  }
  throw new Error("Unreachable: slug retry loop exhausted without a result.");
}

export async function createBlogAction(
  input: unknown,
): Promise<BlogActionResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return {
      success: false,
      message: "You need to sign in to save an article.",
    };
  }

  const parsed = blogInputSchema.safeParse(normalizeBlogInput(input));
  if (!parsed.success) {
    return {
      success: false,
      message: "Please check the highlighted fields.",
      fieldErrors: mapFieldErrors(parsed.error.issues),
    };
  }

  const { title, slug, content, coverImage, category, status, tags } =
    parsed.data;
  const normalizedTags = normalizeTagList(tags);
  if (!normalizedTags.ok) {
    return {
      success: false,
      message: "Please check the highlighted fields.",
      fieldErrors: { tags: [normalizedTags.message] },
    };
  }
  if (status === "PUBLISHED" && isEmailVerificationRequired() && !currentUser.emailVerifiedAt) {
    return {
      success: false,
      message:
        "Please verify your email before publishing. Check your inbox for the verification link — drafts are unaffected.",
    };
  }
  const publishedAt = status === "PUBLISHED" ? new Date() : null;

  try {
    const blog = await createBlogWithUniqueSlug(
      {
        title,
        slug,
        content,
        coverImage: coverImage || null,
        category,
        status,
        publishedAt,
        authorId: currentUser.id,
      },
      normalizedTags.tags,
    );

    revalidateBlogViews(blog.slug);

    return {
      success: true,
      id: blog.id,
      slug: blog.slug,
      status: blog.status,
      updatedAt: blog.updatedAt.toISOString(),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        message: "That URL is already in use. Try a slightly different slug.",
        fieldErrors: {
          slug: ["That URL is already in use."],
        },
      };
    }

    logError("blog", "Failed to create blog", error);
    return {
      success: false,
      message: "We could not save this article. Please try again.",
    };
  }
}

export async function updateBlogAction(
  id: unknown,
  input: unknown,
): Promise<BlogActionResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return {
      success: false,
      message: "You need to sign in to save an article.",
    };
  }

  if (typeof id !== "string" || !id) {
    return {
      success: false,
      message: "That article could not be found.",
    };
  }

  const existing = await prisma.blog.findFirst({
    where: {
      id,
      authorId: currentUser.id,
    },
    select: {
      id: true,
      slug: true,
      status: true,
      publishedAt: true,
    },
  });

  if (!existing) {
    return {
      success: false,
      message: "That article could not be found.",
    };
  }

  const parsed = blogInputSchema.safeParse(normalizeBlogInput(input));
  if (!parsed.success) {
    return {
      success: false,
      message: "Please check the highlighted fields.",
      fieldErrors: mapFieldErrors(parsed.error.issues),
    };
  }

  const { title, slug, content, coverImage, category, status, tags } =
    parsed.data;
  const shouldSyncTags = tags !== undefined;
  const normalizedTags: TagListValidation = normalizeTagList(tags);
  if (!normalizedTags.ok) {
    return {
      success: false,
      message: "Please check the highlighted fields.",
      fieldErrors: { tags: [normalizedTags.message] },
    };
  }
  if (status === "PUBLISHED" && isEmailVerificationRequired() && !currentUser.emailVerifiedAt) {
    return {
      success: false,
      message:
        "Please verify your email before publishing. Check your inbox for the verification link — drafts are unaffected.",
    };
  }
  const publishedAt =
    status === "PUBLISHED"
      ? (existing.publishedAt ?? new Date())
      : null;

  // Optimistic-concurrency token (not part of the Zod schema — read from
  // the raw input). Absent/invalid = legacy caller, check skipped.
  const expectedRaw =
    input && typeof input === "object"
      ? (input as Record<string, unknown>).expectedUpdatedAt
      : undefined;
  const expectedUpdatedAt =
    typeof expectedRaw === "string" && !Number.isNaN(Date.parse(expectedRaw))
      ? new Date(expectedRaw)
      : undefined;

  try {
    const blog = await updateBlogWithUniqueSlug(
      existing.id,
      {
        title,
        slug,
        content,
        coverImage: coverImage || null,
        category,
        status,
        publishedAt,
      },
      expectedUpdatedAt,
    );

    // Tags sync after the guarded write: the optimistic-concurrency
    // updateMany can't nest relation writes, so associations are
    // replaced in their own retrying transaction. If that fails the
    // article itself is already saved — say so honestly instead of
    // claiming nothing happened; re-saving is idempotent.
    try {
      if (shouldSyncTags) {
        await syncBlogTags(blog.id, normalizedTags.tags);
      }
    } catch (error) {
      logError("blog", "Failed to sync blog tags", error);
      revalidateBlogViews(blog.slug, existing.slug);
      return {
        success: false,
        message:
          "The article was saved, but its tags could not be updated. Please save again.",
        updatedAt: blog.updatedAt.toISOString(),
      };
    }

    revalidateBlogViews(blog.slug, existing.slug);

    return {
      success: true,
      id: blog.id,
      slug: blog.slug,
      status: blog.status,
      updatedAt: blog.updatedAt.toISOString(),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        message: "That URL is already in use. Try a slightly different slug.",
        fieldErrors: {
          slug: ["That URL is already in use."],
        },
      };
    }

    if (error instanceof BlogConflictError) {
      return {
        success: false,
        message:
          "This article has changed since you opened the editor. Reload the page to see the latest version before saving again.",
      };
    }

    logError("blog", "Failed to update blog", error);
    return {
      success: false,
      message: "We could not save this article. Please try again.",
    };
  }
}

export async function deleteBlogAction(id: unknown): Promise<DeleteBlogResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return {
      success: false,
      message: "You need to sign in to delete an article.",
    };
  }

  if (typeof id !== "string" || !id) {
    return {
      success: false,
      message: "That article could not be found.",
    };
  }

  const blog = await prisma.blog.findFirst({
    where: {
      id,
      authorId: currentUser.id,
    },
    select: {
      id: true,
      slug: true,
    },
  });

  if (!blog) {
    return {
      success: false,
      message: "That article could not be found.",
    };
  }

  try {
    await prisma.blog.delete({
      where: { id: blog.id },
    });
  } catch (error) {
    logError("blog", "Failed to delete blog", error);
    return {
      success: false,
      message: "We could not delete this article. Please try again.",
    };
  }

  revalidateBlogViews(blog.slug);

  return { success: true };
}
