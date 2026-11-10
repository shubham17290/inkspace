"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

export default function SiteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="shell flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="mt-3 max-w-lg font-serif text-[clamp(2.4rem,5vw,3.8rem)] font-semibold leading-[1.03] tracking-[-0.04em] text-ink">
        The page lost its train of thought.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        We could not load this story right now. It is likely a temporary
        interruption. Try once more.
      </p>
      <Button onClick={reset} className="mt-8">
        <RotateCcw className="size-4" />
        Try again
      </Button>
    </section>
  );
}
