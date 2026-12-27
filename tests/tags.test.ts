import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeTagList } from "../src/backend/lib/tags";

test("normalizeTagList trims, collapses whitespace, slugifies", () => {
  const result = normalizeTagList(["  Web   Design ", "TypeScript"]);
  assert.deepEqual(result, {
    ok: true,
    tags: [
      { name: "Web Design", slug: "web-design" },
      { name: "TypeScript", slug: "typescript" },
    ],
  });
});

test("normalizeTagList dedupes by slug keeping first casing", () => {
  const result = normalizeTagList(["Design", "design", "DESIGN"]);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.tags, [{ name: "Design", slug: "design" }]);
  }
});

test("normalizeTagList rejects symbol-only and overlong tags", () => {
  const symbols = normalizeTagList(["!!!"]);
  assert.equal(symbols.ok, false);
  const overlong = normalizeTagList(["a".repeat(31)]);
  assert.equal(overlong.ok, false);
});

test("normalizeTagList enforces the per-article cap", () => {
  const result = normalizeTagList(["a", "b", "c", "d", "e", "f"]);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.message, /at most 5 tags/);
});

test("normalizeTagList tolerates nullish and empty input", () => {
  assert.deepEqual(normalizeTagList(undefined), { ok: true, tags: [] });
  assert.deepEqual(normalizeTagList(null), { ok: true, tags: [] });
  assert.deepEqual(normalizeTagList([]), { ok: true, tags: [] });
  assert.deepEqual(normalizeTagList(["", "  "]), { ok: true, tags: [] });
});

test("normalizeTagList rejects non-list and non-string items", () => {
  assert.equal(normalizeTagList("design").ok, false);
  assert.equal(normalizeTagList([42]).ok, false);
  assert.equal(normalizeTagList([null]).ok, false);
});
