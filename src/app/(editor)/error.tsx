"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

export default function EditorError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 text-center">
      <p className="eyebrow">Editor unavailable</p>
      <h1 className="mt-3 max-w-lg font-serif text-4xl font-semibold leading-[1.05] tracking-[-0.04em] text-ink">
        The page would not open.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        Your draft is safe. Try loading the editor again, or return to your
        dashboard.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>
          <RotateCcw className="size-4" />
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
