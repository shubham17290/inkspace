/**
 * Bounded streaming request-body reader (Phase 06.6).
 *
 * Reads a web `ReadableStream` chunk by chunk while counting bytes, and
 * aborts the moment the running total exceeds `maxBytes` — the limit is
 * enforced *during* the read, so memory stays bounded by
 * `maxBytes + one chunk` no matter what the client sends (missing or
 * lying `Content-Length` included). This replaces the previous
 * "buffer everything with formData(), then check" flow, where an
 * unbounded/chunked body could exhaust memory before any check ran.
 *
 * The buffered result is still capped, so downstream multipart parsing
 * operates on a strictly bounded payload; the per-file size limit is
 * enforced separately by the caller (see `canUploadCover`).
 */

export type ReadBodyResult =
  | { ok: true; body: Buffer }
  | { ok: false; reason: "too_large" | "unreadable" };

export async function readRequestBodyWithLimit(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<ReadBodyResult> {
  if (!body) {
    return { ok: false, reason: "unreadable" };
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        // Stop the source immediately — more bytes never enter memory.
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "unreadable" };
  } finally {
    reader.releaseLock();
  }

  return { ok: true, body: Buffer.concat(chunks, total) };
}
