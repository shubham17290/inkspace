import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

/**
 * Rate limiting, two tiers behind one async interface:
 *
 * - **Shared (production):** Upstash Redis via the official
 *   `@upstash/ratelimit` package — limits hold across serverless
 *   instances. Configured by `UPSTASH_REDIS_REST_URL/TOKEN`; the
 *   production env validator fails boot without them, and this module
 *   also refuses to construct a limiter if it is reached unconfigured.
 *   Redis errors fail **closed** (deny) for all credential/upload routes.
 * - **Memory (development/test):** the original in-process fixed-window
 *   limiter below, used only when Upstash is not configured outside
 *   production. It is never selected silently in production.
 *
 * The sync `createRateLimiter` is kept verbatim (unit-tested, and the
 * memory tier wraps it). Async limiters preserve its exact semantics:
 * `peek` never consumes, `hit` records an attempt, `reset` clears — the
 * login flow pairs peek→hit-on-failure→reset-on-success so successful
 * sign-ins never burn the failure budget.
 */

export type RateLimitOptions = {
  max: number;
  windowMs: number;
  /** Hard cap on tracked keys; oldest buckets are evicted beyond this. */
  maxBuckets?: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetMs: number;
  retryAfterMs: number;
};

type Bucket = { start: number; count: number };

export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, Bucket>();
  const maxBuckets = options.maxBuckets ?? 10_000;

  /**
   * Check whether `key` may proceed *without* consuming quota. Pair with
   * `hit()` on failure and `reset()` on success so legitimate successful
   * attempts (e.g. correct-password logins) don't burn the failure budget
   * and lock users out.
   */
  function peek(key: string, now = Date.now()): RateLimitResult {
    const bucket = buckets.get(key);

    if (!bucket || now - bucket.start >= options.windowMs) {
      return {
        allowed: true,
        remaining: options.max,
        resetMs: now + options.windowMs,
        retryAfterMs: 0,
      };
    }

    if (bucket.count < options.max) {
      return {
        allowed: true,
        remaining: options.max - bucket.count,
        resetMs: bucket.start + options.windowMs,
        retryAfterMs: 0,
      };
    }

    return {
      allowed: false,
      remaining: 0,
      resetMs: bucket.start + options.windowMs,
      retryAfterMs: bucket.start + options.windowMs - now,
    };
  }

  function reset(key: string): void {
    buckets.delete(key);
  }

  return {
    peek,
    reset,
    hit(key: string, now = Date.now()): RateLimitResult {
      const bucket = buckets.get(key);

      if (!bucket || now - bucket.start >= options.windowMs) {
        buckets.set(key, { start: now, count: 1 });
        if (buckets.size > maxBuckets) {
          const oldest = buckets.keys().next().value;
          if (oldest !== undefined && oldest !== key) buckets.delete(oldest);
        }
        return {
          allowed: true,
          remaining: options.max - 1,
          resetMs: now + options.windowMs,
          retryAfterMs: 0,
        };
      }

      bucket.count += 1;
      if (bucket.count <= options.max) {
        return {
          allowed: true,
          remaining: options.max - bucket.count,
          resetMs: bucket.start + options.windowMs,
          retryAfterMs: 0,
        };
      }

      return {
        allowed: false,
        remaining: 0,
        resetMs: bucket.start + options.windowMs,
        retryAfterMs: bucket.start + options.windowMs - now,
      };
    },
  };
}

/**
 * Best-effort client IP from a headers-like object. Trusts the first
 * `X-Forwarded-For` entry — this is only safe when the hosting platform
 * (e.g. Vercel) overwrites/strips client-supplied forwarding headers and
 * sets its own. On hosts where clients can reach the origin directly and
 * spoof `X-Forwarded-For`, prefer a platform-verified header or the
 * socket address instead. Falls back to `"unknown"` when absent.
 */
export function getClientIp(headers: {
  get(name: string): string | null;
}): string {
  const forwarded = headers.get("x-forwarded-for");
  return (forwarded ?? "unknown").split(",")[0]?.trim() || "unknown";
}

/** Extracts a per-client key from an incoming request (X-Forwarded-For first). */
export function getRateLimitKey(request: Request, prefix: string): string {
  return `${prefix}:${getClientIp(request.headers)}`;
}

/**
 * Stable, privacy-conscious key segment for account identifiers (emails):
 * SHA-256 hex (first 32 chars) of the normalized value. Rate-limit keys
 * end up in Redis (and potentially logs) — raw emails should not.
 */
export function hashRateLimitKeyPart(value: string): string {
  return createHash("sha256")
    .update(value.trim().toLowerCase(), "utf8")
    .digest("hex")
    .slice(0, 32);
}

/* -------------------------------------------------------------------------- */
/*  Async shared limiters (Phase 06)                                          */
/* -------------------------------------------------------------------------- */

export interface AsyncRateLimiter {
  /** Check without consuming quota (failure-only accounting uses this gate). */
  peek(key: string): Promise<RateLimitResult>;
  /** Record one attempt and report whether it is within the limit. */
  hit(key: string): Promise<RateLimitResult>;
  /** Clear all recorded attempts for `key` (e.g. after a successful login). */
  reset(key: string): Promise<void>;
}

