import { Skeleton } from "@/frontend/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading your profile settings…</span>

      <div aria-hidden="true" className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 md:px-6 md:pt-10">
        <Skeleton className="h-3.5 w-28" />
        <div className="mt-6">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="mt-2 h-10 w-72 max-w-[70vw]" />
          <Skeleton className="mt-3 h-4 w-full max-w-xl" />
          <Skeleton className="mt-2 h-4 w-[70%] max-w-lg" />
        </div>

        <div className="mt-10 space-y-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-11 w-full rounded-lg" />
              <Skeleton className="h-3 w-56 max-w-[70%]" />
            </div>
          ))}
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-11 w-40 rounded-full" />
        </div>
      </div>
    </div>
  );
}
