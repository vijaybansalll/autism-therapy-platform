import { TherapyCardSkeletonGrid } from "@/components/ui/loaders";
import { Skeleton } from "@/components/ui/skeleton";

export default function UserLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200/80 pb-5">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-8 w-36 rounded-lg" />
            <Skeleton className="h-6 w-10 rounded-full" />
          </div>
          <Skeleton className="h-4 w-80 max-w-full rounded-md" />
        </div>
      </div>

      <TherapyCardSkeletonGrid count={6} />
    </div>
  );
}
