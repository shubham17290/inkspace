import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Feather,
  Search,
  SearchX,
  SlidersHorizontal,
  X
} from "lucide-react";
import { BlogCard, FeaturedArticle } from "@/frontend/components/blog-card";
import { EmptyState } from "@/frontend/components/empty-state";
import { Button } from "@/frontend/components/ui/button";
import {
  getCachedPublishedBlogs,
  getCachedPublishedBlogsCount,
} from "@/backend/lib/blogs";
import {
  BLOG_CATEGORIES,
  SITE_DESCRIPTION,
  SITE_NAME,
  getSiteUrl,
  isBlogCategory,
  type BlogCategory
} from "@/backend/lib/constants";
import { pluralize } from "@/backend/lib/format";
import { cn } from "@/backend/lib/utils";

/* -------------------------------------------------------------------------- */
/*  Site constants — reuse these if you later add an OG route or sitemap.     */
/* -------------------------------------------------------------------------- */

const SITE_TAGLINE = "Ideas worth slowing down for.";
/** Canonical origin — shared helper (previously fell back to a hard-coded
 *  `inkspace.example`, which leaked into production JSON-LD URLs). */
const SITE_URL = getSiteUrl();

/* -------------------------------------------------------------------------- */
/*  Metadata                                                                  */
/* -------------------------------------------------------------------------- */

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION
  },
  robots: { index: true, follow: true }
};

import { isValidSlug } from "@/backend/lib/slug";
import {
  isValidUsernameFormat,
  normalizeUsernameInput,
} from "@/backend/lib/username";

/* Search params re-render the page, so keep it dynamic. */
export const dynamic = "force-dynamic";

/* -------------------------------------------------------------------------- */
/*  Types & helpers                                                           */
/* -------------------------------------------------------------------------- */

type HomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function buildHomeHref(
  query: string,
  category: BlogCategory | "",
  page = 1,
  filters: { tag?: string; author?: string } = {}
) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category) params.set("category", category);
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.author) params.set("author", filters.author);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/?${search}#latest` : "/#latest";
}

const principles = [
  {
    number: "01",
    title: "Considered",
    body: "Fewer stories, chosen with care. Every piece earns its place on the page."
  },
  {
    number: "02",
    title: "Independent",
    body: "Writers keep their voices — and their work. No algorithmic hurry here."
  },
  {
    number: "03",
    title: "Unhurried",
    body: "Designed for reading, not scanning. Take the long way through an idea."
  }
] as const;

/* -------------------------------------------------------------------------- */
/*  Presentational subcomponents                                              */
/* -------------------------------------------------------------------------- */

function CategoryChip({
  href,
  active,
  children
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-paper",
        active
          ? "border-ink bg-ink text-paper"
          : "border-line bg-transparent text-muted hover:border-line-strong hover:text-ink"
      )}
    >
      {children}
    </Link>
  );
}

/**
 * Shown in the hero right column while the user is filtering.
 * Replaces the incorrect "A blank first page" empty state that the previous
 * version displayed during filtering, and gives users an inline escape hatch.
 */
