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
