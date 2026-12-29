"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

/** Auth-segment error boundary (previously bubbled to the bare root). */
export default function AuthError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="text-center" role="alert">
      <p className="eyebrow text-accent">Something went wrong</p>
      <h1 className="mt-3 font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
        We couldn&apos;t load that just now.
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        It&apos;s likely a brief interruption — your details are safe. Try
        once more.
      </p>
      <Button onClick={reset} className="mt-8">
        <RotateCcw className="size-4" aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}
