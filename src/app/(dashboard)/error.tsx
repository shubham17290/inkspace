"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Home, RotateCcw } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

const IS_DEV = process.env.NODE_ENV !== "production";

export default function DashboardError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const retryBtnRef = useRef<HTMLButtonElement>(null);

  /* Move focus to the primary recovery action so keyboard users land where
     they need to be. `autoFocus` does the same but trips jsx-a11y/no-autofocus. */
  useEffect(() => {
    retryBtnRef.current?.focus();
  }, []);

  /* Report once per instance. In production Next.js redacts `message`;
     `digest` correlates this client error with the server logs. */
  useEffect(() => {
    console.error("[DashboardError]", error);
    // Wire your reporter here, e.g.:
    // captureException(error, { extra: { digest: error.digest } });
  }, [error]);

  const showDetails = Boolean(error.digest) || IS_DEV;

  return (
    <section
      role="alert"
      aria-labelledby="dash-error-title"
      className="shell flex min-h-[55vh] flex-col items-center justify-center py-20 text-center"
    >
      <p className="eyebrow text-accent">Dashboard unavailable</p>
      <h1
        id="dash-error-title"
        className="mt-3 max-w-lg font-serif text-[clamp(2.1rem,4vw,3.2rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-ink"
      >
        Your desk is temporarily out of reach.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        We could not load your articles just now. Nothing has been lost — try
        again in a moment.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Button ref={retryBtnRef} onClick={reset}>
          <RotateCcw className="size-4" aria-hidden="true" />
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/">
            <Home className="size-4" aria-hidden="true" />
            Go to homepage
          </Link>
        </Button>
      </div>

      <p className="mt-6 text-[12px] text-muted">
        If it keeps happening,{" "}
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="font-medium text-accent underline decoration-accent/30 underline-offset-4 transition-colors hover:decoration-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          reload the page
        </button>
        .
      </p>

      {showDetails && (
        <details className="mt-10 w-full max-w-md text-left">
          <summary className="cursor-pointer text-[11px] font-medium uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink">
            Technical details
          </summary>
          <div className="mt-3 space-y-3 rounded-lg border border-line bg-surface p-4 text-[12px]">
            {error.digest && (
              <div className="flex items-start justify-between gap-3">
                <span className="text-muted">Reference</span>
                <code className="select-all rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-ink">
                  {error.digest}
                </code>
              </div>
            )}

            {IS_DEV && (
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-secondary/60 p-3 font-mono text-[11px] leading-relaxed text-ink-soft">
                {error.message}
                {error.stack ? `\n\n${error.stack}` : ""}
              </pre>
            )}

            {error.digest && (
              <p className="text-[11px] leading-relaxed text-muted">
                Share the reference above if you contact support about this.
              </p>
            )}
          </div>
        </details>
      )}
    </section>
  );
}
