import test from "node:test";
import assert from "node:assert/strict";
import { loginSchema, registerSchema } from "../src/backend/lib/validations/auth";

test("registerSchema accepts valid input and normalizes email", () => {
  const result = registerSchema.safeParse({
    name: "  Mira Ellison  ",
    email: "  MIRA@Example.COM ",
    password: "a-good-password",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.name, "Mira Ellison");
    assert.equal(result.data.email, "mira@example.com");
  }
});

test("registerSchema rejects an invalid email", () => {
  const result = registerSchema.safeParse({
    name: "Mira Ellison",
    email: "not-an-email",
    password: "a-good-password",
  });

  assert.equal(result.success, false);
});

test("registerSchema rejects a short password", () => {
  const result = registerSchema.safeParse({
    name: "Mira Ellison",
    email: "mira@example.com",
    password: "short",
  });

  assert.equal(result.success, false);
});

test("registerSchema rejects a one-character name", () => {
  const result = registerSchema.safeParse({
    name: "M",
    email: "mira@example.com",
    password: "a-good-password",
  });

  assert.equal(result.success, false);
});

test("loginSchema accepts a valid email and password", () => {
  const result = loginSchema.safeParse({
    email: "Mira@Example.com",
    password: "a-good-password",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.email, "mira@example.com");
  }
});

test("loginSchema rejects an empty password", () => {
  const result = loginSchema.safeParse({
    email: "mira@example.com",
    password: "",
  });

  assert.equal(result.success, false);
});

test("loginSchema rejects a malformed email", () => {
  const result = loginSchema.safeParse({
    email: "not-an-email",
    password: "a-good-password",
  });

  assert.equal(result.success, false);
});

test("registerSchema rejects an oversized password", () => {
  const result = registerSchema.safeParse({
    name: "Mira Ellison",
    email: "mira@example.com",
    password: "a".repeat(73),
  });

  assert.equal(result.success, false);
});

test("loginSchema rejects an oversized password", () => {
  const result = loginSchema.safeParse({
    email: "mira@example.com",
    password: "a".repeat(73),
  });

  assert.equal(result.success, false);
});
