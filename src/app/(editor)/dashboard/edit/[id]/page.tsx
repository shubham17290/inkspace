import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BlogEditor } from "@/frontend/components/editor/blog-editor";
import { isCloudinaryConfigured } from "@/backend/lib/cloudinary";
import { prisma } from "@/backend/lib/prisma";
import { getCurrentUser } from "@/backend/lib/session";

export const metadata: Metadata = {
  title: "Edit article",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type EditBlogPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditBlogPage({ params }: EditBlogPageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?callbackUrl=/dashboard");
  }

  const { id } = await params;

  const blog = await prisma.blog.findFirst({
    where: {
      id,
      authorId: user.id,
    },
    select: {
      id: true,
      title: true,
      slug: true,
      content: true,
      coverImage: true,
      category: true,
      status: true,
    },
  });

  if (!blog) {
    notFound();
  }

  return (
    <BlogEditor
      initialBlog={blog}
      cloudinaryConfigured={isCloudinaryConfigured()}
    />
  );
}
