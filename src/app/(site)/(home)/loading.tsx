import { Skeleton } from "@/frontend/components/ui/skeleton";

export default function SiteLoading() {
  return (
    <>
      <section className="border-b border-line">
        <div className="shell grid gap-12 py-14 md:py-18 lg:grid-cols-[0.88fr_1.12fr] lg:gap-16 lg:py-24">
          <div className="flex flex-col justify-center">
            <Skeleton className="h-3 w-44" />
            <div className="mt-7 space-y-4">
              <Skeleton className="h-14 w-full max-w-lg" />
              <Skeleton className="h-14 w-[85%] max-w-md" />
              <Skeleton className="h-14 w-[55%] max-w-xs" />
            </div>
            <Skeleton className="mt-8 h-4 w-full max-w-md" />
            <Skeleton className="mt-2.5 h-4 w-[80%] max-w-sm" />
            <div className="mt-9 flex gap-3">
              <Skeleton className="h-12 w-38 rounded-full" />
              <Skeleton className="h-12 w-36 rounded-full" />
            </div>
          </div>
          <div>
            <Skeleton className="h-3 w-32" />
            <Skeleton className="mt-5 aspect-[16/10] w-full rounded-xl" />
            <Skeleton className="mt-6 h-9 w-[80%]" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-[70%]" />
          </div>
        </div>
      </section>
      <section className="shell py-14 md:py-20">
        <div className="flex flex-col gap-6 border-b border-line pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-10 w-56" />
          </div>
          <Skeleton className="h-12 w-full rounded-full sm:w-80" />
        </div>
        <div className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index}>
              <Skeleton className="aspect-[4/3] w-full rounded-lg" />
              <Skeleton className="mt-5 h-3 w-28" />
              <Skeleton className="mt-3 h-7 w-[90%]" />
              <Skeleton className="mt-2 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-2/3" />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