function FilterSummary({
  resultLabel,
  count
}: {
  resultLabel: string;
  count: number;
}) {
  return (
    <div className="surface-card flex h-full min-h-[26rem] flex-col justify-center gap-6 p-8 sm:p-10">
      <div>
        <p className="eyebrow flex items-center gap-2 text-accent">
          <SlidersHorizontal aria-hidden className="size-3" />
          Filtering the archive
        </p>
        <h2 className="mt-3 font-serif text-2xl font-semibold leading-[1.15] tracking-[-0.02em] text-ink sm:text-3xl">
          {resultLabel}
        </h2>
        <p className="mt-3 text-sm text-muted">
          {count === 0
            ? "Nothing matched your filters. Try a different phrase or category."
            : `${pluralize(count, "story", "stories")} matched your filters.`}
        </p>
      </div>
      <Button asChild variant="outline" className="self-start">
        <Link href="/#latest">
          <X aria-hidden className="size-4" />
          Clear filters
        </Link>
      </Button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const rawQuery = typeof params.q === "string" ? params.q : "";
  const rawCategory =
    typeof params.category === "string" ? params.category : "";
  const query = rawQuery.trim().slice(0, 100);
  const category: BlogCategory | "" = isBlogCategory(rawCategory)
    ? rawCategory
    : "";
  // Phase 07.10/07.11 filters, validated like the existing ones: invalid
  // values degrade to "no filter" instead of erroring the homepage.
  const rawTag =
    typeof params.tag === "string"
      ? params.tag.trim().toLowerCase().slice(0, 50)
      : "";
  const tagSlug = isValidSlug(rawTag) ? rawTag : "";
  const rawAuthor =
    typeof params.author === "string"
      ? normalizeUsernameInput(params.author).slice(0, 30)
      : "";
  const authorUsername = isValidUsernameFormat(rawAuthor) ? rawAuthor : "";

  const isFiltering = Boolean(query || category || tagSlug || authorUsername);

  /* Pagination: page 1 unfiltered shows featured + PAGE_SIZE latest;
     every other page (and all filtered views) shows PAGE_SIZE. The count
     query drives accurate totals instead of the old hard cap of 31,
     which made post #32+ unreachable by browsing. */
  const PAGE_SIZE = 30;
  const rawPage = typeof params.page === "string" ? params.page : "";
  // Strict digits only: parseInt would silently accept "2abc" or "2.9".
  const parsedPage = /^\d+$/.test(rawPage) ? Number.parseInt(rawPage, 10) : NaN;
  const requestedPage =
    Number.isFinite(parsedPage) && parsedPage > 0
      ? Math.min(parsedPage, 1000)
      : 1;

  const totalCount = await getCachedPublishedBlogsCount({
    query,
    category,
    tagSlug,
    authorUsername,
  });
  const totalPages = isFiltering
    ? Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
    : totalCount <= PAGE_SIZE + 1
      ? 1
      : 1 + Math.ceil((totalCount - (PAGE_SIZE + 1)) / PAGE_SIZE);
  const page = Math.min(requestedPage, totalPages);

  const skip = isFiltering
    ? (page - 1) * PAGE_SIZE
    : page === 1
      ? 0
      : PAGE_SIZE + 1 + (page - 2) * PAGE_SIZE;
  const fetchLimit = !isFiltering && page === 1 ? PAGE_SIZE + 1 : PAGE_SIZE;
  const blogs = await getCachedPublishedBlogs({
    query,
    category,
    tagSlug,
    authorUsername,
    limit: fetchLimit,
    skip
  });

  const featured =
    !isFiltering && page === 1 ? (blogs[0] ?? null) : null;
  const latest = !isFiltering && page === 1 ? blogs.slice(1) : blogs;
  const hasPrevPage = page > 1;
  const hasNextPage = page < totalPages;

  const resultLabel = [
    query ? `“${query}”` : "",
    category ? `${category} stories` : "",
    tagSlug ? `#${tagSlug}` : "",
    authorUsername ? `@${authorUsername}` : "",
  ]
    .filter(Boolean)
    .join(" · ") || "Latest stories";

  const hasContent = totalCount > 0;
  /* Hide the whole "latest" section on an empty, unfiltered site — the
     hero empty state already does that job. */
  const showLatestSection = isFiltering || hasContent;

  const resultsSummary = isFiltering
    ? totalCount === 0
      ? "No stories matched your search."
      : totalPages > 1
        ? `${pluralize(totalCount, "story", "stories")} found. Page ${page} of ${totalPages}.`
        : `${pluralize(totalCount, "story", "stories")} found.`
    : totalPages > 1 && page > 1
      ? `Fresh writing from the InkSpace desk. Page ${page} of ${totalPages}.`
      : "Fresh writing from the InkSpace desk.";

  /* --------------------------- Structured data ---------------------------- */
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE_URL}/?q={search_term_string}`
          },
          "query-input": "required name=search_term_string"
        }
      },
      ...(hasContent
        ? [
            {
              "@type": "ItemList",
              name: "Recent stories on InkSpace",
              itemListElement: blogs.slice(0, 10).map((blog, i) => ({
                "@type": "ListItem",
                position: skip + i + 1,
                url: `${SITE_URL}/blog/${blog.slug}`
              }))
            }
          ]
        : [])
    ]
  };

  return (
    <>
      <script
        type="application/ld+json"
        /* Escape `</script>` sequences safely. */
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c")
        }}
      />

      {/* ----------------------------- Hero ----------------------------- */}
      <section aria-labelledby="hero-heading" className="border-b border-line">
        <div className="shell grid min-w-0 gap-10 py-12 sm:gap-12 md:py-16 lg:grid-cols-[0.88fr_1.12fr] lg:gap-16 lg:py-20">
          <div className="flex min-w-0 flex-col justify-center">
            <div className="flex items-center gap-3 animate-rise">
              <span aria-hidden className="h-px w-10 bg-accent" />
              <p className="eyebrow text-accent">
                An independent editorial space
              </p>
            </div>

            <h1
              id="hero-heading"
              className="mt-6 animate-rise break-words font-serif text-[clamp(2.5rem,8vw,5.35rem)] font-semibold leading-[0.96] tracking-[-0.055em] text-ink"
            >
              Ideas worth{" "}
              <span className="font-medium italic text-accent">slowing</span>{" "}
              down for.
            </h1>

            <p className="mt-7 max-w-[29rem] text-base leading-relaxed text-muted">
              Essays and observations on design, technology, culture, and the
              quiet craft of making things. Written to be read — not scrolled.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="#latest">
                  Explore stories
                  <ArrowDown aria-hidden className="size-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/register">Start writing</Link>
              </Button>
            </div>

            <p className="mt-9 flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
              <span aria-hidden className="size-1.5 rounded-full bg-accent" />
              Stories worth keeping
            </p>
          </div>

          <div className="min-w-0 lg:pt-1">
            {featured ? (
              <FeaturedArticle blog={featured} />
            ) : isFiltering || page > 1 ? (
              /* Page 2+ (unfiltered) has no featured post either — show the
                 summary panel instead of the misleading blank-page state. */
              <FilterSummary
                resultLabel={
                  !isFiltering && page > 1
                    ? `Latest stories, page ${page}`
                    : resultLabel
                }
                count={totalCount}
              />
            ) : (
              <EmptyState
                icon={Feather}
                title="A blank first page."
                description="InkSpace is ready for its first story. Create an account and publish the piece you have been meaning to write."
                action={
                  <Button asChild>
                    <Link href="/register">Write the first story</Link>
                  </Button>
                }
                className="h-full min-h-[26rem]"
              />
            )}
          </div>
        </div>
      </section>

      {/* --------------------------- Latest ----------------------------- */}
      {showLatestSection && (
        <section
          id="latest"
          aria-labelledby="latest-heading"
          className="shell scroll-mt-24 py-14 md:py-20"
        >
          <div className="flex flex-col gap-7 border-b border-line pb-7 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="eyebrow">{isFiltering ? "Browse" : "The latest"}</p>
              <h2
                id="latest-heading"
                className="mt-2.5 font-serif text-[clamp(2.1rem,3.6vw,3rem)] font-semibold leading-none tracking-[-0.04em] text-ink"
              >
                {isFiltering ? resultLabel : "Recent stories"}
              </h2>
              <p
                className="mt-3 text-sm text-muted"
                role="status"
                aria-live="polite"
              >
                {resultsSummary}
              </p>
            </div>

            <form
              action="/"
              method="get"
              role="search"
              aria-label="Search stories and authors"
              className="relative w-full lg:max-w-sm"
            >
              {category ? (
                <input type="hidden" name="category" value={category} />
              ) : null}
              {tagSlug ? (
                <input type="hidden" name="tag" value={tagSlug} />
              ) : null}
              {authorUsername ? (
                <input type="hidden" name="author" value={authorUsername} />
              ) : null}
              <label htmlFor="site-search" className="sr-only">
                Search stories and authors
              </label>
              <Search
                aria-hidden
                className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"
              />
              <input
                id="site-search"
                name="q"
                type="search"
                autoComplete="off"
                spellCheck={false}
                defaultValue={query}
                placeholder="Search stories and authors"
                className="h-12 w-full rounded-full border border-line bg-surface pl-10 pr-24 text-sm text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-line-strong focus:ring-2 focus:ring-accent/20"
              />
              <Button
                type="submit"
                size="sm"
                className="absolute right-1.5 top-1/2 h-9 -translate-y-1/2 px-4"
              >
                Search
              </Button>
            </form>
          </div>

          <nav
            aria-label="Filter by category"
            className="mt-6 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <CategoryChip
              href={buildHomeHref(query, "", 1, {
                tag: tagSlug,
                author: authorUsername,
              })}
              active={!category}
            >
              All
            </CategoryChip>
            {BLOG_CATEGORIES.map((item) => (
              <CategoryChip
                key={item}
                href={buildHomeHref(query, item, 1, {
                  tag: tagSlug,
                  author: authorUsername,
                })}
                active={category === item}
              >
                {item}
              </CategoryChip>
            ))}
            {tagSlug ? (
              <Link
                href={buildHomeHref(query, category, 1, {
                  author: authorUsername,
                })}
                aria-label={`Remove tag filter ${tagSlug}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-accent"
              >
                #{tagSlug}
                <X aria-hidden className="size-3" />
              </Link>
            ) : null}
            {authorUsername ? (
              <Link
                href={buildHomeHref(query, category, 1, { tag: tagSlug })}
                aria-label={`Remove author filter ${authorUsername}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-accent"
              >
                @{authorUsername}
                <X aria-hidden className="size-3" />
              </Link>
            ) : null}
            {isFiltering ? (
              <Link
                href="/#latest"
                className="ml-1 text-[12px] font-medium text-accent underline decoration-accent/30 underline-offset-4 hover:decoration-accent"
              >
                Clear filters
              </Link>
            ) : null}
          </nav>

          {latest.length > 0 ? (
            <div className="mt-10 grid min-w-0 gap-x-6 gap-y-10 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-12 lg:grid-cols-3">
              {latest.map((blog) => (
                <BlogCard key={blog.id} blog={blog} />
              ))}
            </div>
          ) : blogs.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={
                isFiltering
                  ? "No stories found."
                  : "The first story is waiting."
              }
              description={
                isFiltering
                  ? "Try a different search term or category, or clear the filters to browse everything."
                  : "There is nothing published here yet. Be the writer who starts the shelf."
              }
              action={
                isFiltering ? (
                  <Button asChild variant="outline">
                    <Link href="/#latest">Clear filters</Link>
                  </Button>
                ) : (
                  <Button asChild>
                    <Link href="/register">Start writing</Link>
                  </Button>
                )
              }
              className="mt-10"
            />
          ) : null}

          {totalPages > 1 ? (
            <nav
              aria-label="Pagination"
              className="mt-12 flex items-center justify-between gap-3"
            >
              {hasPrevPage ? (
                <Button asChild variant="outline">
                  <Link
                    href={buildHomeHref(query, category, page - 1, {
                      tag: tagSlug,
                      author: authorUsername,
                    })}
                  >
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
              {hasNextPage ? (
                <Button asChild variant="outline">
                  <Link
                    href={buildHomeHref(query, category, page + 1, {
                      tag: tagSlug,
                      author: authorUsername,
                    })}
                  >
                    Next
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

          {!isFiltering && latest.length === 0 && featured ? (
            <p className="mt-10 rounded-xl border border-dashed border-line px-6 py-10 text-center text-sm text-muted">
              More stories are on the way. The featured piece is a good place to
              begin.
            </p>
          ) : null}
        </section>
      )}

      {/* --------------------------- About ------------------------------ */}
      <section
        id="about"
        aria-labelledby="about-heading"
        className="scroll-mt-24 border-y border-line bg-surface"
      >
        <div className="shell grid gap-10 py-16 md:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <p className="eyebrow">The idea</p>
            <h2
              id="about-heading"
              className="mt-3 font-serif text-[clamp(2.1rem,3.8vw,3.2rem)] font-semibold leading-[1.03] tracking-[-0.04em] text-ink"
            >
              A slower corner of the internet.
            </h2>
            <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-muted">
              InkSpace is built for the kind of writing that asks for a little
              time. No feeds to chase, no noise to keep up with — just words
              placed carefully on a page.
            </p>
          </div>

          <div className="grid gap-8 sm:grid-cols-3">
            {principles.map((principle) => (
              <div key={principle.number} className="border-t border-line pt-4">
                <span
                  aria-hidden
                  className="font-serif text-sm italic text-accent"
                >
                  {principle.number}
                </span>
                <h3 className="mt-2 font-serif text-xl font-semibold tracking-[-0.02em] text-ink">
                  {principle.title}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">
                  {principle.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------- CTA ------------------------------- */}
      <section aria-labelledby="cta-heading" className="shell py-14 md:py-20">
        <div className="relative overflow-hidden rounded-2xl bg-ink px-6 py-12 text-paper sm:px-10 md:px-12 md:py-14 lg:flex lg:items-end lg:justify-between lg:gap-12">
          <div className="max-w-xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-paper/40">
              Your turn
            </p>
            <h2
              id="cta-heading"
              className="mt-3 font-serif text-[clamp(2rem,3.6vw,3rem)] font-semibold leading-[1.02] tracking-[-0.04em]"
            >
              Have something worth saying?
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-paper/55">
              Open a draft, take your time, and publish only when it feels
              ready. Your words, your pace.
            </p>
          </div>
          <Button
            asChild
            size="lg"
            className="mt-8 bg-paper text-ink hover:bg-white lg:mt-0"
          >
            <Link href="/register">
              Start your story
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
