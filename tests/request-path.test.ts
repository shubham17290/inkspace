import test from "node:test";
import assert from "node:assert/strict";
import {
  isSafeDashboardPath,
  resolveDashboardPath,
  sanitizePathComponent,
} from "../src/backend/lib/request-path";

test("sanitizePathComponent strips control characters", () => {
  assert.equal(sanitizePathComponent("/dashboard\r\n"), "/dashboard");
  assert.equal(sanitizePathComponent("/dash\tboard\0"), "/dashboard");
  assert.equal(sanitizePathComponent("/dashboard/edit/abc"), "/dashboard/edit/abc");
});

test("isSafeDashboardPath accepts same-origin dashboard paths", () => {
  assert.equal(isSafeDashboardPath("/dashboard"), true);
  assert.equal(isSafeDashboardPath("/dashboard/new"), true);
  assert.equal(isSafeDashboardPath("/dashboard/edit/abc?tab=content"), true);
});

test("isSafeDashboardPath rejects external and protocol-relative targets", () => {
  for (const value of [
    "",
    "/",
    "/login",
    "/register",
    "/dashboardxyz",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
  ]) {
    assert.equal(isSafeDashboardPath(value), false, `expected ${value} to be unsafe`);
  }
});

test("isSafeDashboardPath strips control characters before validating", () => {
  // Control characters are removed, leaving a valid dashboard path.
  assert.equal(isSafeDashboardPath("/dashboard\r\n"), true);
  assert.equal(isSafeDashboardPath(`/dashboard/${"a".repeat(600)}`), false);
});

test("resolveDashboardPath returns the reconstructed path when safe", () => {
  assert.equal(
    resolveDashboardPath("/dashboard/edit/abc", "?tab=content", "/dashboard"),
    "/dashboard/edit/abc?tab=content",
  );
  // Query strings must survive on the bare /dashboard route too.
  assert.equal(
    resolveDashboardPath("/dashboard", "?tab=drafts", "/dashboard"),
    "/dashboard?tab=drafts",
  );
});

test("resolveDashboardPath falls back for missing or unsafe paths", () => {
  assert.equal(resolveDashboardPath(null, null, "/dashboard/new"), "/dashboard/new");
  assert.equal(resolveDashboardPath("/login", "", "/dashboard"), "/dashboard");
  assert.equal(
    resolveDashboardPath("https://evil.example", "", "/dashboard"),
    "/dashboard",
  );
  assert.equal(
    resolveDashboardPath("/dashboard/../../etc/passwd", "", "/dashboard"),
    "/dashboard",
  );
  assert.equal(
    isSafeDashboardPath("/dashboard/../../etc/passwd"),
    false,
  );
});

test("isSafeDashboardPath rejects percent-encoded traversal segments", () => {
  assert.equal(isSafeDashboardPath("/dashboard/%2e%2e/secret"), false);
  assert.equal(isSafeDashboardPath("/dashboard/%2E%2E/secret"), false);
  assert.equal(isSafeDashboardPath("/dashboard/.%2e/secret"), false);
  assert.equal(isSafeDashboardPath("/dashboard/%2e./secret"), false);
  assert.equal(isSafeDashboardPath("/dashboard/edit/abc"), true);
});

test("resolveDashboardPath only appends search strings starting with ?", () => {
  // Regression: a non-query `x-search` value was appended verbatim,
  // smuggling extra path segments into the post-login target.
  assert.equal(
    resolveDashboardPath("/dashboard", "//evil.example", "/dashboard"),
    "/dashboard",
  );
  assert.equal(
    resolveDashboardPath("/dashboard", "?tab=drafts", "/dashboard"),
    "/dashboard?tab=drafts",
  );
});
