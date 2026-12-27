/**
 * Request-path helpers.
 *
 * The dashboard/editor layouts reconstruct the URL a user was on so login can
 * send them back to the same place. That value travels in the `x-pathname` /
 * `x-search` request headers, which are set by `middleware.ts`.
 *
 * Security: only same-origin paths under `/dashboard` are valid post-login
 * targets. Everything else (external URLs, protocol-relative `//host`,
 * backslashes, control characters, non-dashboard paths) falls back to a safe
 * default. Validating here — even though middleware overwrites the headers —
 * keeps the guarantee in one place and defends against a misconfigured or
 * bypassed middleware layer.
 */

const CONTROL_CHARS = /[\r\n\t\0]/g;
const MAX_PATH_LENGTH = 512;

/** Strip characters that could break header values or path parsing. */
export function sanitizePathComponent(value: string): string {
  return value.replace(CONTROL_CHARS, "");
}

/**
 * A safe post-login target is a same-origin path that stays inside the
 * authenticated `/dashboard` area.
 */
export function isSafeDashboardPath(path: string): boolean {
  const cleaned = sanitizePathComponent(path);

  if (cleaned.length === 0 || cleaned.length > MAX_PATH_LENGTH) {
    return false;
  }

  if (cleaned.includes("\\")) {
    return false;
  }

  // Reject traversal segments so a crafted value cannot escape the area.
  // Percent-encoded forms (`%2e%2e`, `.%2e`, `%2e.`) are rejected in the
  // same pass — relying on a downstream layer to catch them meant this
  // guard was only safe when both were deployed together.
  const lower = cleaned.toLowerCase();
  if (
    cleaned.split("/").some((segment) => segment === "..") ||
    lower.includes("/%2e%2e") ||
    lower.includes("%2e%2e/") ||
    lower.includes("/.%2e") ||
    lower.includes("/%2e.")
  ) {
    return false;
  }

  return cleaned === "/dashboard" || cleaned.startsWith("/dashboard/");
}

/**
 * Build the post-login target from the current request's path + query.
 * `fallback` is returned when the reconstructed path is not a safe
 * dashboard URL (or when no path is available).
 */
export function resolveDashboardPath(
  pathname: string | null,
  search: string | null,
  fallback: string,
): string {
  if (!pathname) {
    return fallback;
  }

  const cleanPath = sanitizePathComponent(pathname);
  const cleanSearch = sanitizePathComponent(search ?? "");

  // Validate the path on its own — the query string is not part of the
  // `/dashboard` prefix check.
  if (!isSafeDashboardPath(cleanPath)) {
    return fallback;
  }

  if (cleanPath.length + cleanSearch.length > MAX_PATH_LENGTH) {
    return fallback;
  }

  // `x-search` is set by middleware from `URL.search`, which is either
  // empty or starts with "?". Anything else is not a query string —
  // appending it verbatim could smuggle path segments into the target.
  const safeSearch = cleanSearch.startsWith("?") ? cleanSearch : "";
  return `${cleanPath}${safeSearch}`;
}
