"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  Award,
  CreditCard,
  Crown,
  LayoutList,
  ReceiptText,
  Sprout,
  Table2,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { SPRING_SNAPPY } from "@/shared/constants/motion";
import type { PlanId } from "@/shared/constants/plans";
import { cn } from "@/shared/utils/cn";
import { formatOrderDate } from "@/shared/utils/format";
import { useUserStore } from "@/client/store/user-store";

const PLAN_ICON: Record<PlanId, React.ComponentType<{ className?: string }>> = {
  basic: Sprout,
  intermediate: Zap,
  advance: Award,
  ultra: Crown,
};

type ViewMode = "list" | "table";

export function PurchaseHistoryClient() {
  const { purchases, enrolledPlan, hydrated } = useUserStore();
  const [viewMode, setViewMode] = React.useState<ViewMode>("list");

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-12">
      <div className="flex flex-col gap-4 border-b border-slate-200/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Purchase History
          </h1>
          <p className="text-sm text-slate-600">
            Review every subscription enrollment and billing record on your
            account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Purchase history view format"
            className="relative inline-flex rounded-full border border-slate-200/90 bg-slate-100/90 p-1"
          >
            {(
              [
                { id: "list", label: "List", icon: LayoutList },
                { id: "table", label: "Table", icon: Table2 },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setViewMode(opt.id)}
                  className={cn(
                    "relative z-10 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                    active
                      ? "text-slate-950"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="purchase-view-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 -z-10 rounded-full bg-white shadow-xs ring-1 ring-slate-200/90"
                    />
                  )}
                  <Icon className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <Link href="/subscriptions" prefetch>
            <Button
              variant="outline"
              className="rounded-full px-5 text-xs sm:text-sm"
            >
              {enrolledPlan ? "Change Plan" : "Browse Plans"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {!hydrated ? (
        <div className="space-y-3" aria-label="Loading purchase history">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5"
            >
              <div className="flex items-center gap-4">
                <Skeleton className="h-11 w-11 rounded-xl" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-36 rounded-md" />
                  <Skeleton className="h-3 w-52 rounded-md" />
                </div>
              </div>
              <Skeleton className="h-8 w-24 rounded-full" />
            </div>
          ))}
        </div>
      ) : purchases.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-slate-200/90 bg-white"
        >
          <EmptyState
            icon={ReceiptText}
            title="No data found"
            description="Once you enroll in Basic, Intermediate, Advance, or Ultra, your subscription receipts will appear here."
            action={
              <Link href="/subscriptions" prefetch>
                <Button className="rounded-full px-6 text-xs sm:text-sm">
                  <CreditCard className="h-4 w-4" />
                  Explore Subscriptions
                </Button>
              </Link>
            }
          />
        </motion.div>
      ) : viewMode === "table" ? (
        <motion.div
          key="purchase-table-view"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="surface-card overflow-hidden rounded-2xl"
        >
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-3 py-3">Invoice ID</th>
                  <th className="px-3 py-3">Billing</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Amount</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.map((item) => {
                  const Icon = PLAN_ICON[item.planId] ?? CreditCard;
                  const isActive = item.status === "active";
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="font-semibold text-slate-950">
                            {item.planTitle} Plan
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 font-mono text-[11px] text-slate-600">
                        {item.id}
                      </td>
                      <td className="px-3 py-3.5 capitalize text-slate-600">
                        {item.billing}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-slate-600 tabular-nums">
                        {formatOrderDate(item.purchasedAt)}
                      </td>
                      <td className="px-3 py-3.5 font-mono font-semibold text-slate-950 tabular-nums">
                        ${item.amount.toFixed(2)}
                      </td>
                      <td className="px-3 py-3.5">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            isActive
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                              : "bg-slate-100 text-slate-600"
                          )}
                        >
                          {isActive ? "Active" : "Previous"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link href="/subscriptions" prefetch>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 rounded-full px-3 text-xs"
                          >
                            Manage
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </motion.div>
      ) : (
        <div className="space-y-3">
          {purchases.map((item, idx) => {
            const Icon = PLAN_ICON[item.planId] ?? CreditCard;
            const isActive = item.status === "active";
            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, delay: idx * 0.04 }}
                className={cn(
                  "surface-card flex flex-col justify-between gap-4 rounded-2xl p-5 transition-all hover:border-slate-300 sm:flex-row sm:items-center",
                  isActive
                    ? "border-indigo-200/90 ring-1 ring-indigo-500/15"
                    : "border-slate-200/90"
                )}
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800">
                    <Icon className="h-5 w-5" />
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-950 sm:text-base">
                        {item.planTitle} Plan
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          isActive
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                            : "bg-slate-100 text-slate-600"
                        )}
                      >
                        {isActive ? "Active" : "Previous"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono text-[11px] text-slate-600">
                        {item.id}
                      </span>
                      <span>·</span>
                      <span className="capitalize">{item.billing} billing</span>
                      <span>·</span>
                      <span>{formatOrderDate(item.purchasedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <div className="text-lg font-semibold tracking-tight text-slate-950 tabular-nums">
                      ${item.amount.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {item.billing === "annual"
                        ? "Billed yearly"
                        : "Billed monthly"}
                    </div>
                  </div>

                  <Link href="/subscriptions" prefetch>
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-full px-3.5 text-xs"
                    >
                      Manage
                    </Button>
                  </Link>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
