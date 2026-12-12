import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDate,
  getInitials,
  pluralize,
} from "../src/backend/lib/format";

test("formatDate formats a Date with the default pattern", () => {
  assert.equal(formatDate(new Date("2026-11-08T00:00:00.000Z")), "Nov 8, 2026");
});

test("formatDate accepts a string and a custom pattern", () => {
  assert.equal(
    formatDate("2026-11-08T00:00:00.000Z", "MMMM d, yyyy"),
    "November 8, 2026",
  );
});

test("getInitials uses the first and last word", () => {
  assert.equal(getInitials("Mira Voss"), "MV");
  assert.equal(getInitials("Elias Hart"), "EH");
});

test("getInitials handles a single name and falls back to email", () => {
  assert.equal(getInitials("Madonna"), "MA");
  assert.equal(getInitials(null, "mira@example.com"), "M");
  assert.equal(getInitials("", ""), "?");
});

test("pluralize switches on count", () => {
  assert.equal(pluralize(1, "story", "stories"), "1 story");
  assert.equal(pluralize(2, "story", "stories"), "2 stories");
  assert.equal(pluralize(0, "story", "stories"), "0 stories");
});
