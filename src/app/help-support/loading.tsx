import { Skeleton } from "@/components/ui/skeleton";

export default function HelpSupportLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-12">
      <div className="space-y-2 border-b border-slate-200/80 pb-6">
        <Skeleton className="h-8 w-44 rounded-lg" />
        <Skeleton className="h-4 w-80 max-w-full rounded-md" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 lg:col-span-7">
          <Skeleton className="h-5 w-36 rounded-md" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
        <div className="space-y-4 lg:col-span-5">
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
