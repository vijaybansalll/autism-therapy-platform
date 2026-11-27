"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  Award,
  Check,
  Crown,
  Sprout,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SUBSCRIPTION_PLANS,
  type BillingCycle,
  type PlanId,
  type SubscriptionPlanMeta,
} from "@/lib/subscriptions-data";
import {
  enrollInSubscription,
  useUserStore,
} from "@/lib/user-client-store";
import { cn } from "@/lib/utils";

const PLAN_VISUALS: Record<
  PlanId,
  {
    icon: React.ComponentType<{ className?: string }>;
    iconSurfaceClass: string;
    iconColorClass: string;
    rightBgClass: string;
  }
> = {
  basic: {
    icon: Sprout,
    iconSurfaceClass: "border-slate-200 bg-white shadow-xs",
    iconColorClass: "text-emerald-600",
    rightBgClass: "bg-slate-50/70",
  },
  intermediate: {
    icon: Zap,
    iconSurfaceClass: "border-indigo-200/80 bg-white shadow-xs",
    iconColorClass: "text-indigo-600",
    rightBgClass: "bg-indigo-50/35",
  },
  advance: {
    icon: Award,
    iconSurfaceClass: "border-violet-200/80 bg-white shadow-xs",
    iconColorClass: "text-violet-600",
    rightBgClass: "bg-violet-50/30",
  },
  ultra: {
    icon: Crown,
    iconSurfaceClass: "border-slate-800 bg-slate-950 shadow-sm",
    iconColorClass: "text-amber-300",
    rightBgClass: "bg-slate-100/70",
  },
};

export function SubscriptionsClient({
  initialPlans = SUBSCRIPTION_PLANS,
}: {
  initialPlans?: SubscriptionPlanMeta[];
}) {
  const [billing, setBilling] = React.useState<BillingCycle>("monthly");
  const { enrolledPlan } = useUserStore();
  const [justEnrolledId, setJustEnrolledId] = React.useState<string | null>(
    null
  );

  const handleEnroll = (planId: PlanId) => {
    const order = enrollInSubscription(planId, billing);
    setJustEnrolledId(order.id);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-12">
      {/* Minimal Header & Billing Toggle */}
      <div className="flex flex-col gap-4 border-b border-slate-200/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Subscriptions
          </h1>
          <p className="text-sm text-slate-500">
            Select a structured therapy and AI support plan built for your
            family&apos;s pace.
          </p>
        </div>

        <div
          role="group"
          aria-label="Billing cycle"
          className="relative inline-flex self-start rounded-full border border-slate-200 bg-slate-100 p-1 sm:self-auto"
        >
          {(
            [
              { id: "monthly", label: "Monthly" },
              { id: "annual", label: "Annual · Save 20%" },
            ] as const
          ).map((option) => {
            const active = billing === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setBilling(option.id)}
                className={cn(
                  "relative z-10 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  active
                    ? "text-slate-950"
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="subscription-billing-pill"
                    transition={{ type: "spring", stiffness: 480, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-full bg-white shadow-xs ring-1 ring-slate-200/80"
                  />
                )}
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {justEnrolledId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-900 sm:text-sm">
          <span>
            Enrollment confirmed ({justEnrolledId}). Your subscription is now
            active.
          </span>
          <Link
            href="/purchase-history"
            className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline underline-offset-4 hover:text-emerald-950"
          >
            View Purchase History
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* 4 Subscription Row Cards */}
      <div className="flex flex-col gap-5">
        {initialPlans.map((plan, idx) => {
          const visual = PLAN_VISUALS[plan.id];
          const Icon = visual.icon;
          const price =
            billing === "monthly" ? plan.monthlyPrice : plan.annualPrice;
          const isEnrolled = enrolledPlan === plan.id;

          return (
            <motion.article
              key={plan.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.05 }}
              className={cn(
                "group overflow-hidden rounded-2xl border bg-white transition-all",
                isEnrolled
                  ? "border-slate-950 ring-1 ring-slate-950/10 shadow-sm"
                  : plan.popular
                    ? "border-indigo-200 shadow-sm hover:border-indigo-300"
                    : "border-slate-200/90 shadow-xs hover:border-slate-300"
              )}
            >
              <div className="flex flex-col md:flex-row md:items-stretch">
                {/* Left Side: Title, Description, Price, 4-5 Benefits, Enroll Button */}
                <div className="flex flex-1 flex-col justify-between gap-6 p-6 sm:p-7">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <h2 className="text-xl font-semibold tracking-tight text-slate-950">
                            {plan.title}
                          </h2>
                          {plan.popular && !isEnrolled && (
                            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                              Recommended
                            </span>
                          )}
                          {isEnrolled && (
                            <span className="rounded-full bg-slate-950 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                              Active Plan
                            </span>
                          )}
                        </div>
                        <p className="max-w-xl text-sm leading-relaxed text-slate-500">
                          {plan.description}
                        </p>
                      </div>

                      <div className="flex items-baseline gap-1 text-left md:text-right">
                        <span className="text-3xl font-semibold tracking-tight text-slate-950 tabular-nums">
                          ${price}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          / month
                        </span>
                      </div>
                    </div>

                    <ul className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-2">
                      {plan.benefits.map((benefit) => (
                        <li
                          key={benefit}
                          className="flex items-start gap-2 text-[13px] leading-snug text-slate-700"
                        >
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                            <Check className="h-2.5 w-2.5 stroke-[2.5]" />
                          </span>
                          <span>{benefit}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button
                      type="button"
                      size="lg"
                      variant={isEnrolled ? "outline" : "default"}
                      onClick={() => handleEnroll(plan.id)}
                      className={cn(
                        "rounded-full px-6 text-xs font-semibold sm:text-sm",
                        isEnrolled &&
                          "border-slate-300 bg-slate-50 text-slate-950"
                      )}
                    >
                      {isEnrolled ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          Enrolled
                        </>
                      ) : (
                        <>
                          {plan.ctaLabel}
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </Button>

                    {billing === "annual" && (
                      <span className="text-xs font-medium text-slate-400 tabular-nums">
                        Billed ${price * 12} yearly
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Side: Subscription Icon Matched to Plan Type */}
                <div
                  className={cn(
                    "relative flex shrink-0 flex-col items-center justify-center gap-3 border-t border-slate-100 px-8 py-8 md:w-60 md:border-l md:border-t-0 lg:w-68",
                    visual.rightBgClass
                  )}
                >
                  <div
                    className={cn(
                      "flex h-20 w-20 items-center justify-center rounded-2xl border transition-transform duration-300 group-hover:scale-105",
                      visual.iconSurfaceClass
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-9 w-9 stroke-[1.75]",
                        visual.iconColorClass
                      )}
                    />
                  </div>
                  <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    {plan.tierLabel}
                  </span>
                </div>
              </div>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
}
