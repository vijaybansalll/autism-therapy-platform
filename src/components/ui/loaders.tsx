import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/shared/utils/cn";

export function Spinner({
  label,
  className,
  size = "md",
}: {
  label?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const iconSize =
    size === "sm" ? "h-3.5 w-3.5" : size === "lg" ? "h-6 w-6" : "h-4 w-4";

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-2 text-slate-600", className)}
    >
      <Loader2 className={cn("animate-spin text-indigo-600", iconSize)} />
      {label && <span className="text-xs font-medium">{label}</span>}
    </span>
  );
}

export function TableSkeletonRows({
  rows = 4,
  columns = 6,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={`skel-row-${rIdx}`} className="border-b border-slate-100 last:border-b-0">
          {Array.from({ length: columns }).map((__, cIdx) => (
            <td key={`skel-cell-${rIdx}-${cIdx}`} className="px-4 py-3.5">
              {cIdx === 0 ? (
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-14 shrink-0 rounded-lg" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-32 rounded-md" />
                    <Skeleton className="h-2.5 w-20 rounded-md" />
                  </div>
                </div>
              ) : (
                <Skeleton
                  className={cn(
                    "h-4 rounded-md",
                    cIdx === columns - 1 ? "ml-auto w-20" : "w-20"
                  )}
                />
              )}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function SearchResultSkeletons({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-1 p-1.5" aria-label="Loading therapies">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`search-skel-${idx}`}
          className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-3/4 rounded-md" />
            <Skeleton className="h-2.5 w-1/2 rounded-md" />
          </div>
          <Skeleton className="h-5 w-11 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function TherapyCardSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`card-skel-${idx}`}
          className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs"
        >
          <Skeleton className="aspect-video w-full rounded-none" />
          <div className="space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-5 w-14 rounded-full" />
              </div>
              <Skeleton className="h-4 w-12 rounded-md" />
            </div>
            <Skeleton className="h-5 w-3/4 rounded-md" />
            <div className="space-y-1.5">
              <Skeleton className="h-3 w-full rounded-md" />
              <Skeleton className="h-3 w-5/6 rounded-md" />
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <Skeleton className="h-3.5 w-20 rounded-md" />
              <Skeleton className="h-3.5 w-4 rounded-md" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
