"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Award,
  Check,
  CircleCheck,
  Crown,
  Gem,
  Sprout,
  type LucideIcon,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { BorderBeam } from "@/components/ui/border-beam";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FADE_UP_VARIANTS, SPRING_SNAPPY, TRANSITION_FAST } from "@/shared/constants/motion";
import {
  SUBSCRIPTION_PLANS,
  type BillingCycle,
  type PlanId,
  type SubscriptionPlanMeta,
} from "@/shared/constants/plans";
import { cn } from "@/shared/utils/cn";
import { enrollInSubscription, useUserStore } from "@/client/store/user-store";

const PLAN_ICONS: Record<PlanId, LucideIcon> = {
  basic: Sprout,
  intermediate: Gem,
  advance: Award,
  ultra: Crown,
};

const CIRCUIT_BOARD_STYLE: React.CSSProperties = {
  backgroundImage: `
    repeating-linear-gradient(0deg, transparent, transparent 19px, rgba(75, 85, 99, 0.08) 19px, rgba(75, 85, 99, 0.08) 20px, transparent 20px, transparent 39px, rgba(75, 85, 99, 0.08) 39px, rgba(75, 85, 99, 0.08) 40px),
    repeating-linear-gradient(90deg, transparent, transparent 19px, rgba(75, 85, 99, 0.08) 19px, rgba(75, 85, 99, 0.08) 20px, transparent 20px, transparent 39px, rgba(75, 85, 99, 0.08) 39px, rgba(75, 85, 99, 0.08) 40px),
    radial-gradient(circle at 20px 20px, rgba(55, 65, 81, 0.12) 2px, transparent 2px),
    radial-gradient(circle at 40px 40px, rgba(55, 65, 81, 0.12) 2px, transparent 2px)
  `,
  backgroundSize: "40px 40px, 40px 40px, 40px 40px, 40px 40px",
};

