"use client";

import Link from "next/link";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { cn } from "@/shared/utils/cn";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function AdminBreadcrumbs({
  items,
  className,
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  return (
    <nav
      aria-label="Breadcrumb"
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500",
        className
      )}
    >
      <Link
        href="/admin"
        prefetch
        className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
      >
        <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
        <span>Admin</span>
      </Link>

      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden />
            {item.href && !isLast ? (
              <Link
                href={item.href}
                prefetch
                className="max-w-[180px] truncate rounded-md px-1.5 py-0.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              >
                {item.label}
              </Link>
            ) : (
              <span
                aria-current={isLast ? "page" : undefined}
                className="max-w-[240px] truncate rounded-md px-1.5 py-0.5 font-semibold text-slate-950"
              >
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
