import { Skeleton } from "@/components/ui/skeleton";

export default function SubscriptionsLoading() {
  return (
    <section className="mx-auto max-w-7xl px-2 py-8 sm:px-4 sm:py-12">
      <div className="mx-auto flex max-w-2xl flex-col items-center space-y-3 text-center">
        <Skeleton className="h-10 w-52 rounded-lg" />
        <Skeleton className="h-6 w-96 max-w-full rounded-md" />
        <Skeleton className="mt-3 h-9 w-56 rounded-full" />
      </div>

      <div className="mt-10 grid grid-cols-1 gap-x-5 gap-y-7 sm:mt-12 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="flex flex-col rounded-xl border border-slate-200/90 bg-slate-100/70 p-1"
          >
            <div className="space-y-4 rounded-lg border border-slate-200/80 bg-white px-6 pb-5 pt-5">
              <Skeleton className="h-6 w-6 rounded-md" />
              <Skeleton className="h-7 w-32 rounded-md" />
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-full rounded-md" />
                <Skeleton className="h-3.5 w-4/5 rounded-md" />
              </div>
            </div>
            <div className="mt-1 space-y-5 rounded-lg border border-slate-200/80 bg-white px-6 pb-8 pt-6">
              <div className="space-y-2">
                <Skeleton className="h-10 w-24 rounded-md" />
                <Skeleton className="h-4 w-40 rounded-md" />
              </div>
              <Skeleton className="h-11 w-full rounded-xl" />
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((f) => (
                  <Skeleton key={f} className="h-4 w-full rounded-md" />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
