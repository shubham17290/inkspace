import test from "node:test";
import assert from "node:assert/strict";
import {
  createRateLimiter,
  getClientIp,
  getRateLimitKey,
} from "../src/backend/lib/rate-limit";
import { detectImageType, verifyImageSignature } from "../src/backend/lib/image-signature";
import { canUploadCover } from "../src/backend/lib/content";
import {
  getProductionEnvIssues,
  isEmailVerificationRequired,
} from "../src/backend/lib/env";

/** Tiny 1x1 transparent PNG used for positive signature tests. */
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

test("detectImageType recognizes PNG, JPEG, WEBP, GIF signatures", () => {
  assert.equal(detectImageType(PNG_1X1), "image/png");

  const jpeg = Buffer.alloc(8);
  jpeg.set([0xff, 0xd8, 0xff, 0xe0]);
  assert.equal(detectImageType(jpeg), "image/jpeg");

  const webp = Buffer.alloc(12);
  webp.write("RIFF", 0, "ascii");
  webp.write("WEBP", 8, "ascii");
  assert.equal(detectImageType(webp), "image/webp");

  const gif = Buffer.from("GIF89a", "ascii");
  assert.equal(detectImageType(gif), "image/gif");
});

test("detectImageType rejects non-image bytes and short buffers", () => {
  assert.equal(detectImageType(Buffer.from("not an image", "utf8")), null);
  assert.equal(detectImageType(Buffer.from("PK\x03\x04 zip", "binary")), null);
  assert.equal(detectImageType(Buffer.alloc(3)), null);
  assert.equal(detectImageType(Buffer.alloc(0)), null);
});

test("verifyImageSignature enforces claimed type match", () => {
  assert.equal(verifyImageSignature(PNG_1X1, "image/png").ok, true);
  const mismatch = verifyImageSignature(PNG_1X1, "image/jpeg");
  assert.equal(mismatch.ok, false);
  assert.match((mismatch as { message?: string }).message ?? "", /do not match/);
  const fake = verifyImageSignature(Buffer.from("garbage"), "image/png");
  assert.equal(fake.ok, false);
});

test("createRateLimiter allows under-limit and blocks over-limit in a window", () => {
  const now = 1_700_000_000_000;
  const limiter = createRateLimiter({ max: 3, windowMs: 60_000 });
  assert.equal(limiter.hit("user", now).allowed, true);
  assert.equal(limiter.hit("user", now).allowed, true);
  const third = limiter.hit("user", now);
  assert.equal(third.allowed, true);
  assert.equal(third.remaining, 0);
  const fourth = limiter.hit("user", now);
  assert.equal(fourth.allowed, false);
  assert.ok(fourth.retryAfterMs! > 0);
  // Different keys are independent.
  assert.equal(limiter.hit("other", now).allowed, true);
  // After the window passes, the bucket resets.
  assert.equal(limiter.hit("user", now + 60_000).allowed, true);
});

test("createRateLimiter peek does not consume quota; reset clears failures", () => {
  const now = 1_700_000_000_000;
  const limiter = createRateLimiter({ max: 2, windowMs: 60_000 });
  // Peeking repeatedly never consumes quota.
  assert.equal(limiter.peek("user", now).allowed, true);
  assert.equal(limiter.peek("user", now).allowed, true);
  limiter.hit("user", now);
  limiter.hit("user", now);
  // Budget exhausted: peek blocks without another hit.
  assert.equal(limiter.peek("user", now).allowed, false);
  assert.ok(limiter.peek("user", now).retryAfterMs > 0);
  // Successful login path resets the bucket.
  limiter.reset("user");
  assert.equal(limiter.peek("user", now).allowed, true);
  assert.equal(limiter.hit("user", now).allowed, true);
});

test("createRateLimiter caps memory with oldest-bucket eviction", () => {
  const limiter = createRateLimiter({ max: 1, windowMs: 60_000, maxBuckets: 2 });
  limiter.hit("a", 0);
  limiter.hit("b", 1);
  limiter.hit("c", 2);
  // "a" was evicted, so it starts fresh.
  const again = limiter.hit("a", 3);
  assert.equal(again.allowed, true);
});

