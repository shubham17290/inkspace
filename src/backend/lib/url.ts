export function isHttpUrl(value: string): boolean {
  if (!value) {
    return false;
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * HTTPS-only check for user-supplied cover image URLs.
 *
 * Covers must be https because the Content-Security-Policy in
 * `next.config.ts` only allows `img-src https:` — an `http:` cover would
 * save successfully and then be silently blocked in the browser (and
 * would be mixed content on the https site anyway).
 */
export function isHttpsUrl(value: string): boolean {
  if (!value) {
    return false;
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Same-origin absolute path check (e.g. `/covers/quiet-web.svg`).
 *
 * Used for cover images shipped with the app — the seed data stores local
 * paths under `public/covers/`, and the editor round-trips whatever is in
 * the database. Without this allowance, re-saving a seeded post always
 * failed validation ("Enter a valid https image URL") even though the
 * cover never changed.
 *
 * Protocol-relative (`//host`), backslash, control-character, and
 * percent-encoded protocol-relative (`/%2f…`, `/%5c…`) values are rejected
 * so the result can never be reinterpreted as an external URL.
 */
const PATH_CONTROL_CHARS = /[\u0000-\u0020\u007f]/;

export function isSameOriginPath(value: string): boolean {
  if (!value || !value.startsWith("/")) {
    return false;
  }
  if (
    value.startsWith("//") ||
    value.startsWith("/\\") ||
    value.includes("\\") ||
    PATH_CONTROL_CHARS.test(value)
  ) {
    return false;
  }
  const lower = value.toLowerCase();
  if (lower.startsWith("/%2f") || lower.startsWith("/%5c")) {
    return false;
  }
  return true;
}
