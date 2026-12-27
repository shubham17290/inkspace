import assert from "node:assert/strict";
import { test } from "node:test";
import { readRequestBodyWithLimit } from "../src/backend/lib/request-body";

function streamOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

test("concatenates chunks under the limit", async () => {
  const result = await readRequestBodyWithLimit(
    streamOf([new Uint8Array([1, 2]), new Uint8Array([3])]),
    10,
  );
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual([...result.body], [1, 2, 3]);
});

test("accepts a body exactly at the limit", async () => {
  const result = await readRequestBodyWithLimit(
    streamOf([new Uint8Array(5), new Uint8Array(5)]),
    10,
  );
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.body.length, 10);
});

test("aborts as too_large the moment the cap is exceeded", async () => {
  const result = await readRequestBodyWithLimit(
    streamOf([new Uint8Array(6), new Uint8Array(6)]),
    10,
  );
  assert.deepEqual(result, { ok: false, reason: "too_large" });
});

test("a single oversized chunk is rejected, not buffered", async () => {
  const result = await readRequestBodyWithLimit(
    streamOf([new Uint8Array(11)]),
    10,
  );
  assert.deepEqual(result, { ok: false, reason: "too_large" });
});

test("missing body is unreadable; empty stream is an empty buffer", async () => {
  assert.deepEqual(await readRequestBodyWithLimit(null, 10), {
    ok: false,
    reason: "unreadable",
  });
  const empty = await readRequestBodyWithLimit(streamOf([]), 10);
  assert.equal(empty.ok, true);
  if (empty.ok) assert.equal(empty.body.length, 0);
});

test("a stream that errors surfaces as unreadable", async () => {
  const failing = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.error(new Error("boom"));
    },
  });
  assert.deepEqual(await readRequestBodyWithLimit(failing, 10), {
    ok: false,
    reason: "unreadable",
  });
});
