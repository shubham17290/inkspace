"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { auth } from "@/backend/auth";
import { prisma } from "@/backend/lib/prisma";
import { sanitizeBlogContent } from "@/backend/lib/content";
import { buildUniqueSlug, generateSlug } from "@/backend/lib/slug";
import { MAX_SLUG_LENGTH } from "@/backend/lib/constants";
import { blogInputSchema } from "@/backend/lib/validations/blog";

type BlogField =
  | "title"
  | "slug"
  | "content"
  | "coverImage"
  | "category"
  | "status";

export type BlogActionResult =
  | {
      success: true;
      id: string;
      slug: string;
      status: "DRAFT" | "PUBLISHED";
    }
  | {
      success: false;
      message: string;
      fieldErrors?: Partial<Record<BlogField, string[]>>;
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
      ].includes(field)
    ) {
      const key = field as BlogField;
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
  }

  return fieldErrors;
}

async function resolveUniqueSlug(
  requestedSlug: string,
  title: string,
  excludeId?: string,
): Promise<string> {
  const base = requestedSlug || title;
  const baseSlug = generateSlug(base, MAX_SLUG_LENGTH);

  const existing = await prisma.blog.findMany({
    where: {
      slug: { startsWith: baseSlug },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { slug: true },
  });

  return buildUniqueSlug(
    base,
    existing.map((blog) => blog.slug),
    MAX_SLUG_LENGTH,
  );
}

function revalidateBlogViews(slug: string, previousSlug?: string | null) {
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath(`/blog/${slug}`);
  if (previousSlug && previousSlug !== slug) {
    revalidatePath(`/blog/${previousSlug}`);
  }
}

export async function createBlogAction(
  input: unknown,
): Promise<BlogActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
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

  const { title, slug, content, coverImage, category, status } = parsed.data;
  const resolvedSlug = await resolveUniqueSlug(slug, title);
  const publishedAt = status === "PUBLISHED" ? new Date() : null;

  try {
    const blog = await prisma.blog.create({
      data: {
        title,
        slug: resolvedSlug,
        content,
        coverImage: coverImage || null,
        category,
        status,
        publishedAt,
        authorId: session.user.id,
      },
      select: {
        id: true,
        slug: true,
        status: true,
      },
    });

    revalidateBlogViews(blog.slug);

    return {
      success: true,
      id: blog.id,
      slug: blog.slug,
      status: blog.status,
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

    console.error("Failed to create blog", error);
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
  const session = await auth();
  if (!session?.user?.id) {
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
      authorId: session.user.id,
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

  const { title, slug, content, coverImage, category, status } = parsed.data;
  const resolvedSlug = await resolveUniqueSlug(slug, title, existing.id);
  const publishedAt =
    status === "PUBLISHED"
      ? (existing.publishedAt ?? new Date())
      : null;

  try {
    const blog = await prisma.blog.update({
      where: { id: existing.id },
      data: {
        title,
        slug: resolvedSlug,
        content,
        coverImage: coverImage || null,
        category,
        status,
        publishedAt,
      },
      select: {
        id: true,
        slug: true,
        status: true,
      },
    });

    revalidateBlogViews(blog.slug, existing.slug);

    return {
      success: true,
      id: blog.id,
      slug: blog.slug,
      status: blog.status,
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

    console.error("Failed to update blog", error);
    return {
      success: false,
      message: "We could not save this article. Please try again.",
    };
  }
}

export async function deleteBlogAction(id: unknown): Promise<DeleteBlogResult> {
  const session = await auth();
  if (!session?.user?.id) {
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
      authorId: session.user.id,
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
    console.error("Failed to delete blog", error);
    return {
      success: false,
      message: "We could not delete this article. Please try again.",
    };
  }

  revalidateBlogViews(blog.slug);

  return { success: true };
}
