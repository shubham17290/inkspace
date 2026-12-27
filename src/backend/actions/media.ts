"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/backend/lib/session";
import { deleteUserMedia } from "@/backend/lib/media";

export type DeleteMediaActionResult =
  | { success: true }
  | { success: false; message: string };

/**
 * Delete a media asset from the library (Phase 07.2). Ownership and
 * the published-reference guard live in lib/media.deleteUserMedia;
 * this action only maps outcomes to author-facing messages.
 */
export async function deleteMediaAction(
  mediaId: unknown,
): Promise<DeleteMediaActionResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { success: false, message: "You need to sign in to manage media." };
  }
  if (typeof mediaId !== "string" || !mediaId) {
    return { success: false, message: "That media item could not be found." };
  }

  let result: Awaited<ReturnType<typeof deleteUserMedia>>;
  try {
    result = await deleteUserMedia({
      mediaId,
      userId: currentUser.id,
    });
  } catch (error) {
    console.error("Failed to delete media", error);
    return {
      success: false,
      message: "We could not delete that image. Please try again.",
    };
  }

  if (result.ok) {
    revalidatePath("/dashboard/media");
    return { success: true };
  }

  switch (result.reason) {
    case "not_found":
      return {
        success: false,
        message: "That media item could not be found.",
      };
    case "referenced_by_published":
      return {
        success: false,
        message: `This image is used in ${result.publishedRefs ?? 1} published ${
          result.publishedRefs === 1 ? "article" : "articles"
        }. Remove it from the article before deleting the file.`,
      };
    case "not_configured":
      return {
        success: false,
        message:
          "Image storage is not configured, so files cannot be deleted right now.",
      };
    case "provider_failed":
      return {
        success: false,
        message:
          "The image could not be deleted from storage. Please try again.",
      };
  }
}
