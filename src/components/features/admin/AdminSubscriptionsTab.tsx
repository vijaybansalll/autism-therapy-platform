"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CircleCheck,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AdminBreadcrumbs } from "@/components/features/admin/AdminBreadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  SUBSCRIPTION_PLANS,
  type PlanId,
  type SubscriptionPlanMeta,
} from "@/shared/constants/plans";
import type { PlatformUser } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";

interface AdminSubscriptionsTabProps {
  initialPlans?: SubscriptionPlanMeta[];
  initialUsers: PlatformUser[];
}

interface PlanDraft {
  tierLabel: string;
  title: string;
  description: string;
  monthlyPrice: string;
  annualPrice: string;
  ctaLabel: string;
  popular: boolean;
  unlimitedTherapies: boolean;
  maxTherapies: string;
  benefits: string[];
}

function planToDraft(plan: SubscriptionPlanMeta): PlanDraft {
  return {
    tierLabel: plan.tierLabel,
    title: plan.title,
    description: plan.description,
    monthlyPrice: String(plan.monthlyPrice),
    annualPrice: String(plan.annualPrice),
    ctaLabel: plan.ctaLabel,
    popular: Boolean(plan.popular),
    unlimitedTherapies: plan.maxTherapies === null,
    maxTherapies: String(plan.maxTherapies ?? 4),
    benefits: [...plan.benefits],
  };
}

