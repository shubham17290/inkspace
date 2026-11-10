"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Home, RotateCcw } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

const IS_DEV = process.env.NODE_ENV !== "production";

export default function EditorError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const retryRef = useRef<HTMLButtonElement>(null);

  /* Move focus to the primary recovery action on mount — the editor was the
     focused context, and a keyboard user would otherwise land on `<body>`. */
  useEffect(() => {
    retryRef.current?.focus();
  }, []);

  /* Log once per instance. `digest` is the correlation ID Next.js assigns
     to server-rendered errors — it maps back to the server logs. */
  useEffect(() => {
    console.error("[EditorError]", error);
    // captureException(error, { tags: { area: "editor" } });
  }, [error]);

  const showDetails = Boolean(error.digest) || IS_DEV;

  return (
    /* `role="alert"` (not `status`) — the editor was the user's active
       workspace, and the swap must be announced immediately.
       `min-h-[55vh]` (not `min-h-screen`) because the dashboard header and
       skip-link shell are already rendered around this boundary; using
       100vh would overflow the viewport by the header height. */
    <div
      role="alert"
      aria-labelledby="editor-error-title"
      className="flex min-h-[55vh] flex-col items-center justify-center bg-paper px-5 text-center"
    >
      <p className="eyebrow text-accent">Editor unavailable</p>
      <h1
        id="editor-error-title"
        className="mt-3 max-w-lg font-serif text-4xl font-semibold leading-[1.05] tracking-[-0.04em] text-ink"
      >
        The page would not open.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        Any changes you saved are safe. Try loading the editor again, or return
        to your dashboard to check your draft.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button ref={retryRef} onClick={reset}>
          <RotateCcw className="size-4" aria-hidden="true" />
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">
            <Home className="size-4" aria-hidden="true" />
            Back to dashboard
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
                Share the reference above if you contact support.
              </p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
