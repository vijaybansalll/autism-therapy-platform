import { Skeleton } from "@/components/ui/skeleton";

export default function SubscriptionsLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-12">
      <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-44 rounded-lg" />
          <Skeleton className="h-4 w-72 max-w-full rounded-md" />
        </div>
        <Skeleton className="h-9 w-48 rounded-full" />
      </div>

      <div className="flex flex-col gap-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white md:flex-row"
          >
            <div className="flex-1 space-y-4 p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <Skeleton className="h-6 w-36 rounded-lg" />
                  <Skeleton className="h-4 w-72 max-w-full rounded-md" />
                </div>
                <Skeleton className="h-8 w-20 rounded-lg" />
              </div>
              <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-2">
                {[1, 2, 3, 4].map((b) => (
                  <Skeleton key={b} className="h-4 w-full rounded-md" />
                ))}
              </div>
              <Skeleton className="h-10 w-40 rounded-full" />
            </div>
            <div className="flex flex-col items-center justify-center gap-3 border-t border-slate-100 bg-slate-50/60 px-8 py-8 md:w-60 md:border-l md:border-t-0">
              <Skeleton className="h-20 w-20 rounded-2xl" />
              <Skeleton className="h-3 w-24 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
