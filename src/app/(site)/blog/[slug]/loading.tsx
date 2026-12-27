import { Skeleton } from "@/frontend/components/ui/skeleton";

/**
 * Article shell shown instantly on navigation (and prefetched with the
 * route) while the story loads — mirrors the real article layout so the
 * page never jumps when content lands.
 */
export default function BlogLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading story, please wait…</span>

      <div aria-hidden="true">
        <div className="shell pt-7">
          <Skeleton className="h-3.5 w-24" />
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
              <Skeleton className="h-[clamp(2rem,6vw,4.55rem)] w-[70%] max-w-xl" />
            </div>

            <div className="mt-8 flex items-center justify-between gap-4 border-b border-line pb-7">
              <div className="flex items-center gap-3">
                <Skeleton className="size-11 rounded-full" />
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3 w-36" />
                </div>
              </div>
              <Skeleton className="hidden h-3 w-28 sm:block" />
            </div>
          </div>
        </header>

        <div className="shell mt-8 md:mt-10">
          <div className="mx-auto max-w-5xl">
            <Skeleton className="aspect-[16/9] w-full rounded-xl" />
          </div>
        </div>

        <div className="shell mt-10 md:mt-14">
          <div className="mx-auto max-w-[680px] space-y-3.5 pb-16 md:pb-24">
            {Array.from({ length: 9 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
            <Skeleton className="h-4 w-[85%]" />
            <div className="pt-4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-[60%]" />
          </div>
        </div>
      </div>
    </div>
  );
}
