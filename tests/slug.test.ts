import test from "node:test";
import assert from "node:assert/strict";
import {
  buildUniqueSlug,
  generateSlug,
  isValidSlug,
  slugCandidate,
} from "../src/backend/lib/slug";

test("generateSlug makes a lowercase hyphenated slug", () => {
  assert.equal(
    generateSlug("Designing for the Quiet Web"),
    "designing-for-the-quiet-web",
  );
});

test("generateSlug normalizes accents, ampersands, punctuation, and smart quotes", () => {
  assert.equal(
    generateSlug("Café & Aperture: Notes on “Slow” Tools"),
    "cafe-and-aperture-notes-on-slow-tools",
  );
});

test("generateSlug falls back to untitled for an empty result", () => {
  assert.equal(generateSlug("  ---  "), "untitled");
});

test("generateSlug truncates on a word boundary within the limit", () => {
  const slug = generateSlug(
    "A very long title about the architecture of attention and other matters",
    30,
  );

  assert.ok(slug.length <= 30);
  assert.ok(!slug.endsWith("-"));
  assert.ok(isValidSlug(slug));
});

test("buildUniqueSlug returns the base when available", () => {
  assert.equal(buildUniqueSlug("A quiet place", []), "a-quiet-place");
});

test("buildUniqueSlug appends incrementing suffixes for taken slugs", () => {
  assert.equal(
    buildUniqueSlug("A quiet place", ["a-quiet-place", "a-quiet-place-2"]),
    "a-quiet-place-3",
  );
});

test("buildUniqueSlug compares taken slugs case-insensitively", () => {
  assert.equal(
    buildUniqueSlug("Field Notes", ["FIELD-NOTES"]),
    "field-notes-2",
  );
});

test("isValidSlug accepts URL-safe lowercase slugs", () => {
  assert.equal(isValidSlug("field-notes-2026"), true);
  assert.equal(isValidSlug("a"), true);
});

test("isValidSlug rejects malformed slugs", () => {
  for (const value of [
    "",
    "-leading",
    "trailing-",
    "double--dash",
    "Has Spaces",
    "Uppercase",
    "under_score",
  ]) {
    assert.equal(isValidSlug(value), false, `expected ${value} to be invalid`);
  }
});

test("slugCandidate matches buildUniqueSlug numbering and length caps", () => {
  assert.equal(slugCandidate("Field Notes", 1), "field-notes");
  assert.equal(slugCandidate("Field Notes", 2), "field-notes-2");
  assert.equal(
    slugCandidate("Field Notes", 3, 100),
    buildUniqueSlug("Field Notes", ["field-notes", "field-notes-2"]),
  );
  const long = slugCandidate("a".repeat(200), 2, 100);
  assert.equal(long.length, 100);
  assert.ok(long.endsWith("-2"));
  assert.ok(isValidSlug(long));
});
