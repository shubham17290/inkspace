import test from "node:test";
import assert from "node:assert/strict";
import { getSafeCallbackUrl } from "../src/backend/lib/auth-redirect";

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
