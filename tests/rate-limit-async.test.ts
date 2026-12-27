import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createMemoryRateLimiter,
  getSharedRateLimiter,
  hasUpstashConfig,
  hashRateLimitKeyPart,
} from "../src/backend/lib/rate-limit";

test("memory async limiter preserves failure-only peek/hit/reset semantics", async () => {
  const limiter = createMemoryRateLimiter({ max: 2, windowMs: 60_000 });

  // Peeking never consumes quota (the login pre-check).
  assert.equal((await limiter.peek("k")).allowed, true);
  assert.equal((await limiter.peek("k")).allowed, true);

  // Two failures recorded within the limit.
  assert.equal((await limiter.hit("k")).allowed, true);
  assert.equal((await limiter.hit("k")).allowed, true);

  // Budget exhausted: peek blocks before credentials are even checked.
  const blocked = await limiter.peek("k");
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterMs > 0);
  assert.equal((await limiter.hit("k")).allowed, false);

  // Successful login path resets the bucket.
  await limiter.reset("k");
  assert.equal((await limiter.peek("k")).allowed, true);
});

test("hashRateLimitKeyPart is stable, normalized, and hides the raw email", () => {
  const a = hashRateLimitKeyPart("User@Example.com");
  const b = hashRateLimitKeyPart("  user@example.com ");
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.ok(!a.includes("example"));
  assert.notEqual(a, hashRateLimitKeyPart("other@example.com"));
});

const runLocalSelection =
  !hasUpstashConfig() && process.env.NODE_ENV !== "production";
const selectionTest = runLocalSelection ? test : test.skip;

selectionTest("getSharedRateLimiter uses memory outside production when Upstash is absent", async () => {
  const limiter = getSharedRateLimiter("test-shared-selection", {
    max: 3,
    windowMs: 60_000,
  });
  assert.equal((await limiter.peek("probe")).allowed, true);
  assert.equal((await limiter.hit("probe")).allowed, true);
  await limiter.reset("probe");
  assert.equal((await limiter.peek("probe")).allowed, true);
});
