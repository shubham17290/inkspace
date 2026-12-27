import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isValidUsernameFormat,
  normalizeUsernameInput,
  usernameBaseFrom,
  validateUsername,
} from "../src/backend/lib/username";

test("validateUsername accepts well-formed handles", () => {
  assert.deepEqual(validateUsername("alex-writer"), {
    ok: true,
    username: "alex-writer",
  });
  assert.deepEqual(validateUsername("  Alex99 "), {
    ok: true,
    username: "alex99",
  });
  assert.deepEqual(validateUsername("@priya_writes".replace("_", "-")), {
    ok: true,
    username: "priya-writes",
  });
});

test("validateUsername rejects short, malformed, and reserved handles", () => {
  assert.equal(validateUsername("ab").ok, false);
  assert.equal(validateUsername("a".repeat(31)).ok, false);
  assert.equal(validateUsername("-alex").ok, false);
  assert.equal(validateUsername("alex-").ok, false);
  assert.equal(validateUsername("alex--writer").ok, false);
  assert.equal(validateUsername("alex writer").ok, false);
  assert.equal(validateUsername("admin").ok, false);
  assert.equal(validateUsername("Dashboard").ok, false);
  assert.equal(validateUsername("feed").ok, false);
});

test("isValidUsernameFormat enforces shape only (reserved handled separately)", () => {
  assert.equal(isValidUsernameFormat("inkspace"), true);
  assert.equal(isValidUsernameFormat("InkSpace"), false);
  assert.equal(isValidUsernameFormat(""), false);
});

test("normalizeUsernameInput trims, lowercases, strips leading @", () => {
  assert.equal(normalizeUsernameInput("  @Alex "), "alex");
  assert.equal(normalizeUsernameInput("@@priya"), "priya");
});

test("usernameBaseFrom derives from name, falls back to email, then writer", () => {
  assert.equal(usernameBaseFrom("Alex Morgan", "alex@example.com"), "alex-morgan");
  assert.equal(usernameBaseFrom("!!!", "priya.s@x.io"), "priya-s");
  assert.equal(usernameBaseFrom("!!!", "!!!@x.io"), "writer");
  assert.equal(usernameBaseFrom("", ""), "writer");
  assert.equal(usernameBaseFrom("Al", "al@x.io"), "writer"); // both sources < 3 chars
});

test("usernameBaseFrom truncates to 30 chars without trailing hyphen", () => {
  const base = usernameBaseFrom("A Very Long Display Name Indeed Yes", "a@x.io");
  assert.ok(base.length <= 30);
  assert.ok(!base.endsWith("-"));
});
