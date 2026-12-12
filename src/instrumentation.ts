/**
 * Next.js server startup hook (`instrumentation.ts`).
 *
 * `register()` runs once when the Node.js server boots. In production we
 * validate the environment before serving traffic so a missing `DATABASE_URL`
 * or `AUTH_SECRET` fails fast at startup instead of surfacing as a 500 on the
 * first request. Development is intentionally left alone.
 *
 * The checks themselves live in `backend/lib/env.ts` and never log secret
 * values — only variable names and remediation guidance.
 */
export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NODE_ENV === "production"
  ) {
    const { assertProductionEnv } = await import("./backend/lib/env");
    assertProductionEnv();
  }
}
