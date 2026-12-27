import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parsePageParam,
  resolvePage,
  resolvePageSize,
  totalPagesFor,
} from "../src/backend/lib/pagination";

test("resolvePageSize falls back for absent/invalid input", () => {
  assert.equal(resolvePageSize(undefined, 20, 50), 20);
  assert.equal(resolvePageSize(Number.NaN, 20, 50), 20);
  assert.equal(resolvePageSize(Number.POSITIVE_INFINITY, 20, 50), 20);
});

test("resolvePageSize clamps to [1, max] and floors fractions", () => {
  assert.equal(resolvePageSize(0, 20, 50), 1);
  assert.equal(resolvePageSize(-5, 20, 50), 1);
  assert.equal(resolvePageSize(999, 20, 50), 50);
  assert.equal(resolvePageSize(25.9, 20, 50), 25);
  assert.equal(resolvePageSize(20, 20, 50), 20);
});

test("resolvePage clamps into [1, totalPages]", () => {
  assert.equal(resolvePage(undefined, 5), 1);
  assert.equal(resolvePage(0, 5), 1);
  assert.equal(resolvePage(-2, 5), 1);
  assert.equal(resolvePage(Number.NaN, 5), 1);
  assert.equal(resolvePage(3, 5), 3);
  assert.equal(resolvePage(99, 5), 5);
  assert.equal(resolvePage(2.7, 5), 2);
});

test("totalPagesFor always yields at least one page", () => {
  assert.equal(totalPagesFor(0, 20), 1);
  assert.equal(totalPagesFor(1, 20), 1);
  assert.equal(totalPagesFor(20, 20), 1);
  assert.equal(totalPagesFor(21, 20), 2);
  assert.equal(totalPagesFor(100, 20), 5);
});

test("parsePageParam accepts only plain positive digit strings", () => {
  assert.equal(parsePageParam("1"), 1);
  assert.equal(parsePageParam("42"), 42);
  assert.equal(parsePageParam("007"), 7);
  for (const value of [undefined, "", "0", "-1", "2abc", "2.9", " 2", "2 ", "1e3", "abc"]) {
    assert.equal(parsePageParam(value), undefined, `expected ${JSON.stringify(value)} to be undefined`);
  }
  // Repeated params: first value wins (matches other searchParams readers).
  assert.equal(parsePageParam(["3", "9"]), 3);
  assert.equal(parsePageParam([]), undefined);
});
