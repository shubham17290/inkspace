import sanitizeHtml from "sanitize-html";
import readingTime from "reading-time";
import { MAX_COVER_IMAGE_BYTES } from "@/backend/lib/constants";
import { isHttpsUrl, isSameOriginPath } from "@/backend/lib/url";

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
    "img",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    code: ["class"],
    img: ["src", "alt", "title", "width", "height", "align"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: {
    a: ["http", "https", "mailto"],
    img: ["http", "https"],
  },
  disallowedTagsMode: "discard",
  transformTags: {
    // Images (Phase 07.1): keep only https or same-origin sources with
    // sane sizing. sanitize-html's scheme check alone lets
    // protocol-relative (`//host/x.png`) and plain `http://` sources
    // through — the former inherits https under CSP `img-src https:`
    // (third-party tracking/hotlinking), the latter is mixed content
    // the CSP would block anyway — so validate explicitly here.
    // width/height must be plain pixel counts or percentages and align
    // one of left/center/right — anything else is dropped, never echoed.
    img: (_tagName, attribs) => {
      const clean: Record<string, string> = {};
      const src = attribs.src?.trim();
      if (src && (isHttpsUrl(src) || isSameOriginPath(src))) {
        clean.src = src;
      }
      if (attribs.alt !== undefined) clean.alt = attribs.alt;
      if (attribs.title !== undefined) clean.title = attribs.title;
      for (const dim of ["width", "height"] as const) {
        const value = attribs[dim];
        if (value && /^\d{1,4}%?$/.test(value.trim())) {
          clean[dim] = value.trim();
        }
      }
      if (
        attribs.align === "left" ||
        attribs.align === "center" ||
        attribs.align === "right"
      ) {
        clean.align = attribs.align;
      }
      return { tagName: "img", attribs: clean };
    },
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

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/**
 * Decode HTML entities in a SINGLE pass.
 *
 * Sequential per-entity replaces double-decode: `&amp;lt;` (the literal text
 * "&lt;") first becomes `&lt;` and then `<` on the next replace — corrupting
 * excerpts/meta descriptions. A single regex pass with a lookup callback
 * decodes each entity exactly once, including numeric forms.
 */
function decodeEntities(text: string): string {
  return text.replace(
    /&(#(?:x[0-9a-fA-F]+|\d+)|[a-zA-Z][a-zA-Z0-9]+);/g,
    (match, body: string) => {
      if (body.startsWith("#")) {
        const codePoint =
          body[1] === "x" || body[1] === "X"
            ? Number.parseInt(body.slice(2), 16)
            : Number.parseInt(body.slice(1), 10);
        if (
          Number.isFinite(codePoint) &&
          codePoint > 0 &&
          codePoint <= 0x10ffff
        ) {
          try {
            return String.fromCodePoint(codePoint);
          } catch {
            return match;
          }
        }
        return match;
      }
      return NAMED_ENTITIES[body.toLowerCase()] ?? match;
    },
  );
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
  // HTTPS only for remote covers: the CSP `img-src https:` directive would
  // block http: covers in the browser even though they previously saved
  // cleanly. Same-origin absolute paths (e.g. the `/covers/*.svg` assets
  // shipped with the seed in `public/covers/`) are also accepted — the CSP
  // allows `img-src 'self'` — so seeded posts stay editable without having
  // to replace a cover they never changed.
  return isHttpsUrl(value) || isSameOriginPath(value);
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
