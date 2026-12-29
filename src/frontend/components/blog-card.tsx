import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AuthorAvatar } from "@/frontend/components/author-avatar";
import { BlogCover } from "@/frontend/components/blog-cover";
import { getExcerpt, getReadingTimeMinutes } from "@/backend/lib/content";
import { formatDate } from "@/backend/lib/format";
import type { PublicBlog } from "@/backend/lib/blogs";

type BlogCardProps = {
  blog: PublicBlog;
  priority?: boolean;
};

export function BlogCard({ blog, priority = false }: BlogCardProps) {
  const publishedOn = blog.publishedAt ?? blog.createdAt;

  return (
    <article className="group min-w-0 transition-transform duration-300 ease-out hover:-translate-y-1">
      <Link
        href={`/blog/${blog.slug}`}
        className="block min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
      >
        <div className="overflow-hidden rounded-lg border border-line bg-secondary shadow-sm shadow-ink/5 transition-shadow duration-300 group-hover:shadow-md group-hover:shadow-ink/10">
          <BlogCover
            src={blog.coverImage}
            alt={blog.title}
            priority={priority}
            width={800}
            className="aspect-[16/10] w-full [&_img]:transition-transform [&_img]:duration-500 [&_img]:ease-out group-hover:[&_img]:scale-[1.025]"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-semibold uppercase tracking-[0.16em]">
          <span className="text-accent">{blog.category}</span>
          <span className="size-[3px] shrink-0 rounded-full bg-line-strong" />
          <span className="text-muted">
            {getReadingTimeMinutes(blog.content)} min read
          </span>
        </div>

        <h3 className="mt-2.5 break-words font-serif text-[1.35rem] font-semibold leading-[1.2] tracking-[-0.025em] text-ink decoration-accent/40 decoration-1 underline-offset-4 group-hover:underline">
          {blog.title}
        </h3>

        <p className="mt-2 line-clamp-2 text-[14px] leading-relaxed text-muted">
          {getExcerpt(blog.content)}
        </p>

        {blog.blogTags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {blog.blogTags.slice(0, 3).map(({ tag }) => (
              <span
                key={tag.slug}
                className="rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-medium text-muted"
              >
                #{tag.name}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <AuthorAvatar
              name={blog.author.name}
              size="sm"
              className="border-line bg-transparent"
            />
            <span className="min-w-0 truncate text-[12px] font-medium text-ink-soft">
              {blog.author.name}
            </span>
          </div>
          <span className="shrink-0 text-[11px] text-muted">
            {formatDate(publishedOn)}
          </span>
        </div>
      </Link>
    </article>
  );
}

export function FeaturedArticle({ blog }: { blog: PublicBlog }) {
  const publishedOn = blog.publishedAt ?? blog.createdAt;

  return (
    <article className="group min-w-0">
      <div className="mb-5 flex items-center gap-3">
        <span className="h-px w-8 shrink-0 bg-line-strong" />
        <span className="eyebrow text-accent">Featured story</span>
      </div>

      <Link
        href={`/blog/${blog.slug}`}
        className="block min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
      >
        <div className="overflow-hidden rounded-xl border border-line">
          <BlogCover
            src={blog.coverImage}
            alt={blog.title}
            priority
            width={1400}
            className="aspect-[16/10] w-full [&_img]:transition-transform [&_img]:duration-700 [&_img]:ease-out group-hover:[&_img]:scale-[1.02]"
          />
        </div>

        <div className="pt-6">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-semibold uppercase tracking-[0.16em]">
            <span className="text-accent">{blog.category}</span>
            <span className="size-[3px] shrink-0 rounded-full bg-line-strong" />
            <span className="text-muted">
              {getReadingTimeMinutes(blog.content)} min read
            </span>
          </div>

          <h2 className="mt-3 break-words font-serif text-[clamp(1.75rem,4vw,2.9rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink decoration-accent/40 decoration-1 underline-offset-[6px] group-hover:underline">
            {blog.title}
          </h2>

          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">
            {getExcerpt(blog.content, 170)}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-line pt-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <AuthorAvatar
                name={blog.author.name}
                size="sm"
                className="border-line bg-transparent"
              />
              <div className="min-w-0 text-[12px] leading-tight">
                <p className="truncate font-medium text-ink">{blog.author.name}</p>
                <p className="mt-0.5 text-muted">{formatDate(publishedOn)}</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink">
              Read the story
              <ArrowUpRight className="size-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
