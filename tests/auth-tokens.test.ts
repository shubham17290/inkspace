import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMAIL_VERIFICATION_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  generateAuthToken,
  hashAuthToken,
  isAuthTokenExpired,
} from "../src/backend/lib/auth-tokens";

test("generateAuthToken returns 32 random bytes as base64url", () => {
  const token = generateAuthToken();
  assert.equal(token.length, 43);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  // 32 bytes round-trip through base64url.
  assert.equal(Buffer.from(token, "base64url").length, 32);
});

test("generateAuthToken is unique per call", () => {
  const seen = new Set(Array.from({ length: 100 }, () => generateAuthToken()));
  assert.equal(seen.size, 100);
});

test("hashAuthToken is a deterministic SHA-256 hex digest, never the raw token", () => {
  const raw = generateAuthToken();
  const hash = hashAuthToken(raw);
  assert.equal(hash.length, 64);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hash, hashAuthToken(raw));
  assert.notEqual(hash, raw);
  assert.notEqual(hashAuthToken("a"), hashAuthToken("b"));
});

test("token TTLs are short-lived (reset 1h, verification 24h)", () => {
  assert.equal(PASSWORD_RESET_TTL_MS, 60 * 60 * 1000);
  assert.equal(EMAIL_VERIFICATION_TTL_MS, 24 * 60 * 60 * 1000);
});

test("isAuthTokenExpired treats past and boundary instants as expired", () => {
  const now = new Date("2026-12-26T12:00:00.000Z");
  assert.equal(isAuthTokenExpired(new Date(now.getTime() - 1), now), true);
  assert.equal(isAuthTokenExpired(new Date(now.getTime()), now), true);
  assert.equal(isAuthTokenExpired(new Date(now.getTime() + 1), now), false);
});
