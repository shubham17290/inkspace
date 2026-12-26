export const BLOG_CATEGORIES = [
  "Design",
  "Technology",
  "Culture",
  "Productivity",
  "Writing",
] as const;

export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

export const BLOG_CATEGORY_VALUES = [...BLOG_CATEGORIES];

export function isBlogCategory(value: string): value is BlogCategory {
  return (BLOG_CATEGORIES as readonly string[]).includes(value);
}

export const SITE_NAME = "InkSpace";
export const SITE_DESCRIPTION =
  "An independent editorial space for considered writing on design, technology, culture, and the craft of making things.";

/**
 * Single source of truth for the canonical site origin.
 *
 * Prefers `NEXT_PUBLIC_SITE_URL`, falls back to the legacy
 * `NEXT_PUBLIC_APP_URL`, then localhost for development. Every consumer
 * (root layout metadata, homepage JSON-LD, sitemap, robots) must use this
 * helper — previously the homepage fell back to a hard-coded
 * `https://inkspace.example`, producing wrong canonical/structured-data
 * URLs in production deployments configured only with
 * `NEXT_PUBLIC_APP_URL`. Trailing slashes are stripped so callers can
 * safely interpolate `${getSiteUrl()}/blog/...`.
 */
export function getSiteUrl(
  env: {
    NEXT_PUBLIC_SITE_URL?: string;
    NEXT_PUBLIC_APP_URL?: string;
  } = process.env as {
    NEXT_PUBLIC_SITE_URL?: string;
    NEXT_PUBLIC_APP_URL?: string;
  },
): string {
  const raw =
    env.NEXT_PUBLIC_SITE_URL?.trim() ||
    env.NEXT_PUBLIC_APP_URL?.trim() ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export const MAX_COVER_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_CONTENT_LENGTH = 200_000;
export const MAX_TITLE_LENGTH = 120;
export const MAX_SLUG_LENGTH = 100;
export const MIN_PUBLISHED_CONTENT_LENGTH = 80;
