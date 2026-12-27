import { Skeleton } from "@/frontend/components/ui/skeleton";

export default function PreviewLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading draft preview…</span>

      <div aria-hidden="true">
        <div className="shell pt-7">
          <Skeleton className="h-14 w-full rounded-lg" />
        </div>

        <header className="shell">
          <div className="mx-auto max-w-4xl pt-9 md:pt-14">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="size-[3px] rounded-full" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="mt-5 space-y-3">
              <Skeleton className="h-[clamp(2rem,6vw,4.55rem)] w-full max-w-3xl" />
              <Skeleton className="h-[clamp(2rem,6vw,4.55rem)] w-[65%] max-w-xl" />
            </div>
            <div className="mt-8 flex items-center gap-3 border-b border-line pb-7">
              <Skeleton className="size-11 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3 w-36" />
              </div>
            </div>
          </div>
        </header>

        <div className="shell mt-10 md:mt-14">
          <div className="mx-auto max-w-[680px] space-y-3.5 pb-16 md:pb-24">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
            <Skeleton className="h-4 w-[70%]" />
          </div>
        </div>
      </div>
    </div>
  );
}
