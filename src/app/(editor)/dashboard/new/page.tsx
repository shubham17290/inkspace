import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BlogEditor } from "@/frontend/components/editor/blog-editor";
import { isCloudinaryConfigured } from "@/backend/lib/cloudinary";
import { getCurrentUser } from "@/backend/lib/session";
import { resolveDashboardPath } from "@/backend/lib/request-path";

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
 * `x-search` set by `middleware.ts`; validation lives in
 * `backend/lib/request-path.ts`.
 */
async function currentRequestPath(fallback: string): Promise<string> {
  const h = await headers();
  return resolveDashboardPath(
    h.get("x-pathname"),
    h.get("x-search"),
    fallback,
  );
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

  return (
    <BlogEditor userId={user.id} cloudinaryConfigured={isCloudinaryConfigured()} />
  );
}
