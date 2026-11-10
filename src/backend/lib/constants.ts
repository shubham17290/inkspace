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

export const MAX_COVER_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_CONTENT_LENGTH = 200_000;
export const MAX_TITLE_LENGTH = 120;
export const MAX_SLUG_LENGTH = 100;
export const MIN_PUBLISHED_CONTENT_LENGTH = 80;
