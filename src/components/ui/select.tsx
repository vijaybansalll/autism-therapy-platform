import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/shared/utils/cn";

export interface SelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  uiSize?: "sm" | "default";
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, uiSize = "default", children, ...props }, ref) => {
    return (
      <div className="relative flex items-center">
        <select
          ref={ref}
          className={cn(
            "w-full appearance-none rounded-xl border border-slate-200/95 bg-white pr-8 font-medium text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.02)] transition-colors hover:border-slate-300 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-50",
            uiSize === "sm"
              ? "h-9 px-3 text-xs font-semibold"
              : "h-10 px-3.5 text-sm",
            className
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400"
        />
      </div>
    );
  }
);
Select.displayName = "Select";

export { Select };