/** Per-instance memory limiter (development/tests only — see module doc). */
export function createMemoryRateLimiter(
  options: RateLimitOptions,
): AsyncRateLimiter {
  const inner = createRateLimiter(options);
  return {
    async peek(key) {
      return inner.peek(key);
    },
    async hit(key) {
      return inner.hit(key);
    },
    async reset(key) {
      inner.reset(key);
    },
  };
}

function failClosedResult(): RateLimitResult {
  const retryAfterMs = 60_000;
  return {
    allowed: false,
    remaining: 0,
    resetMs: Date.now() + retryAfterMs,
    retryAfterMs,
  };
}

function toUpstashDuration(
  windowMs: number,
): `${number} ms` | `${number} s` | `${number} m` | `${number} h` {
  if (windowMs % 3_600_000 === 0) return `${windowMs / 3_600_000} h`;
  if (windowMs % 60_000 === 0) return `${windowMs / 60_000} m`;
  if (windowMs % 1_000 === 0) return `${windowMs / 1_000} s`;
  return `${windowMs} ms`;
}

/**
 * Distributed limiter backed by Upstash Redis (official client). Fixed
 * window mirrors the in-memory semantics exactly. `ephemeralCache` is
 * disabled so counts are never cached per-instance (that would silently
 * reintroduce per-instance limits). Any Redis failure fails closed:
 * `peek`/`hit` deny, `reset` is best-effort (a stuck bucket only expires).
 */
export function createUpstashRateLimiter(
  name: string,
  options: RateLimitOptions,
): AsyncRateLimiter {
  let ratelimit: Ratelimit | null = null;

  function getRatelimit(): Ratelimit {
    if (!ratelimit) {
      const url = (process.env.UPSTASH_REDIS_REST_URL ?? "").trim();
      const token = (process.env.UPSTASH_REDIS_REST_TOKEN ?? "").trim();
      if (!url || !token) {
        throw new Error(
          `Upstash Redis is not configured (limiter "${name}"). Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.`,
        );
      }
      ratelimit = new Ratelimit({
        redis: new Redis({ url, token }),
        limiter: Ratelimit.fixedWindow(options.max, toUpstashDuration(options.windowMs)),
        prefix: `rl:${name}`,
        ephemeralCache: false,
      });
    }
    return ratelimit;
  }

  return {
    async peek(key) {
      try {
        const { remaining, reset } = await getRatelimit().getRemaining(key);
        const now = Date.now();
        return {
          allowed: remaining > 0,
          remaining,
          resetMs: reset,
          retryAfterMs: remaining > 0 ? 0 : Math.max(0, reset - now),
        };
      } catch {
        return failClosedResult();
      }
    },
    async hit(key) {
      try {
        const result = await getRatelimit().limit(key);
        const now = Date.now();
        return {
          allowed: result.success,
          remaining: result.remaining,
          resetMs: result.reset,
          retryAfterMs: result.success ? 0 : Math.max(0, result.reset - now),
        };
      } catch {
        return failClosedResult();
      }
    },
    async reset(key) {
      try {
        await getRatelimit().resetUsedTokens(key);
      } catch {
        // Best-effort: a failed reset can only leave failures counted
        // until the window expires; it never grants extra attempts.
      }
    },
  };
}

export function hasUpstashConfig(): boolean {
  return (
    (process.env.UPSTASH_REDIS_REST_URL ?? "").trim().length > 0 &&
    (process.env.UPSTASH_REDIS_REST_TOKEN ?? "").trim().length > 0
  );
}

const sharedLimiters = new Map<string, AsyncRateLimiter>();

/**
 * Process-wide shared limiter by name: Upstash when configured; memory
 * only outside production; throws in production when Upstash is missing
 * (fail closed — the boot-time env validator normally catches this first).
 */
export function getSharedRateLimiter(
  name: string,
  options: RateLimitOptions,
): AsyncRateLimiter {
  const cached = sharedLimiters.get(name);
  if (cached) return cached;

  let created: AsyncRateLimiter;
  if (hasUpstashConfig()) {
    created = createUpstashRateLimiter(name, options);
  } else if (process.env.NODE_ENV === "production") {
    throw new Error(
      `Shared rate limiting requires UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in production (limiter "${name}"). Refusing to fall back to per-instance memory limiting.`,
    );
  } else {
    created = createMemoryRateLimiter(options);
  }

  sharedLimiters.set(name, created);
  return created;
}

/**
 * Lazy proxy so module import never resolves backend selection — important
 * because `next build` (NODE_ENV=production) imports route modules before
 * runtime env validation runs. Selection happens on first use instead.
 */
export function createLazyRateLimiter(
  name: string,
  options: RateLimitOptions,
): AsyncRateLimiter {
  let inner: AsyncRateLimiter | null = null;
  const resolve = (): AsyncRateLimiter => {
    inner ??= getSharedRateLimiter(name, options);
    return inner;
  };
  return {
    async peek(key) {
      return resolve().peek(key);
    },
    async hit(key) {
      return resolve().hit(key);
    },
    async reset(key) {
      return resolve().reset(key);
    },
  };
}

/** Shared limiter for credential endpoints (10 attempts / 15 min / key). */
export const authRateLimiter: AsyncRateLimiter = createLazyRateLimiter(
  "auth",
  { max: 10, windowMs: 15 * 60_000 },
);
