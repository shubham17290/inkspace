import assert from "node:assert/strict";
import { test } from "node:test";
import { optimizeCloudinaryUrl } from "../src/backend/lib/image-url";
import { logError } from "../src/backend/lib/log";
import { revalidatePublishedContent } from "../src/backend/lib/public-cache";

/* ------------------------- Cloudinary delivery ------------------------- */

test("optimizeCloudinaryUrl inserts a delivery transform for upload URLs", () => {
  const src =
    "https://res.cloudinary.com/demo/image/upload/v1700/inkspace/covers/cat.jpg";
  assert.equal(
    optimizeCloudinaryUrl(src, 800),
    "https://res.cloudinary.com/demo/image/upload/w_800,q_auto,f_auto/v1700/inkspace/covers/cat.jpg",
  );
});

test("optimizeCloudinaryUrl is idempotent and leaves other URLs untouched", () => {
  const already =
    "https://res.cloudinary.com/demo/image/upload/w_400,q_auto/v1/x.jpg";
  assert.equal(optimizeCloudinaryUrl(already, 800), already);
  // User-supplied https covers and same-origin paths are not ours to rewrite.
  assert.equal(
    optimizeCloudinaryUrl("https://example.com/photo.jpg", 800),
    "https://example.com/photo.jpg",
  );
  assert.equal(optimizeCloudinaryUrl("/covers/local.jpg", 800), "/covers/local.jpg");
  // Non-upload Cloudinary resource types are untouched.
  assert.equal(
    optimizeCloudinaryUrl(
      "https://res.cloudinary.com/demo/image/fetch/https://example.com/x.jpg",
      800,
    ),
    "https://res.cloudinary.com/demo/image/fetch/https://example.com/x.jpg",
  );
  // Degenerate widths never transform.
  assert.equal(optimizeCloudinaryUrl("https://res.cloudinary.com/d/image/upload/v1/x.jpg", 0), "https://res.cloudinary.com/d/image/upload/v1/x.jpg");
  assert.equal(optimizeCloudinaryUrl("", 800), "");
});

/* --------------------------- structured logging ------------------------ */

function captureErrorLog(run: () => void): Record<string, unknown> {
  const original = console.error;
  let line = "";
  console.error = (value: unknown) => {
    line = String(value);
  };
  try {
    run();
  } finally {
    console.error = original;
  }
  return JSON.parse(line) as Record<string, unknown>;
}

test("logError emits single-line JSON with scope and redacts sensitive keys", () => {
  const entry = captureErrorLog(() =>
    logError("test-scope", "something failed", {
      userId: "u1",
      token: "raw-secret-token",
      passwordHash: "bcrypt-hash",
      content: "<p>private draft body</p>",
      error: "boom",
    }),
  );
  assert.equal(entry.level, "error");
  assert.equal(entry.scope, "test-scope");
  assert.equal(entry.message, "something failed");
  assert.equal(entry.userId, "u1");
  assert.equal(entry.error, "boom");
  assert.ok(!("token" in entry));
  assert.ok(!("passwordHash" in entry));
  assert.ok(!("content" in entry));
  assert.ok(typeof entry.ts === "string");
});

test("logError serializes Error meta without leaking stack in production", () => {
  const env = process.env as Record<string, string | undefined>;
  const prevEnv = env.NODE_ENV;
  env.NODE_ENV = "production";
  try {
    const entry = captureErrorLog(() =>
      logError("test-scope", "kaboom", new Error("database exploded")),
    );
    assert.equal(entry.errorName, "Error");
    assert.equal(entry.errorMessage, "database exploded");
    assert.ok(!("errorStack" in entry));
  } finally {
    env.NODE_ENV = prevEnv;
  }
});

/* ------------------------------ cache helper --------------------------- */

test("revalidatePublishedContent never throws outside a request context", () => {
  assert.doesNotThrow(() => revalidatePublishedContent());
});