export function AdminSubscriptionsTab({
  initialPlans = SUBSCRIPTION_PLANS,
  initialUsers,
}: AdminSubscriptionsTabProps) {
  const [plans, setPlans] = React.useState<SubscriptionPlanMeta[]>(initialPlans);
  const [selectedPlanFilter, setSelectedPlanFilter] = React.useState<
    "all" | PlanId
  >("all");

  const [editingPlanId, setEditingPlanId] = React.useState<PlanId | null>(null);
  const [draft, setDraft] = React.useState<PlanDraft | null>(null);
  const [savingPlanId, setSavingPlanId] = React.useState<PlanId | null>(null);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);
  const [errorNotice, setErrorNotice] = React.useState<string | null>(null);

  const packageGroups = React.useMemo(() => {
    return plans.map((plan) => {
      const activeSubscribersCount = initialUsers.filter(
        (u) => u.subscriptionPlan === plan.id && u.status === "active"
      ).length;

      return {
        plan,
        activeSubscribersCount,
      };
    });
  }, [plans, initialUsers]);

  const visibleGroups =
    selectedPlanFilter === "all"
      ? packageGroups
      : packageGroups.filter((g) => g.plan.id === selectedPlanFilter);

  const startEditingPlan = (plan: SubscriptionPlanMeta) => {
    setEditingPlanId(plan.id);
    setDraft(planToDraft(plan));
    setErrorNotice(null);
  };

  const cancelEditingPlan = () => {
    setEditingPlanId(null);
    setDraft(null);
  };

  const handleSavePlan = async (planId: PlanId) => {
    if (!draft) return;
    const monthlyPrice = Number(draft.monthlyPrice);
    const annualPrice = Number(draft.annualPrice);
    const maxTherapies = draft.unlimitedTherapies
      ? null
      : Math.max(1, Math.round(Number(draft.maxTherapies) || 1));
    const benefits = draft.benefits.map((b) => b.trim()).filter(Boolean);

    if (
      !draft.title.trim() ||
      !draft.tierLabel.trim() ||
      !draft.description.trim() ||
      !draft.ctaLabel.trim() ||
      !Number.isFinite(monthlyPrice) ||
      !Number.isFinite(annualPrice) ||
      monthlyPrice < 0 ||
      annualPrice < 0 ||
      benefits.length === 0
    ) {
      setErrorNotice(
        "Please fill in all card fields, non-negative prices, and at least one benefit."
      );
      return;
    }

    setSavingPlanId(planId);
    setErrorNotice(null);
    setSavedNotice(null);
    try {
      const res = await fetch("/api/admin/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: planId,
          tierLabel: draft.tierLabel.trim(),
          title: draft.title.trim(),
          description: draft.description.trim(),
          monthlyPrice,
          annualPrice,
          popular: draft.popular,
          ctaLabel: draft.ctaLabel.trim(),
          benefits,
          maxTherapies,
        }),
      });
      const data = (await res.json()) as {
        plan?: SubscriptionPlanMeta;
        plans?: SubscriptionPlanMeta[];
        error?: string;
      };
      if (res.ok && data.plans) {
        setPlans(data.plans);
        setEditingPlanId(null);
        setDraft(null);
        setSavedNotice(
          `Saved all client card details for ${data.plan?.title ?? planId}`
        );
      } else {
        setErrorNotice(data.error || "Failed to save subscription card.");
      }
    } catch {
      setErrorNotice("Network error while saving subscription card.");
    } finally {
      setSavingPlanId(null);
    }
  };

  const updateBenefit = (index: number, value: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = [...prev.benefits];
      next[index] = value;
      return { ...prev, benefits: next };
    });
  };

  const addBenefit = () => {
    setDraft((prev) =>
      prev
        ? { ...prev, benefits: [...prev.benefits, "New included benefit"] }
        : prev
    );
  };

  const removeBenefit = (index: number) => {
    setDraft((prev) => {
      if (!prev || prev.benefits.length <= 1) return prev;
      return {
        ...prev,
        benefits: prev.benefits.filter((_, i) => i !== index),
      };
    });
  };

  const moveBenefit = (index: number, delta: -1 | 1) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const target = index + delta;
      if (target < 0 || target >= prev.benefits.length) return prev;
      const next = [...prev.benefits];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, benefits: next };
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <AdminBreadcrumbs items={[{ label: "Subscriptions" }]} />

      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Subscriptions &amp; Cards
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Customize every detail of the client-facing subscription cards.
          </p>
        </div>

        <Link href="/subscriptions" prefetch>
          <Button type="button" variant="outline" size="sm">
            <ExternalLink className="h-3.5 w-3.5" />
            View Client Pricing
          </Button>
        </Link>
      </div>

      <AnimatePresence>
        {errorNotice && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
          >
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              {errorNotice}
            </span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setErrorNotice(null)}
              className="cursor-pointer rounded-full p-1 text-rose-500 transition hover:bg-rose-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}

        {savedNotice && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800"
          >
            <span className="flex items-center gap-1.5">
              <Check className="h-4 w-4 text-emerald-600" />
              {savedNotice}
            </span>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setSavedNotice(null)}
              className="cursor-pointer rounded-full p-1 text-emerald-600 transition hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedPlanFilter("all")}
          className={cn(
            "cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
            selectedPlanFilter === "all"
              ? "border-slate-950 bg-slate-950 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          )}
        >
          All Plans ({plans.length})
        </button>
        {packageGroups.map(({ plan, activeSubscribersCount }) => {
          const active = selectedPlanFilter === plan.id;
          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => setSelectedPlanFilter(plan.id)}
              className={cn(
                "cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition tabular-nums",
                active
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {plan.title} · ${plan.monthlyPrice}/mo ({activeSubscribersCount})
            </button>
          );
        })}
      </div>

      <div className="space-y-6">
        {visibleGroups.map(({ plan, activeSubscribersCount }) => {
          const isEditing = editingPlanId === plan.id && draft !== null;
          const isSaving = savingPlanId === plan.id;

          return (
            <Card
              key={plan.id}
              className="overflow-hidden border-slate-200 bg-white"
            >
              <CardHeader className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">
                      {plan.tierLabel}
                    </Badge>
                    <CardTitle className="text-base font-semibold text-slate-950">
                      {plan.title}
                    </CardTitle>
                    {plan.popular && (
                      <Badge className="text-[10px]">
                        <Sparkles className="h-3 w-3" />
                        Most Popular
                      </Badge>
                    )}
                    <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                      ${plan.monthlyPrice}/mo · ${plan.annualPrice}/mo annual
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {activeSubscribersCount} active subscribers ·{" "}
                    {plan.maxTherapies === null
                      ? "Unlimited catalog access"
                      : `Up to ${plan.maxTherapies} therapies`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isEditing ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => startEditingPlan(plan)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Plan
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isSaving}
                      onClick={cancelEditingPlan}
                    >
                      <X className="h-3.5 w-3.5" />
                      Close Editor
                    </Button>
                  )}
                </div>
              </CardHeader>

              {/* Full Client Card Editor */}
              <AnimatePresence initial={false}>
                {isEditing && draft && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden border-b border-slate-200 bg-indigo-50/25"
                  >
                    <div className="space-y-5 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-sm font-semibold text-slate-950">
                            Client Subscription Card Editor
                          </h3>
                          <p className="text-xs text-slate-500">
                            Every field here directly updates the card shown on
                            the public Subscriptions page.
                          </p>
                        </div>

                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={draft.popular}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                popular: e.target.checked,
                              })
                            }
                            className="h-3.5 w-3.5 accent-indigo-600"
                          />
                          <span>Highlight as &ldquo;Most Popular&rdquo;</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor={`${plan.id}-title`}
                            className="text-xs font-semibold text-slate-700"
                          >
                            Plan Title
                          </label>
                          <Input
                            id={`${plan.id}-title`}
                            value={draft.title}
                            onChange={(e) =>
                              setDraft({ ...draft, title: e.target.value })
                            }
                            className="h-9 text-xs font-semibold"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor={`${plan.id}-tier-label`}
                            className="text-xs font-semibold text-slate-700"
                          >
                            Tier Badge Label
                          </label>
                          <Input
                            id={`${plan.id}-tier-label`}
                            value={draft.tierLabel}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                tierLabel: e.target.value,
                              })
                            }
                            className="h-9 text-xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor={`${plan.id}-monthly`}
                            className="text-xs font-semibold text-slate-700"
                          >
                            Monthly Price ($)
                          </label>
                          <Input
                            id={`${plan.id}-monthly`}
                            type="number"
                            min={0}
                            step="1"
                            value={draft.monthlyPrice}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                monthlyPrice: e.target.value,
                              })
                            }
                            className="h-9 font-mono text-xs font-semibold tabular-nums"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor={`${plan.id}-annual`}
                            className="text-xs font-semibold text-slate-700"
                          >
                            Annual Price ($/mo)
                          </label>
                          <Input
                            id={`${plan.id}-annual`}
                            type="number"
                            min={0}
                            step="1"
                            value={draft.annualPrice}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                annualPrice: e.target.value,
                              })
                            }
                            className="h-9 font-mono text-xs font-semibold tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                        <div className="space-y-1.5 lg:col-span-6">
                          <label
                            htmlFor={`${plan.id}-desc`}
                            className="text-xs font-semibold text-slate-700"
                          >
                            Card Description
                          </label>
                          <Textarea
                            id={`${plan.id}-desc`}
                            value={draft.description}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                description: e.target.value,
                              })
                            }
                            className="min-h-[76px] text-xs"
                          />
                        </div>

                        <div className="space-y-1.5 lg:col-span-3">
                          <label
                            htmlFor={`${plan.id}-cta`}
                            className="text-xs font-semibold text-slate-700"
                          >
                            Button CTA Text
                          </label>
                          <Input
                            id={`${plan.id}-cta`}
                            value={draft.ctaLabel}
                            onChange={(e) =>
                              setDraft({ ...draft, ctaLabel: e.target.value })
                            }
                            className="h-9 text-xs font-semibold"
                          />
                        </div>

                        <div className="space-y-1.5 lg:col-span-3">
                          <span className="block text-xs font-semibold text-slate-700">
                            Therapy Access Limit
                          </span>
                          <div className="flex items-center gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                              <input
                                type="checkbox"
                                checked={draft.unlimitedTherapies}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    unlimitedTherapies: e.target.checked,
                                  })
                                }
                                className="h-3.5 w-3.5 accent-indigo-600"
                              />
                              Unlimited
                            </label>
                            {!draft.unlimitedTherapies && (
                              <Input
                                type="number"
                                min={1}
                                max={999}
                                value={draft.maxTherapies}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    maxTherapies: e.target.value,
                                  })
                                }
                                aria-label="Maximum therapies count"
                                className="h-9 w-20 font-mono text-xs tabular-nums"
                              />
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Benefits List Editor */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            Card Benefits / Features ({draft.benefits.length})
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={addBenefit}
                            className="h-7 px-2.5 text-xs"
                          >
                            <Plus className="h-3 w-3" />
                            Add Benefit
                          </Button>
                        </div>

                        <div className="space-y-2">
                          {draft.benefits.map((benefit, idx) => (
                            <div
                              key={`${plan.id}-ben-${idx}`}
                              className="flex items-center gap-2"
                            >
                              <CircleCheck className="h-4 w-4 shrink-0 text-indigo-500" />
                              <Input
                                value={benefit}
                                onChange={(e) =>
                                  updateBenefit(idx, e.target.value)
                                }
                                aria-label={`Benefit ${idx + 1}`}
                                className="h-8 flex-1 text-xs"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={idx === 0}
                                aria-label="Move benefit up"
                                onClick={() => moveBenefit(idx, -1)}
                                className="h-8 w-8"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={idx === draft.benefits.length - 1}
                                aria-label="Move benefit down"
                                onClick={() => moveBenefit(idx, 1)}
                                className="h-8 w-8"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={draft.benefits.length <= 1}
                                aria-label="Remove benefit"
                                onClick={() => removeBenefit(idx)}
                                className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/80 pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isSaving}
                          onClick={cancelEditingPlan}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isSaving}
                          onClick={() => void handleSavePlan(plan.id)}
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          Save Plan Changes
                        </Button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {!isEditing && (
                <CardContent className="grid grid-cols-1 gap-4 px-5 py-4 lg:grid-cols-12">
                  <div className="space-y-1 lg:col-span-5">
                    <p className="text-xs font-semibold text-slate-700">
                      Client Card Copy
                    </p>
                    <p className="text-xs leading-relaxed text-slate-500">
                      {plan.description}
                    </p>
                    <p className="pt-1 text-[11px] font-medium text-slate-500">
                      CTA Button:{" "}
                      <span className="font-semibold text-slate-800">
                        {plan.ctaLabel}
                      </span>
                    </p>
                  </div>
                  <div className="lg:col-span-7">
                    <p className="mb-1.5 text-xs font-semibold text-slate-700">
                      Included Benefits ({plan.benefits.length})
                    </p>
                    <ul className="grid grid-cols-1 gap-1.5 text-xs text-slate-600 sm:grid-cols-2">
                      {plan.benefits.map((b) => (
                        <li key={b} className="flex items-start gap-1.5">
                          <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="leading-snug">{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </motion.div>
  );
}
