"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/backend/lib/session";
import { prisma } from "@/backend/lib/prisma";
import { isValidCoverImage } from "@/backend/lib/content";
import { MAX_BIO_LENGTH } from "@/backend/lib/constants";
import { revalidatePublishedContent } from "@/backend/lib/public-cache";
import { logError } from "@/backend/lib/log";
import { validateUsername } from "@/backend/lib/username";

/**
 * Public author profile editing (Phase 07.3): username, bio, and
 * profile image. Only provided fields change; empty bio/image clears
 * them. Username uniqueness is checked up front and again by the
 * unique constraint (race-safe).
 */

export type ProfileField = "username" | "bio" | "image";

export type UpdateProfileResult =
  | {
      success: true;
      username: string | null;
      bio: string | null;
      image: string | null;
    }
  | {
      success: false;
      message: string;
      fieldErrors?: Partial<Record<ProfileField, string>>;
    };

export async function updateProfileAction(
  input: unknown,
): Promise<UpdateProfileResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { success: false, message: "You need to sign in to edit your profile." };
  }
  if (!input || typeof input !== "object") {
    return { success: false, message: "Please check the highlighted fields." };
  }
  const data = input as Record<string, unknown>;

  const update: { username?: string; bio?: string | null; image?: string | null } =
    {};
  const fieldErrors: Partial<Record<ProfileField, string>> = {};

  if ("username" in data) {
    if (typeof data.username !== "string") {
      fieldErrors.username = "Username must be text.";
    } else {
      const validated = validateUsername(data.username);
      if (!validated.ok) {
        fieldErrors.username = validated.message;
      } else {
        update.username = validated.username;
      }
    }
  }

  if ("bio" in data) {
    if (typeof data.bio !== "string") {
      fieldErrors.bio = "Bio must be text.";
    } else if (data.bio.trim().length > MAX_BIO_LENGTH) {
      fieldErrors.bio = `Bio must be ${MAX_BIO_LENGTH} characters or fewer.`;
    } else {
      update.bio = data.bio.trim() || null;
    }
  }

  if ("image" in data) {
    if (typeof data.image !== "string") {
      fieldErrors.image = "Profile image must be a URL.";
    } else {
      const image = data.image.trim();
      if (!image) {
        update.image = null;
      } else if (!isValidCoverImage(image)) {
        fieldErrors.image =
          "Enter a valid https image URL, or a same-origin path.";
      } else {
        update.image = image;
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      success: false,
      message: "Please check the highlighted fields.",
      fieldErrors,
    };
  }

  if (update.username !== undefined) {
    let taken: { id: string } | null;
    try {
      taken = await prisma.user.findUnique({
        where: { username: update.username },
        select: { id: true },
      });
    } catch (error) {
      console.error("Failed to check username availability", error);
      return {
        success: false,
        message: "We could not save your profile. Please try again.",
      };
    }
    if (taken && taken.id !== currentUser.id) {
      return {
        success: false,
        message: "Please check the highlighted fields.",
        fieldErrors: { username: "That username is already taken." },
      };
    }
  }

  try {
    const updated = await prisma.user.update({
      where: { id: currentUser.id },
      data: update,
      select: { username: true, bio: true, image: true },
    });
    revalidatePath("/dashboard/settings");
    revalidatePath("/");
    // Phase 09: author name/image/username appear in cached public
    // cards and archives — purge the shared tag.
    revalidatePublishedContent();
    return { success: true, ...updated };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        message: "Please check the highlighted fields.",
        fieldErrors: { username: "That username is already taken." },
      };
    }
    logError("profile", "Failed to update profile", error);
    return {
      success: false,
      message: "We could not save your profile. Please try again.",
    };
  }
}
