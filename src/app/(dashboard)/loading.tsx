import { Skeleton } from "@/frontend/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <>
      <section className="border-b border-line">
        <div className="shell py-10 md:py-14">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="mt-5 h-12 w-full max-w-md" />
          <Skeleton className="mt-4 h-4 w-full max-w-lg" />
          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton
                key={index}
                className="h-24 rounded-xl last:col-span-2 sm:last:col-span-1"
              />
            ))}
          </div>
        </div>
      </section>
      <div className="shell py-9 md:py-12">
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_292px] lg:gap-14">
          <div>
            <div className="flex gap-6 border-b border-line pb-3">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-16" />
            </div>
            <div className="divide-y divide-line">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="flex gap-4 py-5">
                  <Skeleton className="hidden h-20 w-28 rounded-md md:block" />
                  <div className="flex-1 space-y-2.5">
                    <Skeleton className="h-3 w-36" />
                    <Skeleton className="h-6 w-[75%]" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="h-44 rounded-xl" />
          </div>
        </div>
      </div>
    </>
  );
}
