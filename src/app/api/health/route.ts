import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/backend/lib/prisma";

/**
 * GET /api/health            → shallow (liveness). Never touches DB.
 * HEAD /api/health           → same, no body (used by load balancers).
 * GET /api/health?deep=1     → readiness. Runs registered checks.
 *                               Requires `Authorization: Bearer $HEALTH_CHECK_TOKEN`
 *                               in production. Public in development.
 */

export const runtime = "nodejs";
/* Force fresh evaluation on every request — health must never be cached. */
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 10;

const STARTED_AT = Date.now();
const VERSION =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ??
  process.env.APP_VERSION ??
  "dev";
const REGION = process.env.VERCEL_REGION ?? process.env.FLY_REGION ?? "local";
const IS_PROD = process.env.NODE_ENV === "production";
const DEEP_CHECK_TOKEN = process.env.HEALTH_CHECK_TOKEN;

/* -------------------------------------------------------------------------- */
/*  Check framework                                                           */
/* -------------------------------------------------------------------------- */

type CheckStatus = "ok" | "degraded" | "down";

interface Check {
  /** Stable identifier surfaced in the response body. */
  name: string;
  /** If true, a failed check flips the overall status to "down" (503). */
  critical: boolean;
  /** Per-check timeout so a hung connection can't stall the whole probe. */
  timeoutMs: number;
  run: () => Promise<void>;
}

interface CheckResult {
  status: CheckStatus;
  latencyMs: number;
  error?: string;
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runCheck(check: Check): Promise<CheckResult> {
  const start = Date.now();
  try {
    await withTimeout(check.run(), check.timeoutMs);
    return { status: "ok", latencyMs: Date.now() - start };
  } catch (err) {
    return {
      status: check.critical ? "down" : "degraded",
      latencyMs: Date.now() - start,
      /* Never leak stack traces or connection strings in production. */
      error: IS_PROD
        ? "check failed"
        : err instanceof Error
          ? err.message
          : String(err)
    };
  }
}

/* -------------------------------------------------------------------------- */
/*  Register your dependency checks here                                      */
/* -------------------------------------------------------------------------- */
/*  Only the checks you list below run on `?deep=1`. Examples:                 */
/*                                                                            */
/*    import { db } from "@/backend/lib/db";                                  */
/*    import { sql } from "drizzle-orm";                                      */
/*                                                                            */
/*    {                                                                       */
/*      name: "database",                                                     */
/*      critical: true,                                                       */
/*      timeoutMs: 1500,                                                      */
/*      run: async () => {                                                    */
/*        await db.execute(sql`SELECT 1`);                                    */
/*      },                                                                    */
/*    },                                                                      */
/*                                                                            */
/*    {                                                                       */
/*      name: "storage",                                                      */
/*      critical: false,                                                      */
/*      timeoutMs: 1500,                                                      */
/*      run: async () => {                                                    */
/*        // HEAD the bucket index — cheap, tells you the bucket exists.      */
/*        const res = await fetch(`${process.env.S3_URL}/health.txt`, {       */
/*          method: "HEAD",                                                   */
/*        });                                                                 */
/*        if (!res.ok) throw new Error(`storage ${res.status}`);               */
/*      },                                                                    */
/*    },                                                                      */
/*                                                                            */
/*  Leave the array empty if you have nothing wired yet — deep checks are     */
/*  then disabled in production (a token must still be set to call them).     */
/* -------------------------------------------------------------------------- */

/**
 * Registered readiness checks. These run only on `GET /api/health?deep=1`
 * (and, in production, only with a valid `Authorization: Bearer` token).
 * A failed `critical` check flips the response to `503 down`.
 */
const checks: Check[] = [
  {
    name: "database",
    critical: true,
    timeoutMs: 2000,
    run: async () => {
      // Lightweight connectivity probe — no model metadata required.
      await prisma.$queryRaw`SELECT 1`;
    },
  },
];

/* -------------------------------------------------------------------------- */
/*  Auth for the deep probe                                                   */
/* -------------------------------------------------------------------------- */

function safeCompare(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function isDeepCheckAuthorized(request: Request): boolean {
  if (!IS_PROD) return true;
  if (!DEEP_CHECK_TOKEN) return false; // disabled in prod if no token configured
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return false;
  return safeCompare(auth.slice(7), DEEP_CHECK_TOKEN);
}

/* -------------------------------------------------------------------------- */
/*  Handlers                                                                  */
/* -------------------------------------------------------------------------- */

const NO_STORE = "no-store, no-cache, must-revalidate";

function shallowBody() {
  return {
    success: true as const,
    data: {
      status: "ok" as const,
      service: "inkspace",
      version: VERSION,
      region: REGION,
      uptimeSeconds: Math.floor((Date.now() - STARTED_AT) / 1000),
      timestamp: new Date().toISOString()
    }
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const wantsDeep = url.searchParams.has("deep");

  /* — Shallow / liveness ——————————————————————————————— */
  if (!wantsDeep) {
    return NextResponse.json(shallowBody(), {
      status: 200,
      headers: { "Cache-Control": NO_STORE, "X-Health-Status": "ok" }
    });
  }

  /* — Deep / readiness ———————————————————————————————— */
  if (!isDeepCheckAuthorized(request)) {
    return NextResponse.json(
      { success: false, error: "unauthorized" },
      { status: 401, headers: { "Cache-Control": NO_STORE } }
    );
  }

  /* If nothing is registered, there's nothing to prove — return shallow. */
  if (checks.length === 0) {
    return NextResponse.json(shallowBody(), {
      status: 200,
      headers: { "Cache-Control": NO_STORE, "X-Health-Status": "ok" }
    });
  }

  const results = await Promise.all(
    checks.map(async (check) => [check.name, await runCheck(check)] as const)
  );
  const detail = Object.fromEntries(results);

  const anyDown = results.some(([, r]) => r.status === "down");
  const anyDegraded = results.some(([, r]) => r.status === "degraded");
  const status: CheckStatus = anyDown
    ? "down"
    : anyDegraded
      ? "degraded"
      : "ok";

  return NextResponse.json(
    {
      success: status !== "down",
      data: {
        status,
        service: "inkspace",
        version: VERSION,
        region: REGION,
        uptimeSeconds: Math.floor((Date.now() - STARTED_AT) / 1000),
        timestamp: new Date().toISOString(),
        checks: detail
      }
    },
    {
      status: status === "down" ? 503 : 200,
      headers: { "Cache-Control": NO_STORE, "X-Health-Status": status }
    }
  );
}

/* HEAD mirrors GET — standard for load balancer probes. */
export async function HEAD(request: Request) {
  const res = await GET(request);
  return new Response(null, { status: res.status, headers: res.headers });
}