test("getProductionEnvIssues flags missing/malformed production variables", () => {
  const issues = getProductionEnvIssues(
    { NODE_ENV: "production" } as NodeJS.ProcessEnv,
    {},
  );
  assert.ok(issues.some((i) => i.includes("DATABASE_URL")));
  assert.ok(issues.some((i) => i.includes("AUTH_SECRET")));
});

test("getProductionEnvIssues passes with a valid production configuration", () => {
  const issues = getProductionEnvIssues(
    { NODE_ENV: "production" } as NodeJS.ProcessEnv,
    {
      DATABASE_URL:
        "postgresql://app:secret@db.example.com:5432/inkspace?sslmode=require&schema=public",
      AUTH_SECRET: "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/==",
      NEXT_PUBLIC_APP_URL: "https://blog.example.com",
      RESEND_API_KEY: "re_test_key",
      EMAIL_FROM: "InkSpace <no-reply@blog.example.com>",
      UPSTASH_REDIS_REST_URL: "https://example-12345.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    },
  );
  assert.deepEqual(issues, []);
});

test("getProductionEnvIssues rejects placeholder AUTH_SECRET values", () => {
  for (const placeholder of [
    "replace-with-a-long-random-secret",
    "replace-me-with-a-real-secret-value",
    "change-me-for-local-dev-only-here",
    "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  ]) {
    const issues = getProductionEnvIssues(
      { NODE_ENV: "production" } as NodeJS.ProcessEnv,
      {
        DATABASE_URL:
          "postgresql://app:secret@db.example.com:5432/inkspace?sslmode=require&schema=public",
        AUTH_SECRET: placeholder,
        NEXT_PUBLIC_APP_URL: "https://blog.example.com",
      },
    );
    assert.ok(
      issues.some((i) => i.includes("placeholder")),
      `expected ${placeholder} to be rejected as a placeholder`,
    );
  }
});

test("getProductionEnvIssues accepts NEXT_PUBLIC_SITE_URL without APP_URL", () => {
  const issues = getProductionEnvIssues(
    { NODE_ENV: "production" } as NodeJS.ProcessEnv,
    {
      DATABASE_URL:
        "postgresql://app:secret@db.example.com:5432/inkspace?sslmode=require&schema=public",
      AUTH_SECRET: "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/==",
      NEXT_PUBLIC_SITE_URL: "https://blog.example.com",
      RESEND_API_KEY: "re_test_key",
      EMAIL_FROM: "InkSpace <no-reply@blog.example.com>",
      UPSTASH_REDIS_REST_URL: "https://example-12345.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    },
  );
  assert.deepEqual(issues, []);
});

test("getProductionEnvIssues warns on AUTH_TRUST_HOST=true in production", () => {
  const issues = getProductionEnvIssues(
    { NODE_ENV: "production", AUTH_TRUST_HOST: "true" } as NodeJS.ProcessEnv,
    {
      DATABASE_URL:
        "postgresql://app:secret@db.example.com:5432/inkspace?sslmode=require&schema=public",
      AUTH_SECRET: "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/==",
      NEXT_PUBLIC_APP_URL: "https://blog.example.com",
    },
  );
  assert.ok(issues.some((i) => i.includes("AUTH_TRUST_HOST")));
});

test("getProductionEnvIssues skips production-only checks outside production", () => {
  assert.deepEqual(
    getProductionEnvIssues({ NODE_ENV: "development" } as NodeJS.ProcessEnv, {}),
    [],
  );
});

test("getClientIp reads the first X-Forwarded-For entry", () => {
  assert.equal(
    getClientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" })),
    "1.2.3.4",
  );
  assert.equal(getClientIp(new Headers({})), "unknown");
});

test("getRateLimitKey combines the prefix with the client IP", () => {
  const request = new Request("http://localhost/", {
    headers: { "x-forwarded-for": "9.9.9.9" },
  });
  assert.equal(getRateLimitKey(request, "login"), "login:9.9.9.9");
});

test("oversized-file guard helper rejects anything above the 5 MB cap", () => {
  assert.equal(canUploadCover({ size: 5 * 1024 * 1024 + 1, type: "image/png" }).ok, false);
  assert.equal(canUploadCover({ size: 5 * 1024 * 1024, type: "image/png" }).ok, true);
});

test("getProductionEnvIssues requires Resend + Upstash in production (Phase 06)", () => {
  const base = {
    DATABASE_URL:
      "postgresql://app:secret@db.example.com:5432/inkspace?sslmode=require&schema=public",
    AUTH_SECRET: "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/==",
    NEXT_PUBLIC_APP_URL: "https://blog.example.com",
  };
  const missing = getProductionEnvIssues(
    { NODE_ENV: "production" } as NodeJS.ProcessEnv,
    { ...base },
  );
  assert.ok(missing.some((i) => i.includes("RESEND_API_KEY")));
  assert.ok(missing.some((i) => i.includes("EMAIL_FROM")));
  assert.ok(missing.some((i) => i.includes("UPSTASH_REDIS_REST_URL")));
  assert.ok(missing.some((i) => i.includes("UPSTASH_REDIS_REST_TOKEN")));

  const malformed = getProductionEnvIssues(
    { NODE_ENV: "production" } as NodeJS.ProcessEnv,
    {
      ...base,
      RESEND_API_KEY: "re_test_key",
      EMAIL_FROM: "not-an-email",
      UPSTASH_REDIS_REST_URL: "http://insecure.example.com",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    },
  );
  assert.ok(malformed.some((i) => i.includes("EMAIL_FROM")));
  assert.ok(malformed.some((i) => i.includes("UPSTASH_REDIS_REST_URL")));

  // Outside production these are optional (dev fallbacks apply).
  assert.deepEqual(
    getProductionEnvIssues({ NODE_ENV: "development" } as NodeJS.ProcessEnv, { ...base }),    [],
  );
});

test("getProductionEnvIssues checks SITE_URL before APP_URL (runtime precedence)", () => {
  // Regression: getSiteUrl() prefers NEXT_PUBLIC_SITE_URL, but the
  // validator checked NEXT_PUBLIC_APP_URL first — an http:// SITE_URL
  // passed validation whenever a valid APP_URL was also set.
  // (Fixture includes valid Phase 06 production credentials — Resend +
  // Upstash — so SITE_URL precedence is the only variable under test.)
  const base = {
    DATABASE_URL:
      "postgresql://app:secret@db.example.com:5432/inkspace?schema=public",
    AUTH_SECRET:
      "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/==",
    RESEND_API_KEY: "re_test_key",
    EMAIL_FROM: "InkSpace <no-reply@blog.example.com>",
    UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "test-token",
  };
  const issues = getProductionEnvIssues(
    { NODE_ENV: "production" } as NodeJS.ProcessEnv,
    {
      ...base,
      NEXT_PUBLIC_SITE_URL: "http://blog.example.com",
      NEXT_PUBLIC_APP_URL: "https://blog.example.com",
    },
  );
  assert.ok(
    issues.some((i) => i.includes("https://")),
    `expected https issue, got: ${issues.join("; ")}`,
  );
  // And the mirror image (good SITE_URL, bad APP_URL) passes, since
  // SITE_URL is the one the app actually uses.
  assert.deepEqual(
    getProductionEnvIssues(
      { NODE_ENV: "production" } as NodeJS.ProcessEnv,
      {
        ...base,
        NEXT_PUBLIC_SITE_URL: "https://blog.example.com",
        NEXT_PUBLIC_APP_URL: "http://blog.example.com",
      },
    ),
    [],
  );
});

test("isEmailVerificationRequired defaults to required, false only opts out", () => {
  assert.equal(isEmailVerificationRequired({}), true);
  assert.equal(isEmailVerificationRequired({ REQUIRE_EMAIL_VERIFICATION: "true" }), true);
  assert.equal(isEmailVerificationRequired({ REQUIRE_EMAIL_VERIFICATION: "false" }), false);
  assert.equal(isEmailVerificationRequired({ REQUIRE_EMAIL_VERIFICATION: " FALSE " }), false);
  // Anything unrecognized keeps the gate on (fail closed).
  assert.equal(isEmailVerificationRequired({ REQUIRE_EMAIL_VERIFICATION: "no" }), true);
});
