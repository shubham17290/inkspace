import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock3 } from "lucide-react";
import { AuthorAvatar } from "@/frontend/components/author-avatar";
import { BlogCover } from "@/frontend/components/blog-cover";
import { Button } from "@/frontend/components/ui/button";
import { ArticleToc } from "@/frontend/components/article/article-toc";
import { ReadingProgress } from "@/frontend/components/article/reading-progress";
import { ShareArticle } from "@/frontend/components/article/share-article";
import { getPublishedBlogBySlug } from "@/backend/lib/blogs";
import {
  getExcerpt,
  getReadingTimeMinutes,
  sanitizeBlogContent,
} from "@/backend/lib/content";
import { formatDate } from "@/backend/lib/format";
import { buildArticleJsonLd, serializeJsonLd } from "@/backend/lib/json-ld";
import {
  SITE_NAME,
  getSiteUrl,
  getTwitterHandle,
} from "@/backend/lib/constants";

type BlogPageProps = {
  params: Promise<{ slug: string }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: BlogPageProps): Promise<Metadata> {
  const { slug } = await params;
  const blog = await getPublishedBlogBySlug(slug);

  if (!blog) {
    return {
      title: "Story not found",
      robots: { index: false, follow: false },
    };
  }

  const description =
    getExcerpt(blog.content, 160) || "A story published on InkSpace.";
  const publishedTime = (blog.publishedAt ?? blog.createdAt).toISOString();
  const modifiedTime = blog.updatedAt.toISOString();
  const siteUrl = getSiteUrl();
  const twitterHandle = getTwitterHandle();
  const socialImage = blog.coverImage ?? `${siteUrl}/opengraph-image`;

  return {
    title: blog.title,
    description,
    authors: [
      blog.author.username
        ? { name: blog.author.name, url: `/author/${blog.author.username}` }
        : { name: blog.author.name },
    ],
    alternates: { canonical: `/blog/${blog.slug}` },
    openGraph: {
      type: "article",
      title: blog.title,
      description,
      url: `/blog/${blog.slug}`,
      siteName: SITE_NAME,
      publishedTime,
      modifiedTime,
      authors: [blog.author.name],
      tags: blog.blogTags.map((link) => link.tag.name),
      images: [{ url: socialImage, alt: blog.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: blog.title,
      description,
      images: [socialImage],
      site: twitterHandle,
      creator: twitterHandle,
    },
  };
}

export default async function BlogPage({ params }: BlogPageProps) {
  const { slug } = await params;
  const blog = await getPublishedBlogBySlug(slug);

  if (!blog) {
    notFound();
  }

  const publishedOn = blog.publishedAt ?? blog.createdAt;
  const readingTime = getReadingTimeMinutes(blog.content);
  const safeContent = sanitizeBlogContent(blog.content);
  const siteUrl = getSiteUrl();
  const description =
    getExcerpt(blog.content, 160) || "A story published on InkSpace.";
  const jsonLd = serializeJsonLd(
    buildArticleJsonLd({
      headline: blog.title,
      description,
      url: `${siteUrl}/blog/${blog.slug}`,
      imageUrl: blog.coverImage,
      publishedAt: publishedOn,
      modifiedAt: blog.updatedAt,
      authorName: blog.author.name,
      authorUrl: blog.author.username
        ? `${siteUrl}/author/${blog.author.username}`
        : null,
      publisherName: SITE_NAME,
      publisherUrl: siteUrl,
      publisherLogoUrl: `${siteUrl}/opengraph-image`,
      tags: blog.blogTags.map((link) => link.tag.name),
    }),
  );
  const authorHref = blog.author.username
    ? `/author/${blog.author.username}`
    : null;

  const articleUrl = `${siteUrl}/blog/${blog.slug}`;

  return (
    <article id="article" className="pb-16 md:pb-24">
      <ReadingProgress targetId="article-body" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <div className="shell pt-7">
        <Link
          href="/#latest"
          className="inline-flex items-center gap-2 rounded-sm text-[12px] font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
        >
          <ArrowLeft className="size-3.5" />
          All stories
        </Link>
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
          </div>

          <h1 className="mt-5 break-words font-serif text-[clamp(2rem,6vw,4.55rem)] font-semibold leading-[1.02] tracking-[-0.05em] text-ink">
            {blog.title}
          </h1>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-line pb-7">
            <div className="flex min-w-0 items-center gap-3">
              <AuthorAvatar name={blog.author.name} size="md" />
              <div className="min-w-0 text-[13px] leading-tight">
                {authorHref ? (
                  <Link
                    href={authorHref}
                    className="block truncate font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    {blog.author.name}
                  </Link>
                ) : (
                  <p className="truncate font-medium text-ink">{blog.author.name}</p>
                )}
                <p className="mt-1 text-muted">
                  Published {formatDate(publishedOn, "MMMM d, yyyy")}
                </p>
              </div>
            </div>
            <ShareArticle title={blog.title} url={articleUrl} />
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
              width={1600}
              className="aspect-[16/9] w-full"
            />
          </div>
        </figure>
      ) : null}

      <div className="shell mt-10 md:mt-14">
        <div className="relative mx-auto max-w-[680px]">
          {/* Sticky TOC in the left margin on wide screens only; the
              reading column itself never moves. */}
          <aside className="absolute right-full top-0 mr-12 hidden h-full w-56 xl:block">
            <div className="sticky top-24">
              <ArticleToc targetId="article-body" />
            </div>
          </aside>
          <div
            id="article-body"
            className="article-prose min-w-0"
            dangerouslySetInnerHTML={{ __html: safeContent }}
          />
        </div>

        {blog.blogTags.length > 0 ? (
          <div className="mx-auto mt-12 flex max-w-[680px] flex-wrap gap-2">
            {blog.blogTags.map(({ tag }) => (
              <Link
                key={tag.slug}
                href={`/?tag=${encodeURIComponent(tag.slug)}#latest`}
                className="rounded-full border border-line bg-paper px-3 py-1 text-[12px] font-medium text-muted transition-colors hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                {tag.name}
              </Link>
            ))}
          </div>
        ) : null}

        <div className="mx-auto mt-12 max-w-[680px] border-t border-line pt-7 md:mt-14">
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-4">
            <div className="flex min-w-0 items-center gap-3">
              <AuthorAvatar name={blog.author.name} size="md" />
              <div className="min-w-0 text-[13px] leading-tight">
                {authorHref ? (
                  <p className="truncate font-medium text-ink">
                    Written by{" "}
                    <Link
                      href={authorHref}
                      className="underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      {blog.author.name}
                    </Link>
                  </p>
                ) : (
                  <p className="truncate font-medium text-ink">
                    Written by {blog.author.name}
                  </p>
                )}
                <p className="mt-1 text-muted">
                  {formatDate(publishedOn, "MMMM d, yyyy")} · {readingTime} min
                  read
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <ShareArticle title={blog.title} url={articleUrl} />
              <Button asChild variant="outline" size="sm">
                <Link href="/#latest">
                  More stories
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
