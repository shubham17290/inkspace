/**
 * Article JSON-LD structured data (Phase 07.8). Pure builder +
 * script-safe serializer so the article page only injects data that
 * came from the trusted server-side article row.
 */

export type ArticleJsonLdInput = {
  headline: string;
  description: string;
  url: string;
  imageUrl?: string | null;
  publishedAt: Date;
  modifiedAt: Date;
  authorName: string;
  authorUrl?: string | null;
  publisherName: string;
  publisherUrl: string;
  publisherLogoUrl?: string | null;
  tags?: string[];
};

export function buildArticleJsonLd(
  input: ArticleJsonLdInput,
): Record<string, unknown> {
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: input.headline,
    description: input.description,
    url: input.url,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": input.url,
    },
    datePublished: input.publishedAt.toISOString(),
    dateModified: input.modifiedAt.toISOString(),
    author: {
      "@type": "Person",
      name: input.authorName,
      ...(input.authorUrl ? { url: input.authorUrl } : {}),
    },
    publisher: {
      "@type": "Organization",
      name: input.publisherName,
      url: input.publisherUrl,
      ...(input.publisherLogoUrl
        ? { logo: { "@type": "ImageObject", url: input.publisherLogoUrl } }
        : {}),
    },
  };

  if (input.imageUrl) {
    jsonLd.image = [input.imageUrl];
  }
  if (input.tags && input.tags.length > 0) {
    jsonLd.keywords = input.tags.join(", ");
  }
  return jsonLd;
}

/**
 * Serialize for inline `<script type="application/ld+json">` injection.
 * `<` becomes ‹ so article-controlled text (titles, excerpts) can
 * never terminate the script element; line separators are escaped for
 * older parsers.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
