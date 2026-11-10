import type { CSSProperties } from "react";
import { Skeleton } from "@/frontend/components/ui/skeleton";
import { cn } from "@/backend/lib/utils";

const ROW_COUNT = 4;
const STAGGER_MS = 50;

/** Declarative stagger — see note about `Skeleton` forwarding `style`. */
const delay = (step: number): CSSProperties => ({
  animationDelay: `${step * STAGGER_MS}ms`
});

export default function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading your writer&apos;s desk…</span>

      <div aria-hidden="true">
        {/* --------------------------- Hero --------------------------- */}
        <section className="border-b border-line">
          <div className="shell py-10 md:py-14">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
              <div className="min-w-0 flex-1">
                <Skeleton className="h-3 w-28" style={delay(0)} />
                <Skeleton
                  className="mt-3 h-12 w-full max-w-md"
                  style={delay(1)}
                />
                <div className="mt-4 space-y-2">
                  <Skeleton className="h-4 w-full max-w-lg" style={delay(2)} />
                  <Skeleton className="h-4 w-[65%] max-w-md" style={delay(2)} />
                </div>
              </div>

              {/* Matches the real "New article" CTA width/height. */}
              <Skeleton
                className="h-11 w-full shrink-0 rounded-full sm:w-36"
                style={delay(1)}
              />
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    "rounded-xl border border-line bg-surface px-4 py-3.5 sm:px-5",
                    i === 2 && "col-span-2 sm:col-span-1"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Skeleton
                      className="size-3.5 rounded-sm"
                      style={delay(i)}
                    />
                    <Skeleton className="h-2.5 w-16" style={delay(i)} />
                  </div>
                  <Skeleton className="mt-3 h-7 w-12" style={delay(i + 1)} />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* --------------------------- Body --------------------------- */}
        <div className="shell py-9 md:py-12">
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_292px] lg:gap-14">
            {/* ---------- Content column ---------- */}
            <div className="min-w-0">
              {/* Tabs — active tab is drawn with a real underline + count
                  badge, matching the shipped `<TabLink>` footprint. */}
              <div className="flex items-center gap-6 border-b border-line">
                <div className="-mb-px flex items-center gap-2 border-b-2 border-ink py-3">
                  <Skeleton className="h-4 w-16" style={delay(0)} />
                  <Skeleton className="h-4 w-5 rounded-full" style={delay(0)} />
                </div>
                <div className="flex items-center gap-2 py-3">
                  <Skeleton className="h-4 w-12" style={delay(1)} />
                  <Skeleton className="h-4 w-5 rounded-full" style={delay(1)} />
                </div>
              </div>

              <div className="divide-y divide-line">
                {Array.from({ length: ROW_COUNT }).map((_, i) => (
                  <div key={i} className="flex gap-4 py-5">
                    <Skeleton
                      className="hidden h-20 w-28 shrink-0 rounded-md md:block"
                      style={delay(i)}
                    />
                    <div className="min-w-0 flex-1 space-y-2.5">
                      {/* Meta line: category · dot · date */}
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-3 w-16" style={delay(i + 1)} />
                        <Skeleton className="size-1 rounded-full" />
                        <Skeleton className="h-3 w-20" style={delay(i + 1)} />
                      </div>
                      <Skeleton
                        className="h-5 w-[75%] max-w-sm"
                        style={delay(i + 2)}
                      />
                      <Skeleton className="h-3 w-32" style={delay(i + 3)} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ---------- Sidebar ---------- */}
            <aside className="space-y-4">
              <div className="surface-card p-5">
                <Skeleton className="h-3 w-20" style={delay(1)} />
                <div className="mt-4 flex items-center gap-3">
                  <Skeleton
                    className="size-10 shrink-0 rounded-full"
                    style={delay(2)}
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-32" style={delay(2)} />
                    <Skeleton className="h-3 w-40" style={delay(3)} />
                  </div>
                </div>
                <div className="mt-5 space-y-2.5 border-t border-line pt-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-3"
                    >
                      <Skeleton className="h-3 w-24" style={delay(i)} />
                      <Skeleton className="h-3 w-16" style={delay(i + 1)} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-dashed border-line-strong bg-surface/50 p-5">
                <Skeleton className="h-5 w-2/3" style={delay(1)} />
                <div className="mt-2.5 space-y-1.5">
                  <Skeleton className="h-3 w-full" style={delay(2)} />
                  <Skeleton className="h-3 w-4/5" style={delay(2)} />
                </div>
                <Skeleton
                  className="mt-4 h-10 w-full rounded-md"
                  style={delay(3)}
                />
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
