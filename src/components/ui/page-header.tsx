import * as React from "react";
import { cn } from "@/shared/utils/cn";

export interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  centered?: boolean;
  className?: string;
}

export function PageHeader({
  title,
  description,
  badge,
  actions,
  centered = false,
  className,
}: PageHeaderProps) {
  if (centered) {
    return (
      <header
        className={cn(
          "space-y-1.5 border-b border-slate-200/80 pb-6 text-center",
          className
        )}
      >
        <div className="flex items-center justify-center gap-2.5">
          <h1 className="font-display text-balance text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-slate-600">
            {description}
          </p>
        )}
        {actions && <div className="pt-3">{actions}</div>}
      </header>
    );
  }

  return (
    <header
      className={cn(
        "flex flex-col gap-4 border-b border-slate-200/80 pb-5 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-balance text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="text-sm leading-relaxed text-slate-600">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
      )}
    </header>
  );
}
