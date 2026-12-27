"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

/**
 * Root segment error boundary — catches render errors in routes that no
 * nearer boundary covers (previously these fell through to Next's bare
 * default error screen). Segment boundaries (site/dashboard/editor/auth)
 * still take precedence where they exist.
 */
export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="shell flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="eyebrow text-accent">Something went wrong</p>
      <h1 className="mt-3 max-w-lg font-serif text-[clamp(2.4rem,5vw,3.8rem)] font-semibold leading-[1.03] tracking-[-0.04em] text-ink">
        The page lost its train of thought.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        We hit a snag loading this page. It&apos;s likely temporary — try
        again, or head back to the stories.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>
          <RotateCcw className="size-4" aria-hidden="true" />
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Return home</Link>
        </Button>
      </div>
    </section>
  );
}
