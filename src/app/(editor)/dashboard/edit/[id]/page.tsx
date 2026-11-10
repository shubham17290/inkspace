import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { BlogEditor } from "@/frontend/components/editor/blog-editor";
import { isCloudinaryConfigured } from "@/backend/lib/cloudinary";
import { prisma } from "@/backend/lib/prisma";
import { getCurrentUser } from "@/backend/lib/session";

/* Auth + ownership enforced below — never statically cache. */
export const dynamic = "force-dynamic";
export const revalidate = 0;

type EditBlogPageProps = {
  params: Promise<{ id: string }>;
};

/* -------------------------------------------------------------------------- */
/*  Data                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Shared between `generateMetadata` and the page component so the DB is hit
 * exactly once per request. `cache()` is request-scoped — it does NOT persist
 * across requests, so the security filter still runs every time.
 */
const getBlogForEdit = cache(async (id: string, userId: string) => {
  return prisma.blog.findFirst({
    where: {
      id,
      authorId: userId
      /* If your schema has an ARCHIVED / DELETED status and those should not
         be editable, uncomment and adjust:
         status: { in: ["DRAFT", "PUBLISHED"] }, */
    },
    select: {
      id: true,
      title: true,
      slug: true,
      content: true,
      coverImage: true,
      category: true,
      status: true
    }
  });
});

/* -------------------------------------------------------------------------- */
/*  Guards                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Reject obviously pathological IDs before touching the DB. Doesn't try to
 * match your ID format (cuid, uuid, nanoid…) — that's Prisma's job. Just
 * caps length so a 4 MB URL param can't get echoed into an error message.
 */
function isPlausibleId(id: string): boolean {
  return id.length > 0 && id.length <= 64;
}

/**
 * Reconstruct the URL the user was on, so after login they land back where
 * they started. Uses `x-pathname`/`x-search` set by middleware — see note
 * below. Falls back to `/dashboard` when middleware isn't wired yet.
 */
async function currentRequestPath(fallback: string): Promise<string> {
  const h = await headers();
  const pathname = h.get("x-pathname");
  if (!pathname) return fallback;
  const search = h.get("x-search") ?? "";
  return `${pathname}${search}`;
}

/* -------------------------------------------------------------------------- */
/*  Metadata                                                                 */
/* -------------------------------------------------------------------------- */

export async function generateMetadata({
  params
}: EditBlogPageProps): Promise<Metadata> {
  const user = await getCurrentUser();
  const base: Metadata = { robots: { index: false, follow: false } };

  if (!user) return { ...base, title: "Edit article" };

  const { id } = await params;
  if (!isPlausibleId(id)) return { ...base, title: "Article not found" };

  const blog = await getBlogForEdit(id, user.id);
  return {
    ...base,
    title: blog
      ? `Edit — ${blog.title.trim() || "Untitled draft"}`
      : "Article not found"
  };
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                     */
/* -------------------------------------------------------------------------- */

export default async function EditBlogPage({ params }: EditBlogPageProps) {
  /* Fire both lookups in parallel — auth and params don't depend on each
     other, and the redirect is the fastest path for anonymous users. */
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);

  if (!user) {
    redirect(
      `/login?callbackUrl=${encodeURIComponent(
        await currentRequestPath("/dashboard")
      )}`
    );
  }

  if (!isPlausibleId(id)) {
    notFound();
  }

  const blog = await getBlogForEdit(id, user.id);

  /* 404 — not 403 — is deliberate. Revealing "this exists but isn't yours"
     would let an attacker enumerate other users' drafts by ID. The author
     filter lives in the query, so unauthorized access collapses to null. */
  if (!blog) {
    notFound();
  }

  return (
    /* `key={blog.id}` forces a fresh editor instance when navigating between
       articles on the client. Without it, React reconciles the same
       `<BlogEditor>` in place, and any internal state (cursor, undo history,
       autosave timers) can leak across articles. */
    <BlogEditor
      key={blog.id}
      initialBlog={blog}
      cloudinaryConfigured={isCloudinaryConfigured()}
    />
  );
}
