import { Skeleton } from "@/frontend/components/ui/skeleton";

export default function AuthorLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading author profile, please wait…</span>

      <div aria-hidden="true" className="pb-16 md:pb-24">
        <div className="shell pt-7">
          <Skeleton className="h-3.5 w-24" />
        </div>

        <header className="shell">
          <div className="mx-auto max-w-4xl pt-9 md:pt-12">
            <div className="flex flex-wrap items-center gap-4">
              <Skeleton className="size-20 rounded-full" />
              <div className="space-y-2.5">
                <Skeleton className="h-10 w-56 max-w-[60vw]" />
                <Skeleton className="h-3.5 w-28" />
              </div>
            </div>
            <div className="mt-6 space-y-2.5">
              <Skeleton className="h-4 w-full max-w-2xl" />
              <Skeleton className="h-4 w-[75%] max-w-xl" />
            </div>
            <div className="mt-6 flex gap-5">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          </div>
        </header>

        <section className="shell mt-12 md:mt-16" aria-label="Published stories">
          <div className="mx-auto max-w-5xl">
            <Skeleton className="h-7 w-44 border-b border-line pb-4" />
            <ul className="mt-8 grid gap-8 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="space-y-3">
                  <Skeleton className="aspect-[16/9] w-full rounded-xl" />
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-5 w-[80%]" />
                  <Skeleton className="h-3.5 w-40" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
