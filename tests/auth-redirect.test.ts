import test from "node:test";
import assert from "node:assert/strict";
import {
  getSafeCallbackUrl,
  resolveAuthRedirect,
} from "../src/backend/lib/auth-redirect";

test("getSafeCallbackUrl keeps local paths", () => {
  assert.equal(
    getSafeCallbackUrl("/dashboard/edit/abc?tab=content"),
    "/dashboard/edit/abc?tab=content",
  );
});

test("getSafeCallbackUrl falls back for empty values", () => {
  assert.equal(getSafeCallbackUrl(undefined), "/dashboard");
  assert.equal(getSafeCallbackUrl(""), "/dashboard");
});

test("getSafeCallbackUrl rejects external and protocol-relative redirects", () => {
  assert.equal(getSafeCallbackUrl("https://evil.example"), "/dashboard");
  assert.equal(getSafeCallbackUrl("//evil.example"), "/dashboard");
  assert.equal(getSafeCallbackUrl("javascript:alert(1)"), "/dashboard");
});

test("getSafeCallbackUrl rejects backslash and non-string callback values", () => {
  assert.equal(getSafeCallbackUrl("/\\evil.example"), "/dashboard");
  assert.equal(getSafeCallbackUrl(42), "/dashboard");
  assert.equal(getSafeCallbackUrl(null), "/dashboard");
});

test("getSafeCallbackUrl rejects percent-encoded protocol-relative tricks", () => {
  assert.equal(getSafeCallbackUrl("/%2f%2fevil.example"), "/dashboard");
  assert.equal(getSafeCallbackUrl("/%2Fevil.example"), "/dashboard");
  assert.equal(getSafeCallbackUrl("/%5cevil.example"), "/dashboard");
  assert.equal(getSafeCallbackUrl("/%5Cevil.example"), "/dashboard");
});

test("getSafeCallbackUrl rejects control chars, traversal, and oversized values", () => {
  assert.equal(getSafeCallbackUrl("/dashboard\nhttps://evil.example"), "/dashboard");
  assert.equal(getSafeCallbackUrl("/dashboard\r\nLocation: evil"), "/dashboard");
  assert.equal(getSafeCallbackUrl("/dashboard/../../etc/passwd"), "/dashboard");
  assert.equal(getSafeCallbackUrl("/dashboard/%2e%2e/etc"), "/dashboard");
  assert.equal(getSafeCallbackUrl(`/dashboard/${"a".repeat(600)}`), "/dashboard");
  // Backslash anywhere, not just at the start.
  assert.equal(getSafeCallbackUrl("/dashboard\\evil"), "/dashboard");
});


const BASE = "https://inkspace.example";

test("resolveAuthRedirect keeps same-origin absolute URLs (path+query only)", () => {
  assert.equal(
    resolveAuthRedirect(`${BASE}/dashboard/edit/abc?tab=content`, BASE),
    `${BASE}/dashboard/edit/abc?tab=content`,
  );
  assert.equal(resolveAuthRedirect(BASE, BASE), `${BASE}/`);
  // Trailing slash on baseUrl is normalized away.
  assert.equal(
    resolveAuthRedirect(`/dashboard`, `${BASE}/`),
    `${BASE}/dashboard`,
  );
});

test("resolveAuthRedirect sends foreign origins to /dashboard", () => {
  assert.equal(
    resolveAuthRedirect("https://evil.example/dashboard", BASE),
    `${BASE}/dashboard`,
  );
  // Regression: the old string-prefix check treated these as same-origin
  // because they start with the base URL text.
  assert.equal(
    resolveAuthRedirect("https://inkspace.example.evil.example/phish", BASE),
    `${BASE}/dashboard`,
  );
  assert.equal(
    resolveAuthRedirect("https://inkspace.example@evil.example/phish", BASE),
    `${BASE}/dashboard`,
  );
  // Different scheme or port is a different origin.
  assert.equal(
    resolveAuthRedirect("http://inkspace.example/dashboard", BASE),
    `${BASE}/dashboard`,
  );
  assert.equal(
    resolveAuthRedirect("https://inkspace.example:8443/dashboard", BASE),
    `${BASE}/dashboard`,
  );
});

test("resolveAuthRedirect validates relative and tricky inputs like callbackUrls", () => {
  assert.equal(resolveAuthRedirect("/dashboard/new", BASE), `${BASE}/dashboard/new`);
  assert.equal(resolveAuthRedirect("//evil.example", BASE), `${BASE}/dashboard`);
  assert.equal(resolveAuthRedirect("/\\evil.example", BASE), `${BASE}/dashboard`);
  assert.equal(resolveAuthRedirect("", BASE), `${BASE}/dashboard`);
  assert.equal(
    resolveAuthRedirect(`${BASE}/%2f%2fevil.example`, BASE),
    `${BASE}/dashboard`,
  );
  assert.equal(
    resolveAuthRedirect("javascript:alert(1)", BASE),
    `${BASE}/dashboard`,
  );
});
