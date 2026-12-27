import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import {
  initIntegration,
  integrationEnvReady,
  type Harness,
} from "./harness";

/**
 * API-route integration tests (Phase 06.8): health probes and the cover
 * upload endpoint (auth, streaming size enforcement, magic-byte
 * validation, method handling, rate limiting). Cloudinary success paths
 * need real credentials and are verified manually; the 503 gate (valid
 * file, unconfigured provider) is asserted here.
 * Skipped unless TEST_DATABASE_URL points at a db named *test*.
 */

const it = integrationEnvReady() ? test : test.skip;
let h: Harness;
let health: typeof import("../../src/app/api/health/route");
let upload: typeof import("../../src/app/api/upload/route");

before(async () => {
  if (!integrationEnvReady()) return;
  const harness = await initIntegration();
  assert.ok(harness, "integration harness failed to initialise");
  h = harness;
  health = await import("../../src/app/api/health/route");
  upload = await import("../../src/app/api/upload/route");
});

beforeEach(async () => {
  if (!integrationEnvReady()) return;
  await h.cleanup();
  h.setIp(h.freshIp());
  // Determinism: the 503-gate assertions below assume no real Cloudinary
  // credentials, whatever the developer machine happens to have in .env.
  delete process.env.CLOUDINARY_URL;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;
  delete process.env.CLOUDINARY_CLOUD_NAME;
});

after(async () => {
  if (integrationEnvReady()) await h.disconnect();
});

function pngBytes(): Uint8Array {
  const bytes = new Uint8Array(108);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
}

function jpegBytes(): Uint8Array {
  const bytes = new Uint8Array(108);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
}

function uploadRequest(
  bytes: Uint8Array,
  type: string,
  name: string,
): Request {
  const fd = new FormData();
  fd.append("file", new Blob([bytes as unknown as BlobPart], { type }), name);
  return new Request("http://localhost/api/upload", {
    method: "POST",
    body: fd,
  });
}

async function signedInUser() {
  const user = await h.createUser({ emailVerifiedAt: new Date() });
  h.setSession(user.id);
  return user;
}

/* --------------------------------- health ---------------------------------- */

it("health shallow probe returns ok without touching the database", async () => {
  const res = await health.GET(new Request("http://localhost/api/health"));
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    success: boolean;
    data: { status: string; service: string };
  };
  assert.equal(body.success, true);
  assert.equal(body.data.status, "ok");
  assert.equal(body.data.service, "inkspace");
  assert.match(res.headers.get("cache-control") ?? "", /no-store/);
});

it("health HEAD mirrors GET headers with an empty body", async () => {
  const res = await health.HEAD(new Request("http://localhost/api/health"));
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "");
});

it("health deep probe reports the database check against the test DB", async () => {
  const res = await health.GET(
    new Request("http://localhost/api/health?deep=1"),
  );
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    success: boolean;
    data: { status: string; checks: Record<string, { status: string }> };
  };
  assert.equal(body.success, true);
  assert.equal(body.data.checks.database?.status, "ok");
});

/* --------------------------------- upload ---------------------------------- */

it("upload rejects unsupported methods with 405 + Allow", async () => {
  // methodNotAllowed() takes no arguments (Next would pass the request).
  const res = await upload.GET();
  assert.equal(res.status, 405);
  assert.equal(res.headers.get("allow"), "POST");
});

it("upload requires authentication", async () => {
  h.setSession(null);
  const res = await upload.POST(uploadRequest(pngBytes(), "image/png", "c.png"));
  assert.equal(res.status, 401);
});

it("a valid PNG passes all validation gates (503 when Cloudinary unconfigured)", async () => {
  await signedInUser();
  const res = await upload.POST(uploadRequest(pngBytes(), "image/png", "c.png"));
  assert.equal(res.status, 503);
  const body = (await res.json()) as { success: boolean; error: string };
  assert.match(body.error, /not configured/i);
});

it("upload rejects non-image bytes by magic-byte signature", async () => {
  await signedInUser();
  const text = new TextEncoder().encode("this is definitely not an image");
  const res = await upload.POST(uploadRequest(text, "image/png", "c.png"));
  assert.equal(res.status, 400);
  const body = (await res.json()) as { error: string };
  assert.match(body.error, /does not look like/i);
});

it("upload rejects files whose bytes contradict the claimed type", async () => {
  await signedInUser();
  const res = await upload.POST(uploadRequest(jpegBytes(), "image/png", "c.png"));
  assert.equal(res.status, 400);
  const body = (await res.json()) as { error: string };
  assert.match(body.error, /do not match/i);
});

it("upload rejects missing and empty files", async () => {
  await signedInUser();

  const fd = new FormData();
  fd.append("caption", "no file here");
  const missing = await upload.POST(
    new Request("http://localhost/api/upload", { method: "POST", body: fd }),
  );
  assert.equal(missing.status, 400);

  const empty = await upload.POST(
    uploadRequest(new Uint8Array(0), "image/png", "empty.png"),
  );
  assert.equal(empty.status, 400);
  const body = (await empty.json()) as { error: string };
  assert.match(body.error, /empty/i);
});

it("upload enforces the size cap while streaming (413 mid-body)", async () => {
  await signedInUser();
  const SEVEN_MB = 1024 * 1024;
  let sent = 0;
  const chunk = new Uint8Array(SEVEN_MB);
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= 16 * SEVEN_MB) {
        controller.close();
        return;
      }
      sent += chunk.byteLength;
      controller.enqueue(chunk);
    },
  });
  const req = new Request("http://localhost/api/upload", {
    method: "POST",
    body: stream,
    headers: { "content-type": "multipart/form-data; boundary=x" },
    duplex: "half",
  } as RequestInit);
  const res = await upload.POST(req);
  assert.equal(res.status, 413);
});

it("upload rate-limits per IP (429 after the burst budget)", async () => {
  await signedInUser();
  const ip = h.freshIp();
  h.setIp(ip);
  const statuses: number[] = [];
  for (let i = 0; i < 31; i++) {
    const req = new Request("http://localhost/api/upload", {
      method: "POST",
      body: "0123456789",
      headers: { "content-type": "text/plain", "x-forwarded-for": ip },
    });
    const res = await upload.POST(req);
    statuses.push(res.status);
    if (res.status === 429) {
      assert.ok(res.headers.get("retry-after"), "429 must carry Retry-After");
    }
  }
  assert.equal(statuses[30], 429);
  assert.ok(
    statuses.slice(0, 30).every((s) => s === 400),
    "requests before the limit fail validation (400), not throttling",
  );
});
