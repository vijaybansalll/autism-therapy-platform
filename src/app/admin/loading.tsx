import { TableSkeletonRows } from "@/components/ui/loaders";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminLoading() {
  return (
    <div className="pb-10">
      <div className="hidden lg:fixed lg:bottom-0 lg:left-0 lg:top-14 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:justify-between lg:border-r lg:border-slate-200 lg:bg-white lg:p-4">
        <div className="space-y-6">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-20 rounded-md" />
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-20 rounded-md" />
            <Skeleton className="h-9 w-full rounded-xl" />
            <Skeleton className="h-9 w-full rounded-xl" />
          </div>
        </div>
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>

      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-2">
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-32 rounded-lg" />
            <Skeleton className="h-8 w-28 rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-4 w-36" />
            </div>
          ))}
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-8 w-48 rounded-lg" />
          </div>
          <table className="w-full border-collapse">
            <tbody>
              <TableSkeletonRows rows={4} columns={5} />
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
