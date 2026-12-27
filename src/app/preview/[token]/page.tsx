import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Clock3, Eye } from "lucide-react";
import { AuthorAvatar } from "@/frontend/components/author-avatar";
import { BlogCover } from "@/frontend/components/blog-cover";
import { getPreviewBlog } from "@/backend/lib/preview-links";
import {
  getReadingTimeMinutes,
  sanitizeBlogContent,
} from "@/backend/lib/content";
import { formatDate } from "@/backend/lib/format";

/**
 * Private draft preview (Phase 07.9). Reachable only with a valid
 * hashed-token link; noindex/nofollow + `Cache-Control: no-store`
 * (next.config) keep it out of search indexes and shared caches.
 * Unknown/revoked/expired tokens 404 exactly like missing articles.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;

type PreviewPageProps = {
  params: Promise<{ token: string }>;
};

export async function generateMetadata({
  params,
}: PreviewPageProps): Promise<Metadata> {
  const { token } = await params;
  const blog = await getPreviewBlog(token);
  return {
    title: blog ? `${blog.title} — Draft preview` : "Preview not found",
    robots: { index: false, follow: false, nocache: true },
  };
}

export default async function PreviewPage({ params }: PreviewPageProps) {
  const { token } = await params;
  const blog = await getPreviewBlog(token);
  if (!blog) {
    notFound();
  }

  const safeContent = sanitizeBlogContent(blog.content);
  const readingTime = getReadingTimeMinutes(blog.content);

  return (
    <article className="pb-16 md:pb-24">
      <div className="shell pt-7">
        <div
          role="note"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <Eye className="size-4 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold">Private draft preview.</strong>{" "}
            This story is not published. The link expires{" "}
            {formatDate(blog.expiresAt, "MMMM d, yyyy")}.
          </span>
        </div>
      </div>

      <header className="shell">
        <div className="mx-auto max-w-4xl pt-9 md:pt-14">
          <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-semibold uppercase tracking-[0.17em]">
            <span className="text-accent">{blog.category}</span>
            <span className="size-[3px] rounded-full bg-line-strong" />
            <span className="inline-flex items-center gap-1.5 text-muted">
              <Clock3 className="size-3" />
              {readingTime} min read
            </span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-800">
              {blog.status === "DRAFT" ? "Draft" : "Published"}
            </span>
          </div>

          <h1 className="mt-5 break-words font-serif text-[clamp(2rem,6vw,4.55rem)] font-semibold leading-[1.02] tracking-[-0.05em] text-ink">
            {blog.title}
          </h1>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-line pb-7">
            <div className="flex min-w-0 items-center gap-3">
              <AuthorAvatar name={blog.author.name} size="md" />
              <div className="min-w-0 text-[13px] leading-tight">
                <p className="truncate font-medium text-ink">
                  {blog.author.name}
                </p>
                <p className="mt-1 text-muted">
                  Last edited {formatDate(blog.updatedAt, "MMMM d, yyyy")}
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {blog.coverImage ? (
        <figure className="shell mt-8 md:mt-10">
          <div className="mx-auto max-w-5xl overflow-hidden rounded-xl border border-line bg-secondary">
            <BlogCover
              src={blog.coverImage}
              alt={blog.title}
              priority
              className="aspect-[16/9] w-full"
            />
          </div>
        </figure>
      ) : null}

      <div className="shell mt-10 md:mt-14">
        <div
          className="article-prose mx-auto min-w-0 max-w-[680px]"
          dangerouslySetInnerHTML={{ __html: safeContent }}
        />
      </div>
    </article>
  );
}
