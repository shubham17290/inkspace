import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarDays, FileText } from "lucide-react";
import { AuthorAvatar } from "@/frontend/components/author-avatar";
import { BlogCover } from "@/frontend/components/blog-cover";
import { Button } from "@/frontend/components/ui/button";
import {
  getCachedAuthorPublishedPage,
  getCachedPublicAuthor,
} from "@/backend/lib/authors";
import { SITE_NAME, getSiteUrl } from "@/backend/lib/constants";
import { parsePageParam } from "@/backend/lib/pagination";
import { formatDate } from "@/backend/lib/format";

export const dynamic = "force-dynamic";

type AuthorPageProps = {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export async function generateMetadata({
  params,
}: AuthorPageProps): Promise<Metadata> {
  const { username } = await params;
  const author = await getCachedPublicAuthor(username);

  if (!author) {
    return {
      title: "Author not found",
      robots: { index: false, follow: false },
    };
  }

  const description =
    author.bio?.trim() ||
    `Stories by ${author.name} on ${SITE_NAME}.`;
  const url = `/author/${author.username}`;
  const image = author.image ?? `${getSiteUrl()}/opengraph-image`;

  return {
    title: `${author.name} (@${author.username})`,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "profile",
      username: author.username,
      title: `${author.name} (@${author.username})`,
      description,
      url,
      siteName: SITE_NAME,
      images: [{ url: image, alt: author.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${author.name} (@${author.username})`,
      description,
      images: [image],
    },
  };
}

export default async function AuthorPage({
  params,
  searchParams,
}: AuthorPageProps) {
  const { username } = await params;
  const { page: rawPage } = await searchParams;
  const requestedPage = parsePageParam(rawPage);

  const data = await getCachedAuthorPublishedPage(username, { page: requestedPage });
  if (!data) {
    notFound();
  }
  const { author, blogs, total, totalPages, page } = data;

  return (
    <div className="pb-16 md:pb-24">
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
        <div className="mx-auto max-w-4xl pt-9 md:pt-12">
          <div className="flex flex-wrap items-center gap-4">
            {author.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- author-chosen avatar URL, arbitrary host
              <img
                src={author.image}
                alt=""
                className="size-20 rounded-full border border-line-strong object-cover"
                loading="lazy"
              />
            ) : (
              <AuthorAvatar name={author.name} size="lg" className="size-20 text-xl" />
            )}
            <div className="min-w-0">
              <h1 className="break-words font-serif text-4xl font-semibold tracking-[-0.03em] text-ink md:text-5xl">
                {author.name}
              </h1>
              <p className="mt-1.5 text-sm font-medium text-muted">
                @{author.username}
              </p>
            </div>
          </div>

          {author.bio ? (
            <p className="mt-6 max-w-2xl whitespace-pre-wrap text-[15px] leading-relaxed text-ink-soft">
              {author.bio}
            </p>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4" />
              Joined {formatDate(author.createdAt, "MMMM yyyy")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileText className="size-4" />
              {total} {total === 1 ? "story" : "stories"} published
            </span>
          </div>
        </div>
      </header>

      <section className="shell mt-12 md:mt-16" aria-label="Published stories">
        <div className="mx-auto max-w-5xl">
          <h2 className="border-b border-line pb-4 font-serif text-2xl font-semibold text-ink">
            Published stories
          </h2>

          {blogs.length === 0 ? (
            <p className="mt-10 text-center text-sm text-muted">
              {author.name} hasn&apos;t published anything yet. Check back soon.
            </p>
          ) : (
            <ul className="mt-8 grid gap-8 sm:grid-cols-2">
              {blogs.map((blog) => (
                <li key={blog.id}>
                  <article className="group h-full">
                    <Link
                      href={`/blog/${blog.slug}`}
                      className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
                    >
                      {blog.coverImage ? (
                        <div className="overflow-hidden rounded-xl border border-line bg-secondary">
                          <BlogCover
                            src={blog.coverImage}
                            alt={blog.title}
                            width={800}
                            className="aspect-[16/9] w-full transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </div>
                      ) : null}
                      <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.17em] text-accent">
                        {blog.category}
                      </p>
                      <h3 className="mt-2 font-serif text-[22px] font-semibold leading-snug text-ink group-hover:underline group-hover:decoration-accent group-hover:underline-offset-4">
                        {blog.title}
                      </h3>
                      {blog.excerpt ? (
                        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">
                          {blog.excerpt}
                        </p>
                      ) : null}
                      <p className="mt-3 text-[12px] font-medium text-muted">
                        {formatDate(blog.publishedAt ?? blog.createdAt, "MMMM d, yyyy")}
                        {" · "}
                        {blog.readingTimeMinutes} min read
                      </p>
                      {blog.blogTags.length > 0 ? (
                        <p className="mt-2.5 flex flex-wrap gap-1.5">
                          {blog.blogTags.map(({ tag }) => (
                            <span
                              key={tag.slug}
                              className="rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-medium text-muted"
                            >
                              {tag.name}
                            </span>
                          ))}
                        </p>
                      ) : null}
                    </Link>
                  </article>
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 ? (
            <nav
              aria-label="Author stories pagination"
              className="mt-12 flex items-center justify-between gap-3"
            >
              {page > 1 ? (
                <Button asChild variant="outline">
                  <Link href={`/author/${author.username}?page=${page - 1}`}>
                    Previous
                  </Link>
                </Button>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex h-10 items-center rounded-md border border-line px-4 text-sm text-muted opacity-50"
                >
                  Previous
                </span>
              )}
              <span className="text-sm text-muted" role="status">
                Page {page} of {totalPages}
              </span>
              {page < totalPages ? (
                <Button asChild variant="outline">
                  <Link href={`/author/${author.username}?page=${page + 1}`}>
                    Next
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex h-10 items-center rounded-md border border-line px-4 text-sm text-muted opacity-50"
                >
                  Next
                </span>
              )}
            </nav>
          ) : null}
        </div>
      </section>
    </div>
  );
}
