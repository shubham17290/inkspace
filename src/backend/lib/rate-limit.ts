/**
 * Lightweight in-memory fixed-window rate limiter.
 *
 * Server-side enforcement for authentication abuse protection. In-memory
 * state is fine for a single-instance MVP deploy; swap for a shared store
 * (Redis) if the app ever runs multi-instance.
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

/** Shared limiter for credential endpoints (10 attempts / 15 min / key). */
export const authRateLimiter = createRateLimiter({
  max: 10,
  windowMs: 15 * 60_000,
});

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
