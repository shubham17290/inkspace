import test from "node:test";
import assert from "node:assert/strict";
import { isHttpUrl, isHttpsUrl, isSameOriginPath } from "../src/backend/lib/url";
import { getSiteUrl } from "../src/backend/lib/constants";

test("isHttpUrl accepts http and https URLs", () => {
  assert.equal(isHttpUrl("http://example.com/cover.jpg"), true);
  assert.equal(isHttpUrl("https://res.cloudinary.com/demo/cover.jpg"), true);
});

test("isHttpUrl rejects other schemes and relative values", () => {
  for (const value of [
    "",
    "javascript:alert(1)",
    "data:image/png;base64,abc",
    "ftp://example.com/x.jpg",
    "/covers/local.svg",
    "example.com/cover.jpg",
  ]) {
    assert.equal(isHttpUrl(value), false, `expected ${value} to be invalid`);
  }
});

test("isHttpsUrl accepts only https URLs (cover images / CSP)", () => {
  assert.equal(isHttpsUrl("https://res.cloudinary.com/demo/cover.jpg"), true);
  assert.equal(isHttpsUrl("http://example.com/cover.jpg"), false);
  assert.equal(isHttpsUrl(""), false);
  assert.equal(isHttpsUrl("javascript:alert(1)"), false);
  assert.equal(isHttpsUrl("/covers/local.svg"), false);
});

test("getSiteUrl prefers SITE_URL, falls back to APP_URL, then localhost", () => {
  assert.equal(
    getSiteUrl({
      NEXT_PUBLIC_SITE_URL: "https://inkspace.example/",
      NEXT_PUBLIC_APP_URL: "https://app.example.com",
    }),
    "https://inkspace.example",
  );
  assert.equal(
    getSiteUrl({ NEXT_PUBLIC_APP_URL: "https://app.example.com/" }),
    "https://app.example.com",
  );
  // Regression: APP_URL-only production config must never resolve to a
  // hard-coded example domain.
  assert.equal(getSiteUrl({}), "http://localhost:3000");
  assert.equal(
    getSiteUrl({
      NEXT_PUBLIC_SITE_URL: "  ",
      NEXT_PUBLIC_APP_URL: "https://app.example.com",
    }),
    "https://app.example.com",
  );
});

test("isSameOriginPath accepts only clean absolute local paths", () => {
  assert.equal(isSameOriginPath("/covers/quiet-web.svg"), true);
  assert.equal(isSameOriginPath("/blog/some-post"), true);
  for (const value of [
    "",
    "covers/relative.svg",
    "//evil.example/x.jpg",
    "/\\evil.example/x.jpg",
    "/dashboard\\evil",
    "/%2fevil.example",
    "/%5cevil.example",
    "https://example.com/cover.jpg",
    "/covers/has space.jpg",
    "/covers/new\nline.jpg",
  ]) {
    assert.equal(isSameOriginPath(value), false, `expected ${JSON.stringify(value)} to be rejected`);
  }
});
