import sanitizeHtml from "sanitize-html";
import readingTime from "reading-time";
import { MAX_COVER_IMAGE_BYTES } from "@/backend/lib/constants";
import { isHttpsUrl } from "@/backend/lib/url";

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "strong",
    "em",
    "u",
    "s",
    "h2",
    "h3",
    "ul",
    "ol",
    "li",
    "blockquote",
    "a",
    "code",
    "pre",
    "hr",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    code: ["class"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: {
    a: ["http", "https", "mailto"],
  },
  disallowedTagsMode: "discard",
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: {
        ...attribs,
        rel: "noopener noreferrer nofollow",
        target: "_blank",
      },
    }),
  },
};

export function sanitizeBlogContent(content: string): string {
  return sanitizeHtml(content, SANITIZE_OPTIONS).trim();
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&#x27;/gi, "'");
}

export function htmlToPlainText(content: string): string {
  const stripped = sanitizeHtml(content, {
    allowedTags: [],
    allowedAttributes: {},
  });
  return decodeEntities(stripped).replace(/\s+/g, " ").trim();
}

export function getExcerpt(content: string, maxLength = 180): string {
  const text = htmlToPlainText(content);
  if (text.length <= maxLength) {
    return text;
  }

  const cut = text.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : maxLength).trimEnd()}…`;
}

export function getReadingTimeMinutes(content: string): number {
  const text = htmlToPlainText(content);
  if (!text) {
    return 1;
  }

  return Math.max(1, Math.ceil(readingTime(text).minutes));
}

export function isValidCoverImage(value: string): boolean {
  // HTTPS only: the CSP `img-src https:` directive would block http:
  // covers in the browser even though they previously saved cleanly.
  return isHttpsUrl(value);
}

export function canUploadCover(file: { size: number; type: string }): {
  ok: boolean;
  message?: string;
} {
  if (!file.type.startsWith("image/")) {
    return { ok: false, message: "Please choose an image file." };
  }

  if (file.size > MAX_COVER_IMAGE_BYTES) {
    return { ok: false, message: "Images must be 5 MB or smaller." };
  }

  return { ok: true };
}
