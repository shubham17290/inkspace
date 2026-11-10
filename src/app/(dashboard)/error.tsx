"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="shell flex min-h-[55vh] flex-col items-center justify-center py-20 text-center">
      <p className="eyebrow">Dashboard unavailable</p>
      <h1 className="mt-3 max-w-lg font-serif text-[clamp(2.1rem,4vw,3.2rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-ink">
        Your desk is temporarily out of reach.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        We could not load your articles just now. Nothing has been lost — try
        again in a moment.
      </p>
      <Button onClick={reset} className="mt-8">
        <RotateCcw className="size-4" />
        Try again
      </Button>
    </section>
  );
}
