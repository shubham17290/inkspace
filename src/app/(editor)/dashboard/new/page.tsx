import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BlogEditor } from "@/frontend/components/editor/blog-editor";
import { isCloudinaryConfigured } from "@/backend/lib/cloudinary";
import { getCurrentUser } from "@/backend/lib/session";

export const metadata: Metadata = {
  title: "New article",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function NewBlogPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?callbackUrl=/dashboard/new");
  }

  return <BlogEditor cloudinaryConfigured={isCloudinaryConfigured()} />;
}
