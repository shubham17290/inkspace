/**
 * Validation for post-login callback URLs arriving via query params
 * (`/login?callbackUrl=…`).
 *
 * This mirrors the strictness of `backend/lib/request-path.ts` (which
 * guards dashboard reconstruction): only same-origin absolute paths are
 * accepted. External URLs, protocol-relative `//host` / `/%2f%2fhost`,
 * backslashes, control characters, and `..` traversal segments all fall
 * back to `/dashboard`. Previously this only checked for a leading `/`
 * (and not `//` / `/\`), which let through values like `/%2f%2fevil.example`
 * or URLs containing raw control characters.
 */

const MAX_CALLBACK_URL_LENGTH = 512;
// Space through DEL — raw control characters can never appear in a
// legitimate path and can break header/redirect parsing downstream.
const CONTROL_CHARS = /[\u0000-\u0020\u007f]/;

export function getSafeCallbackUrl(value: unknown): string {
  if (typeof value !== "string") {
    return "/dashboard";
  }

  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\") ||
    value.length === 0 ||
    value.length > MAX_CALLBACK_URL_LENGTH ||
    CONTROL_CHARS.test(value) ||
    value.includes("\\")
  ) {
    return "/dashboard";
  }

  // Percent-encoded protocol-relative tricks: /%2f%2fevil.example,
  // /%5cevil.example — browsers/proxies may decode these into // or /\.
  const lower = value.toLowerCase();
  if (lower.startsWith("/%2f") || lower.startsWith("/%5c")) {
    return "/dashboard";
  }

  // Traversal, raw or percent-encoded: /dashboard/../../etc, /%2e%2e/…
  const pathPart = value.split(/[?#]/)[0] ?? "";
  if (
    pathPart.split("/").some((segment) => segment === "..") ||
    lower.includes("/%2e%2e") ||
    lower.includes("%2e%2e/")
  ) {
    return "/dashboard";
  }

  return value;
}
