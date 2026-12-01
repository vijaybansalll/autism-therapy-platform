"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { TRANSITION_FAST } from "@/shared/constants/motion";
import { cn } from "@/shared/utils/cn";

export type AlertBannerVariant = "error" | "success" | "info" | "warning";

export interface AlertBannerProps {
  variant?: AlertBannerVariant;
  message: React.ReactNode | null | undefined;
  onDismiss?: () => void;
  action?: React.ReactNode;
  className?: string;
}

const VARIANT_STYLES: Record<
  AlertBannerVariant,
  {
    container: string;
    icon: React.ComponentType<{ className?: string }>;
    iconClass: string;
    dismissClass: string;
    role: "alert" | "status";
  }
> = {
  error: {
    container: "border-rose-200/90 bg-rose-50/90 text-rose-900",
    icon: AlertCircle,
    iconClass: "text-rose-600",
    dismissClass: "text-rose-500 hover:bg-rose-100 hover:text-rose-800",
    role: "alert",
  },
  success: {
    container: "border-emerald-200/90 bg-emerald-50/90 text-emerald-950",
    icon: CheckCircle2,
    iconClass: "text-emerald-600",
    dismissClass: "text-emerald-600 hover:bg-emerald-100 hover:text-emerald-900",
    role: "status",
  },
  warning: {
    container: "border-amber-200/90 bg-amber-50/90 text-amber-950",
    icon: AlertCircle,
    iconClass: "text-amber-600",
    dismissClass: "text-amber-600 hover:bg-amber-100 hover:text-amber-900",
    role: "status",
  },
  info: {
    container: "border-indigo-200/90 bg-indigo-50/90 text-indigo-950",
    icon: Info,
    iconClass: "text-indigo-600",
    dismissClass: "text-indigo-600 hover:bg-indigo-100 hover:text-indigo-900",
    role: "status",
  },
};

export function AlertBanner({
  variant = "info",
  message,
  onDismiss,
  action,
  className,
}: AlertBannerProps) {
  const style = VARIANT_STYLES[variant];
  const Icon = style.icon;

  return (
    <AnimatePresence initial={false}>
      {message ? (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={TRANSITION_FAST}
          role={style.role}
          aria-live={style.role === "alert" ? "assertive" : "polite"}
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xs",
            style.container,
            className
          )}
        >
          <span className="flex min-w-0 items-center gap-2 font-semibold">
            <Icon className={cn("h-4 w-4 shrink-0", style.iconClass)} />
            <span className="min-w-0">{message}</span>
          </span>

          <div className="flex shrink-0 items-center gap-2">
            {action}
            {onDismiss && (
              <button
                type="button"
                aria-label={`Dismiss ${variant} notice`}
                onClick={onDismiss}
                className={cn(
                  "cursor-pointer rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                  style.dismissClass
                )}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
