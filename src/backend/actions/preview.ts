"use server";

import { getCurrentUser } from "@/backend/lib/session";
import { isEmailVerificationRequired } from "@/backend/lib/env";
import { prisma } from "@/backend/lib/prisma";
import {
  issuePreviewLink,
  revokePreviewLink,
} from "@/backend/lib/preview-links";
import { createLazyRateLimiter } from "@/backend/lib/rate-limit";

/**
 * Draft preview link management (Phase 07.9). Ownership is enforced
 * with the same author-scoped lookup as the editor (foreign articles
 * look nonexistent). Links are issued only for drafts — a published
 * article is already public. Issuing replaces any previous link.
 */

const previewIssueLimiter = createLazyRateLimiter("preview-issue", {
  max: 10,
  windowMs: 15 * 60_000,
});

export type PreviewLinkActionResult =
  | { success: true; path: string; expiresAt: string }
  | { success: false; message: string };

type RevokePreviewLinkResult =
  | { success: true }
  | { success: false; message: string };

async function findOwnedBlog(blogId: unknown, userId: string) {
  if (typeof blogId !== "string" || !blogId) return null;
  return prisma.blog.findFirst({
    where: { id: blogId, authorId: userId },
    select: { id: true, status: true },
  });
}

export async function createPreviewLinkAction(
  blogId: unknown,
): Promise<PreviewLinkActionResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { success: false, message: "You need to sign in to create a preview link." };
  }

  // A preview link is unlisted publishing: anyone with the URL can read
  // the draft for 7 days. It must sit behind the same email-verification
  // gate as publishing, or unverified accounts could sidestep Phase 06.
  if (isEmailVerificationRequired() && !currentUser.emailVerifiedAt) {
    return {
      success: false,
      message:
        "Please verify your email before sharing a preview link. Check your inbox for the verification link.",
    };
  }

  try {
    const blog = await findOwnedBlog(blogId, currentUser.id);
    if (!blog) {
      return { success: false, message: "That article could not be found." };
    }
    if (blog.status !== "DRAFT") {
      return {
        success: false,
        message: "Preview links are only needed for drafts — this article is already public.",
      };
    }

    const attempt = await previewIssueLimiter.hit(currentUser.id);
    if (!attempt.allowed) {
      return {
        success: false,
        message: "Too many preview links created recently. Please wait a few minutes.",
      };
    }

    const { rawToken, expiresAt } = await issuePreviewLink({
      blogId: blog.id,
      userId: currentUser.id,
    });

    return {
      success: true,
      path: `/preview/${rawToken}`,
      expiresAt: expiresAt.toISOString(),
    };
  } catch (error) {
    console.error("Failed to create preview link", error);
    return {
      success: false,
      message: "We could not create a preview link. Please try again.",
    };
  }
}

export async function revokePreviewLinkAction(
  blogId: unknown,
): Promise<RevokePreviewLinkResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { success: false, message: "You need to sign in to manage preview links." };
  }

  try {
    const blog = await findOwnedBlog(blogId, currentUser.id);
    if (!blog) {
      return { success: false, message: "That article could not be found." };
    }

    await revokePreviewLink({ blogId: blog.id, userId: currentUser.id });
    return { success: true };
  } catch (error) {
    console.error("Failed to revoke preview link", error);
    return {
      success: false,
      message: "We could not revoke that preview link. Please try again.",
    };
  }
}
