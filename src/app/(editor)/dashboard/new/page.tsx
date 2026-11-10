import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BlogEditor } from "@/frontend/components/editor/blog-editor";
import { isCloudinaryConfigured } from "@/backend/lib/cloudinary";
import { getCurrentUser } from "@/backend/lib/session";

/* Auth gate runs on every request — never statically cache. */
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "New article",
  robots: { index: false, follow: false, nocache: true }
};

/**
 * Reconstruct the URL the user was on so a login redirect returns them to
 * the exact editor state they were about to enter. Uses `x-pathname` /
 * `x-search` set by middleware. Falls back to `/dashboard/new` when
 * middleware isn't wired yet — still correct, just loses any query string.
 *
 * If this helper ends up used in more than two files, lift it into
 * `@/backend/lib/request-path.ts`.
 */
async function currentRequestPath(fallback: string): Promise<string> {
  const h = await headers();
  const pathname = h.get("x-pathname");
  if (!pathname) return fallback;
  const search = h.get("x-search") ?? "";
  return `${pathname}${search}`;
}

export default async function NewBlogPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect(
      `/login?callbackUrl=${encodeURIComponent(
        await currentRequestPath("/dashboard/new")
      )}`
    );
  }

  return <BlogEditor cloudinaryConfigured={isCloudinaryConfigured()} />;
}
