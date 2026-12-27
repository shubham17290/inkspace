import assert from "node:assert/strict";
import { after, before, test } from "node:test";

/**
 * Production-mode health-probe auth (Phase 06.8): the deep readiness
 * check must be token-gated in production. Runs in its OWN process
 * (node:test isolates files) because the route reads NODE_ENV /
 * HEALTH_CHECK_TOKEN at module load — both are set before import below.
 * Skipped unless TEST_DATABASE_URL points at a db named *test*.
 */

const testDbUrl = process.env.TEST_DATABASE_URL ?? "";

function dbNameFromUrl(url: string): string {
  try {
    return new URL(url).pathname.replace(/^\//, "");
  } catch {
    return "";
  }
}

const canRun =
  testDbUrl.length > 0 &&
  dbNameFromUrl(testDbUrl).toLowerCase().includes("test");
const it = canRun ? test : test.skip;

type HealthModule = typeof import("../../src/app/api/health/route");
let GET: HealthModule["GET"];
let disconnect: () => Promise<void> = async () => {};

before(async () => {
  if (!canRun) return;
  // @types/node types NODE_ENV as read-only; assign through an index type.
  const env = process.env as Record<string, string | undefined>;
  env.NODE_ENV = "production";
  process.env.HEALTH_CHECK_TOKEN = "test-health-token";
  process.env.DATABASE_URL = testDbUrl;
  const route = await import("../../src/app/api/health/route");
  GET = route.GET;
  const prismaMod = await import("../../src/backend/lib/prisma");
  disconnect = () => prismaMod.prisma.$disconnect();
});

after(async () => {
  await disconnect();
});

it("deep probe without a token is 401 in production", async () => {
  const res = await GET(new Request("http://localhost/api/health?deep=1"));
  assert.equal(res.status, 401);
  const body = (await res.json()) as { success: boolean; error: string };
  assert.equal(body.success, false);
  assert.equal(body.error, "unauthorized");
});

it("deep probe with a wrong token is 401 in production", async () => {
  const res = await GET(
    new Request("http://localhost/api/health?deep=1", {
      headers: { authorization: "Bearer wrong-token" },
    }),
  );
  assert.equal(res.status, 401);
});

it("deep probe with the configured token runs checks (200)", async () => {
  const res = await GET(
    new Request("http://localhost/api/health?deep=1", {
      headers: { authorization: "Bearer test-health-token" },
    }),
  );
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    success: boolean;
    data: { checks: Record<string, { status: string }> };
  };
  assert.equal(body.success, true);
  assert.equal(body.data.checks.database?.status, "ok");
});

it("shallow probe stays public in production", async () => {
  const res = await GET(new Request("http://localhost/api/health"));
  assert.equal(res.status, 200);
});
