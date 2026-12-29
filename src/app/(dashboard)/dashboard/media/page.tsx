import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft, Images, Search } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";
import { MediaActions } from "@/frontend/components/media/media-actions";
import { getCurrentUser } from "@/backend/lib/session";
import { resolveDashboardPath } from "@/backend/lib/request-path";
import { getUserMediaPage } from "@/backend/lib/media";
import { parsePageParam } from "@/backend/lib/pagination";
import { formatDate } from "@/backend/lib/format";

export const metadata: Metadata = {
  title: "Media library",
  description: "Images you have uploaded to InkSpace, ready to reuse in stories.",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

type MediaPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    const h = await headers();
    const back = resolveDashboardPath(
      h.get("x-pathname"),
      h.get("x-search"),
      "/dashboard/media",
    );
    redirect(`/login?callbackUrl=${encodeURIComponent(back)}`);
  }
  return user;
}

export default async function MediaLibraryPage({ searchParams }: MediaPageProps) {
  const user = await requireUser();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const requestedPage = parsePageParam(params.page);

  const { items, total, totalPages, page } = await getUserMediaPage(user.id, {
    page: requestedPage,
    query,
  });

  const pageHref = (nextPage: number) => {
    const sp = new URLSearchParams();
    if (query) sp.set("q", query);
    if (nextPage > 1) sp.set("page", String(nextPage));
    const search = sp.toString();
    return search ? `/dashboard/media?${search}` : "/dashboard/media";
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 md:px-6 md:pt-10">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 rounded-sm text-[12px] font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
      >
        <ArrowLeft className="size-3.5" />
        Writer&apos;s desk
      </Link>

      <header className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Studio</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold tracking-[-0.03em] text-ink">
            Media library
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Images from your covers and article uploads. Copy a URL to reuse
            an image in a story, or insert new ones directly from the editor.
            {total > 0 ? ` ${total} ${total === 1 ? "image" : "images"} stored.` : ""}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/dashboard/new">Upload in a new story</Link>
        </Button>
      </header>

      <form
        method="get"
        action="/dashboard/media"
        className="mt-8 flex max-w-md items-center gap-2"
        role="search"
      >
        <label htmlFor="media-search" className="sr-only">
          Search your media by filename
        </label>
        <div className="relative w-full">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id="media-search"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search by filename or format…"
            className="h-10 w-full rounded-md border border-line bg-paper pl-9 pr-3 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          />
        </div>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      {items.length === 0 ? (
        <div className="mt-12 rounded-xl border border-dashed border-line-strong bg-surface/50 px-6 py-14 text-center">
          <Images className="mx-auto size-8 text-muted" aria-hidden="true" />
          <p className="mt-4 font-serif text-xl font-semibold text-ink">
            {query ? "No images match your search." : "No images yet."}
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
            {query
              ? "Try a different filename or format, or clear the search to see everything."
              : "Upload a cover image or insert an image inside a story and it will appear here for reuse."}
          </p>
          {query ? (
            <Button asChild variant="outline" className="mt-5">
              <Link href="/dashboard/media">Clear search</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((media) => (
              <li key={media.id} className="surface-card overflow-hidden">
                <div className="aspect-[4/3] bg-secondary">
                  {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded thumbnails can come from any approved host */}
                  <img
                    src={media.secureUrl}
                    alt={media.filename ?? "Uploaded image"}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-4">
                  <p
                    className="truncate text-sm font-medium text-ink"
                    title={media.filename ?? media.publicId}
                  >
                    {media.filename ?? "Uploaded image"}
                  </p>
                  <p className="mt-1 text-[12px] text-muted">
                    {media.format.toUpperCase()}
                    {media.width && media.height
                      ? ` · ${media.width}×${media.height}`
                      : ""}
                    {" · "}
                    {formatBytes(media.bytes)}
                    {" · "}
                    {formatDate(media.createdAt, "MMM d, yyyy")}
                  </p>
                  <div className="mt-3">
                    <MediaActions
                      mediaId={media.id}
                      secureUrl={media.secureUrl}
                      filename={media.filename}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {totalPages > 1 ? (
            <nav
              aria-label="Media library pagination"
              className="mt-10 flex items-center justify-between gap-3"
            >
              {page > 1 ? (
                <Button asChild variant="outline">
                  <Link href={pageHref(page - 1)}>Previous</Link>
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
                  <Link href={pageHref(page + 1)}>Next</Link>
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
        </>
      )}
    </div>
  );
}
