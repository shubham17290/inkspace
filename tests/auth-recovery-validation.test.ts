import assert from "node:assert/strict";
import { test } from "node:test";
import {
  forgotPasswordSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "../src/backend/lib/validations/auth";

const VALID_TOKEN = "a".repeat(43);

test("forgotPasswordSchema accepts and lowercases a valid email", () => {
  const parsed = forgotPasswordSchema.safeParse({ email: "  User@Example.COM " });
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.email, "user@example.com");
});

test("forgotPasswordSchema rejects malformed emails", () => {
  assert.equal(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success, false);
  assert.equal(forgotPasswordSchema.safeParse({ email: "" }).success, false);
  assert.equal(forgotPasswordSchema.safeParse({}).success, false);
});

test("resetPasswordSchema accepts matching strong passwords", () => {
  const parsed = resetPasswordSchema.safeParse({
    token: VALID_TOKEN,
    password: "correct-horse-9",
    confirmPassword: "correct-horse-9",
  });
  assert.equal(parsed.success, true);
});

test("resetPasswordSchema flags mismatched confirmation on confirmPassword", () => {
  const parsed = resetPasswordSchema.safeParse({
    token: VALID_TOKEN,
    password: "correct-horse-9",
    confirmPassword: "correct-horse-8",
  });
  assert.equal(parsed.success, false);
  if (!parsed.success) {
    assert.ok(parsed.error.flatten().fieldErrors.confirmPassword?.length);
  }
});

test("resetPasswordSchema enforces the shared password policy + token shape", () => {
  const shortPw = resetPasswordSchema.safeParse({
    token: VALID_TOKEN,
    password: "short",
    confirmPassword: "short",
  });
  assert.equal(shortPw.success, false);
  if (!shortPw.success) {
    assert.ok(shortPw.error.flatten().fieldErrors.password?.length);
  }

  const shortToken = resetPasswordSchema.safeParse({
    token: "abc",
    password: "correct-horse-9",
    confirmPassword: "correct-horse-9",
  });
  assert.equal(shortToken.success, false);
  if (!shortToken.success) {
    assert.ok(shortToken.error.flatten().fieldErrors.token?.length);
  }
});

test("verifyEmailSchema accepts token-shaped values only", () => {
  assert.equal(verifyEmailSchema.safeParse({ token: VALID_TOKEN }).success, true);
  assert.equal(verifyEmailSchema.safeParse({ token: "nope" }).success, false);
  assert.equal(verifyEmailSchema.safeParse({}).success, false);
});

test("registerSchema password policy unchanged after refactor", () => {
  const bad = registerSchema.safeParse({
    name: "Writer",
    email: "w@example.com",
    password: "short",
  });
  assert.equal(bad.success, false);
  if (!bad.success) {
    assert.match(bad.error.flatten().fieldErrors.password?.[0] ?? "", /at least 8/);
  }
});
