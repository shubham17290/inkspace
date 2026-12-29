import { Skeleton } from "@/frontend/components/ui/skeleton";

/** Form shell for auth pages while the session check + page resolve. */
export default function AuthLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading, please wait…</span>
      <div aria-hidden="true">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-3 h-10 w-[85%]" />
        <Skeleton className="mt-3 h-10 w-[60%]" />
        <Skeleton className="mt-3 h-4 w-[80%]" />

        <div className="mt-8 space-y-5">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
          <Skeleton className="h-11 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}
