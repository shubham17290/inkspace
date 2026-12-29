"use client";

import { useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";
import { cn } from "@/backend/lib/utils";

type SearchFormProps = {
  query: string;
  category?: string;
  tagSlug?: string;
  authorUsername?: string;
};

/**
 * Home search with client-side navigation: submitting updates the URL via
 * the App Router inside a transition, so the current page stays
 * interactive (no full-document reload) while results stream in — and the
 * new (site)/blog/[slug] loading practice applies to perceived speed
 * here via the transition keeping the old UI warm.
 *
 * Progressive enhancement: without JavaScript the form still submits as a
 * plain GET to `/` with the same field names (hidden category/tag/author
 * inputs included), landing on exactly the same server-rendered results.
 */
export function SearchForm({
  query,
  category,
  tagSlug,
  authorUsername,
}: SearchFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    const q = String(formData.get("q") ?? "").trim();
    if (q) params.set("q", q.slice(0, 100));
    const activeCategory = String(formData.get("category") ?? "");
    if (activeCategory) params.set("category", activeCategory);
    const activeTag = String(formData.get("tag") ?? "");
    if (activeTag) params.set("tag", activeTag);
    const activeAuthor = String(formData.get("author") ?? "");
    if (activeAuthor) params.set("author", activeAuthor);

    const search = params.toString();
    startTransition(() => {
      router.push(search ? `/?${search}#latest` : "/#latest");
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      aria-label="Search stories and authors"
      className="relative w-full lg:max-w-sm"
    >
      {category ? (
        <input type="hidden" name="category" value={category} />
      ) : null}
      {tagSlug ? <input type="hidden" name="tag" value={tagSlug} /> : null}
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
        aria-busy={isPending}
        className={cn(
          "h-12 w-full rounded-full border border-line bg-surface pl-10 pr-24 text-sm text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-line-strong focus:ring-2 focus:ring-accent/20",
          isPending && "opacity-70",
        )}
      />
      <Button
        type="submit"
        size="sm"
        disabled={isPending}
        className="absolute right-1.5 top-1/2 h-9 -translate-y-1/2 px-4"
      >
        {isPending ? (
          <>
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            Searching…
          </>
        ) : (
          "Search"
        )}
      </Button>
    </form>
  );
}
