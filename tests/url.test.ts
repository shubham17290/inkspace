import test from "node:test";
import assert from "node:assert/strict";
import { isHttpUrl } from "../src/backend/lib/url";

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
