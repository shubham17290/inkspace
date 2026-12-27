import { Skeleton } from "@/frontend/components/ui/skeleton";

export default function MediaLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading your media library…</span>

      <div aria-hidden="true" className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 md:px-6 md:pt-10">
        <Skeleton className="h-3.5 w-28" />
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-2 h-10 w-64 max-w-[70vw]" />
            <Skeleton className="mt-3 h-4 w-full max-w-xl" />
          </div>
          <Skeleton className="h-10 w-44" />
        </div>

        <Skeleton className="mt-8 h-10 w-full max-w-md rounded-md" />

        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <li key={i} className="overflow-hidden rounded-xl border border-line">
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-2.5 p-4">
                <Skeleton className="h-4 w-[70%]" />
                <Skeleton className="h-3 w-[55%]" />
                <Skeleton className="h-8 w-32" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