export function SubscriptionsClient({
  initialPlans = SUBSCRIPTION_PLANS,
}: {
  initialPlans?: SubscriptionPlanMeta[];
}) {
  const [billing, setBilling] = React.useState<BillingCycle>("monthly");
  const { enrolledPlan, hydrated } = useUserStore();
  const [justEnrolledId, setJustEnrolledId] = React.useState<string | null>(
    null,
  );

  const handleEnroll = (planId: PlanId) => {
    const order = enrollInSubscription(planId, billing);
    setJustEnrolledId(order.id);
  };

  return (
    <section className="mx-auto max-w-7xl px-2 py-8 sm:px-4 sm:py-12">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-balance text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          Pick your plan
        </h1>
        <p className="mt-2 text-balance text-base tracking-[-0.01em] text-slate-600 sm:mt-3 sm:text-lg">
          Structured autism therapy and AI support built for your family&apos;s
          pace
        </p>

        <div className="mt-6 flex justify-center">
          <div
            role="group"
            aria-label="Billing cycle"
            className="relative inline-flex rounded-full border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs">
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
                    "relative z-10 cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                    active
                      ? "text-slate-950"
                      : "text-slate-600 hover:text-slate-900",
                  )}>
                  {active && (
                    <motion.span
                      layoutId="subscription-billing-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 -z-10 rounded-full bg-white shadow-xs ring-1 ring-slate-200/90"
                    />
                  )}
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <AlertBanner
        variant="success"
        className="mx-auto mt-8 max-w-3xl"
        message={
          justEnrolledId ? (
            <span className="font-medium">
              Enrollment confirmed (
              <span className="font-mono font-semibold">{justEnrolledId}</span>
              ). Your subscription is now active.
            </span>
          ) : null
        }
        action={
          justEnrolledId ? (
            <Link
              href="/purchase-history"
              className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline underline-offset-4 hover:text-emerald-950"
            >
              View Purchase History
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : undefined
        }
      />

      <div className="mt-10 grid grid-cols-1 gap-x-5 gap-y-7 overflow-clip sm:mt-12 sm:grid-cols-2 xl:grid-cols-4">
        {initialPlans.map((plan, idx) => {
          const Icon = PLAN_ICONS[plan.id] ?? Gem;
          const price =
            billing === "monthly" ? plan.monthlyPrice : plan.annualPrice;
          const isRecommended = Boolean(plan.popular);
          const isEnrolled = hydrated && enrolledPlan === plan.id;

          return (
            <motion.article
              key={plan.id}
              custom={idx}
              variants={FADE_UP_VARIANTS}
              initial="hidden"
              animate="visible"
              className={cn(
                "relative flex flex-col rounded-2xl border border-slate-200/90 bg-slate-100/80 p-1.5 shadow-[var(--shadow-card)] transition-shadow duration-200 hover:shadow-[var(--shadow-card-hover)]",
                isEnrolled && "ring-2 ring-indigo-500/35",
              )}>
              {isRecommended && (
                <BorderBeam
                  duration={8}
                  size={150}
                  colorFrom="#4f46e5"
                  colorTo="#9c40ff"
                />
              )}

              {/* Top Header Inner Card */}
              <div className="relative overflow-hidden rounded-lg border border-slate-200/80 bg-white px-6 pb-4 pt-5">
                {isRecommended && (
                  <div
                    className="pointer-events-none absolute -left-2 -top-px inset-0 z-0 opacity-60"
                    style={CIRCUIT_BOARD_STYLE}
                  />
                )}

                <div className="relative z-10">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                    <Icon className="h-6 w-6 shrink-0 text-indigo-600" />
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {isEnrolled && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Active Plan
                        </span>
                      )}
                      {isRecommended && (
                        <Badge className="border-0 bg-indigo-600/15 text-[10px] text-indigo-700">
                          Most Popular
                        </Badge>
                      )}
                    </div>
                  </div>

                  <h2 className="text-2xl font-medium tracking-tight text-slate-950">
                    {plan.title}
                  </h2>
                  <p className="mt-1 mb-2 min-h-[40px] text-xs leading-snug text-slate-500">
                    {plan.description}
                  </p>
                </div>
              </div>

              {/* Bottom Pricing & Features Inner Card */}
              <div className="mt-1 flex grow flex-col rounded-lg border border-slate-200/80 bg-white px-6 pb-8 pt-5">
                <div>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.p
                      key={`${plan.id}-${billing}-${price}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={TRANSITION_FAST}
                      className="mt-2 text-4xl font-semibold tracking-tight text-slate-950 tabular-nums"
                    >
                      ${price}
                    </motion.p>
                  </AnimatePresence>
                  <p className="mt-1 text-sm tracking-normal text-slate-500 tabular-nums">
                    {billing === "annual"
                      ? `per month · $${price * 12} billed yearly`
                      : "per month · billed monthly"}
                  </p>

                  {!hydrated ? (
                    <Skeleton className="my-6 h-11 w-full rounded-xl" />
                  ) : (
                    <Button
                      type="button"
                      size="lg"
                      variant={
                        isEnrolled
                          ? "secondary"
                          : isRecommended
                            ? "default"
                            : "outline"
                      }
                      onClick={() => handleEnroll(plan.id)}
                      className={cn(
                        "my-6 w-full",
                        isRecommended &&
                          !isEnrolled &&
                          "bg-indigo-600 text-white hover:bg-indigo-700",
                      )}>
                      {isEnrolled ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          Enrolled
                        </>
                      ) : (
                        plan.ctaLabel
                      )}
                    </Button>
                  )}
                </div>

                <ul className="mt-2 space-y-2.5 text-xs text-slate-700">
                  {plan.benefits.map((feature) => (
                    <li className="flex items-start gap-2.5" key={feature}>
                      <CircleCheck className="mt-0.5 size-4 shrink-0 text-slate-400" />
                      <span className="leading-snug">{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
