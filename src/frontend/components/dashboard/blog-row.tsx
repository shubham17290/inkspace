import Link from "next/link";
import { ArrowUpRight, Pencil } from "lucide-react";
import { BlogCover } from "@/frontend/components/blog-cover";
import { DeleteBlogButton } from "@/frontend/components/dashboard/delete-blog-button";
import { Button } from "@/frontend/components/ui/button";
import { formatDate } from "@/backend/lib/format";
import type { DashboardBlog } from "@/backend/lib/dashboard";
import { cn } from "@/backend/lib/utils";

type BlogRowProps = {
  blog: DashboardBlog;
};

export function BlogRow({ blog }: BlogRowProps) {
  const isPublished = blog.status === "PUBLISHED";
  const editHref = `/dashboard/edit/${blog.id}`;
  const titleHref = isPublished ? `/blog/${blog.slug}` : editHref;
  const dateLabel = isPublished
    ? `Published ${formatDate(blog.publishedAt ?? blog.updatedAt)}`
    : `Last edited ${formatDate(blog.updatedAt)}`;

  return (
    <article className="flex min-w-0 flex-col gap-4 py-5 sm:flex-row sm:items-start">
      <Link
        href={editHref}
        aria-label={`Edit ${blog.title}`}
        className="hidden w-28 shrink-0 overflow-hidden rounded-md border border-line md:block"
      >
        <BlogCover
          src={blog.coverImage}
          alt=""
          className="aspect-[4/3] w-full"
        />
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.13em]",
              isPublished
                ? "bg-accent-soft text-accent"
                : "border border-line bg-surface text-muted",
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                isPublished ? "bg-accent" : "bg-muted/60",
              )}
            />
            {isPublished ? "Published" : "Draft"}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            {blog.category}
          </span>
          <span className="text-[11px] text-muted/80">·</span>
          <span className="text-[11px] text-muted">{dateLabel}</span>
        </div>

        <h2 className="mt-2 break-words font-serif text-[1.18rem] font-semibold leading-snug tracking-[-0.02em] text-ink">
          <Link
            href={titleHref}
            className="decoration-accent/40 decoration-1 underline-offset-4 transition-colors hover:text-accent hover:underline"
          >
            {blog.title}
          </Link>
        </h2>

        <p className="mt-1 break-all text-[11px] text-muted/80">
          /blog/{blog.slug}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {isPublished ? (
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="hidden text-muted sm:inline-flex"
          >
            <Link
              href={`/blog/${blog.slug}`}
              target="_blank"
              aria-label={`View ${blog.title}`}
            >
              <ArrowUpRight className="size-4" />
            </Link>
          </Button>
        ) : null}
        <Button asChild variant="outline" size="sm">
          <Link href={editHref}>
            <Pencil className="size-3.5" />
            <span className="hidden sm:inline">Edit</span>
            <span className="sr-only sm:hidden">Edit {blog.title}</span>
          </Link>
        </Button>
        <DeleteBlogButton blogId={blog.id} title={blog.title} />
      </div>
    </article>
  );
}
