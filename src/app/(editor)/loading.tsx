import { Skeleton } from "@/frontend/components/ui/skeleton";

/**
 * Editor shell shown instantly when navigating to /dashboard/new or an
 * edit page — the rich-text bundle is heavy, so an immediate skeleton
 * (also prefetched with the route) keeps the transition feeling instant.
 */
export default function EditorLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading the editor, please wait…</span>

      <div aria-hidden="true" className="min-h-screen bg-paper pb-24 md:pb-0">
        <div className="sticky top-0 z-40 border-b border-line bg-paper/95">
          <div className="mx-auto flex h-[66px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="hidden h-5 w-28 sm:block" />
            </div>
            <div className="hidden items-center gap-2 md:flex">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-8 w-28 rounded-full" />
              <Skeleton className="h-8 w-32 rounded-full" />
            </div>
          </div>
        </div>

        <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_320px] xl:gap-14">
            <div className="mx-auto w-full max-w-[760px]">
              <Skeleton className="h-[3.15rem] w-[85%]" />
              <Skeleton className="mt-3 h-[3.15rem] w-[55%]" />
              <Skeleton className="mt-5 h-3 w-64" />
              <div className="my-8 h-px bg-line" />
              <div className="overflow-hidden rounded-xl border border-line bg-surface">
                <div className="flex gap-1 border-b border-line px-2 py-1.5">
                  {Array.from({ length: 10 }).map((_, i) => (
                    <Skeleton key={i} className="size-8 shrink-0" />
                  ))}
                </div>
                <div className="space-y-3.5 px-4 py-5 sm:px-7 sm:py-8">
                  {Array.from({ length: 7 }).map((_, i) => (
                    <Skeleton key={i} className="h-4 w-full" />
                  ))}
                  <Skeleton className="h-4 w-[65%]" />
                </div>
              </div>
            </div>

            <aside className="hidden space-y-4 lg:block">
              <Skeleton className="h-56 w-full rounded-xl" />
              <Skeleton className="h-40 w-full rounded-xl" />
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}
