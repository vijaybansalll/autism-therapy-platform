import * as React from "react";
import { Inbox } from "lucide-react";
import { cn } from "@/shared/utils/cn";

export interface EmptyStateProps {
  icon?: React.ComponentType<{ className?: string }>;
  title?: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon = Inbox,
  title = "No data found",
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "px-4 py-7" : "px-6 py-12",
        className
      )}
    >
      <div
        className={cn(
          "flex items-center justify-center rounded-2xl border border-slate-200/90 bg-slate-50 text-slate-400 shadow-2xs",
          compact ? "h-10 w-10" : "h-12 w-12"
        )}
      >
        <Icon className={compact ? "h-4 w-4" : "h-5 w-5"} />
      </div>
      <p
        className={cn(
          "font-semibold text-slate-900",
          compact ? "mt-2.5 text-xs" : "mt-3 text-sm"
        )}
      >
        {title}
      </p>
      {description && (
        <p
          className={cn(
            "max-w-sm text-slate-500",
            compact ? "mt-1 text-[11px]" : "mt-1 text-xs leading-relaxed"
          )}
        >
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export interface TableEmptyRowProps extends EmptyStateProps {
  colSpan: number;
}

export function TableEmptyRow({
  colSpan,
  ...emptyStateProps
}: TableEmptyRowProps) {
  return (
    <tr>
      <td colSpan={colSpan} className="p-0">
        <EmptyState {...emptyStateProps} />
      </td>
    </tr>
  );
}
