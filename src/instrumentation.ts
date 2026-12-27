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
    try {
      assertProductionEnv();
    } catch (error) {
      // Fail fast for real: merely throwing here leaves a zombie server
      // that answers 500 to every request (verified live) — health checks
      // fail confusingly and nothing alerts on the actual misconfig.
      // Exiting surfaces the `[env]` lines logged above and lets the
      // platform restart/alert on the crash loop instead.
      console.error(
        "[env] Production environment validation failed; refusing to serve traffic:",
        error instanceof Error ? error.message : String(error),
      );
      process.exit(1);
    }
  }
}
