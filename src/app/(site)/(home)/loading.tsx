import { Skeleton } from "@/frontend/components/ui/skeleton";
import type { CSSProperties } from "react";

/** Tunables */
const CARD_COUNT = 3;
const STAGGER_MS = 60;

/** Small helper so staggered delays stay declarative. */
const delay = (step: number): CSSProperties => ({
  animationDelay: `${step * STAGGER_MS}ms`
});

export default function SiteLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      {/* Announced once to screen readers; the rest is purely decorative. */}
      <span className="sr-only">Loading page content, please wait…</span>

      <div aria-hidden="true">
        {/* ——— Hero ————————————————————————————————— */}
        <section className="border-b border-line">
          <div className="shell grid gap-12 py-14 md:py-16 lg:grid-cols-[0.88fr_1.12fr] lg:gap-16 lg:py-24">
            {/* Left: copy block */}
            <div className="flex flex-col justify-center">
              <Skeleton className="h-3 w-44" style={delay(0)} />

              <div className="mt-7 space-y-4">
                <Skeleton className="h-14 w-full max-w-lg" style={delay(1)} />
                <Skeleton className="h-14 w-[85%] max-w-md" style={delay(2)} />
                <Skeleton className="h-14 w-[55%] max-w-xs" style={delay(3)} />
              </div>

              <div className="mt-8 space-y-2.5">
                <Skeleton className="h-4 w-full max-w-md" style={delay(4)} />
                <Skeleton className="h-4 w-[80%] max-w-sm" style={delay(5)} />
              </div>

              <div className="mt-9 flex flex-wrap gap-3">
                <Skeleton className="h-12 w-40 rounded-full" style={delay(6)} />
                <Skeleton className="h-12 w-36 rounded-full" style={delay(7)} />
              </div>
            </div>

            {/* Right: media + caption */}
            <div>
              <Skeleton className="h-3 w-32" style={delay(1)} />
              <Skeleton
                className="mt-5 aspect-[16/10] w-full rounded-xl"
                style={delay(2)}
              />
              <Skeleton className="mt-6 h-9 w-[80%]" style={delay(3)} />
              <div className="mt-3 space-y-2">
                <Skeleton className="h-4 w-full" style={delay(4)} />
                <Skeleton className="h-4 w-[70%]" style={delay(5)} />
              </div>
            </div>
          </div>
        </section>

        {/* ——— Content grid ————————————————————————— */}
        <section className="shell py-14 md:py-20">
          <div className="flex flex-col gap-6 border-b border-line pb-7 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Skeleton className="h-3 w-24" style={delay(0)} />
              <Skeleton className="mt-3 h-10 w-56" style={delay(1)} />
            </div>
            <Skeleton
              className="h-12 w-full rounded-full sm:w-80"
              style={delay(2)}
            />
          </div>

          <div className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: CARD_COUNT }).map((_, index) => (
              <div key={index}>
                <Skeleton
                  className="aspect-[4/3] w-full rounded-lg"
                  style={delay(index)}
                />
                <Skeleton className="mt-5 h-3 w-28" style={delay(index + 1)} />
                <Skeleton
                  className="mt-3 h-7 w-[90%]"
                  style={delay(index + 2)}
                />
                <Skeleton
                  className="mt-2 h-4 w-full"
                  style={delay(index + 3)}
                />
                <Skeleton className="mt-2 h-4 w-2/3" style={delay(index + 4)} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
