"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Check,
  ExternalLink,
  Film,
  Pencil,
  Plus,
  UploadCloud,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  SUBSCRIPTION_PLANS,
  type PlanId,
  type SubscriptionPlanMeta,
} from "@/lib/subscriptions-data";
import type {
  PlatformUser,
  SubscriptionTier,
  VideoRecord,
} from "@/lib/types";
import { cn, formatTimestamp } from "@/lib/utils";

interface AdminSubscriptionsTabProps {
  plans?: SubscriptionPlanMeta[];
  videos: VideoRecord[];
  users: PlatformUser[];
  savingId: string | null;
  onUpdatePlanPricing: (
    planId: PlanId,
    pricing: { monthlyPrice: number; annualPrice: number }
  ) => Promise<boolean>;
  onChangeVideoTier: (videoId: string, tier: SubscriptionTier) => Promise<void>;
  onTogglePublish: (video: VideoRecord) => Promise<void>;
  onOpenVideoWorkspace: (videoId: string) => void;
  onUploadToTier: (tier: SubscriptionTier) => void;
  onOpenScheduleModal: (videoId: string) => void;
  onOpenUsers: () => void;
}

const TIER_OPTIONS: Array<{ id: SubscriptionTier; label: string }> = [
  { id: "basic", label: "Basic" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advance", label: "Advance" },
  { id: "ultra", label: "Ultra" },
];

export function AdminSubscriptionsTab({
  plans = SUBSCRIPTION_PLANS,
  videos,
  users,
  savingId,
  onUpdatePlanPricing,
  onChangeVideoTier,
  onTogglePublish,
  onOpenVideoWorkspace,
  onUploadToTier,
}: AdminSubscriptionsTabProps) {
  const [selectedPlanFilter, setSelectedPlanFilter] = React.useState<
    "all" | PlanId
  >("all");
  const [editingPlanId, setEditingPlanId] = React.useState<PlanId | null>(null);
  const [draftMonthly, setDraftMonthly] = React.useState("");
  const [draftAnnual, setDraftAnnual] = React.useState("");
  const [savingPlanId, setSavingPlanId] = React.useState<PlanId | null>(null);

  const packageGroups = React.useMemo(() => {
    return plans.map((plan) => {
      const assignedVideos = videos.filter(
        (v) => (v.subscriptionType ?? "basic") === plan.id
      );
      const activeSubscribersCount = users.filter(
        (u) => u.subscriptionPlan === plan.id && u.status === "active"
      ).length;

      return {
        plan,
        assignedVideos,
        activeSubscribersCount,
      };
    });
  }, [plans, videos, users]);

  const visibleGroups =
    selectedPlanFilter === "all"
      ? packageGroups
      : packageGroups.filter((g) => g.plan.id === selectedPlanFilter);

  const startEditPrice = (plan: SubscriptionPlanMeta) => {
    setEditingPlanId(plan.id);
    setDraftMonthly(String(plan.monthlyPrice));
    setDraftAnnual(String(plan.annualPrice));
  };

  const handleSavePrice = async (planId: PlanId) => {
    const monthly = Number(draftMonthly);
    const annual = Number(draftAnnual);
    if (
      !Number.isFinite(monthly) ||
      !Number.isFinite(annual) ||
      monthly < 0 ||
      annual < 0
    ) {
      return;
    }
    setSavingPlanId(planId);
    try {
      const ok = await onUpdatePlanPricing(planId, {
        monthlyPrice: monthly,
        annualPrice: annual,
      });
      if (ok) {
        setEditingPlanId(null);
      }
    } finally {
      setSavingPlanId(null);
    }
  };

  return (
    <motion.div
      key="admin-subscriptions-tab"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      {/* Clean Page Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Subscriptions
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Edit package pricing and manage assigned therapy videos.
          </p>
        </div>

        <Link href="/subscriptions">
          <Button type="button" variant="outline" size="sm">
            <ExternalLink className="h-3.5 w-3.5" />
            Public Pricing
          </Button>
        </Link>
      </div>

      {/* Simple Package Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedPlanFilter("all")}
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer",
            selectedPlanFilter === "all"
              ? "border-slate-950 bg-slate-950 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          )}
        >
          All ({videos.length})
        </button>
        {packageGroups.map(({ plan, assignedVideos }) => {
          const active = selectedPlanFilter === plan.id;
          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => setSelectedPlanFilter(plan.id)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer tabular-nums",
                active
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {plan.title} · ${plan.monthlyPrice}/mo ({assignedVideos.length})
            </button>
          );
        })}
      </div>

      {/* Package Cards */}
      <div className="space-y-5">
        {visibleGroups.map(({ plan, assignedVideos, activeSubscribersCount }) => {
          const isEditingPrice = editingPlanId === plan.id;
          const isSavingPrice = savingPlanId === plan.id;

          return (
            <Card
              key={plan.id}
              className="overflow-hidden border-slate-200 bg-white"
            >
              <CardHeader className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <CardTitle className="text-base font-semibold text-slate-950">
                      {plan.title}
                    </CardTitle>

                    {!isEditingPrice ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-600 tabular-nums">
                          ${plan.monthlyPrice}/mo · ${plan.annualPrice}/mo annual
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditPrice(plan)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:border-slate-300 hover:text-slate-950 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit Price
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                          Monthly $
                          <Input
                            type="number"
                            min={0}
                            step="1"
                            value={draftMonthly}
                            onChange={(e) => setDraftMonthly(e.target.value)}
                            aria-label={`${plan.title} monthly price`}
                            className="h-7 w-20 bg-white px-2 text-xs font-semibold tabular-nums"
                          />
                        </label>
                        <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                          Annual $
                          <Input
                            type="number"
                            min={0}
                            step="1"
                            value={draftAnnual}
                            onChange={(e) => setDraftAnnual(e.target.value)}
                            aria-label={`${plan.title} annual price`}
                            className="h-7 w-20 bg-white px-2 text-xs font-semibold tabular-nums"
                          />
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isSavingPrice}
                          onClick={() => handleSavePrice(plan.id)}
                          className="h-7 px-2.5 text-xs"
                        >
                          <Check className="h-3 w-3" />
                          Save
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isSavingPrice}
                          onClick={() => setEditingPlanId(null)}
                          className="h-7 px-2 text-xs"
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {activeSubscribersCount} active subscribers ·{" "}
                    {assignedVideos.length}{" "}
                    {assignedVideos.length === 1 ? "video" : "videos"}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onUploadToTier(plan.id)}
                >
                  <UploadCloud className="h-3.5 w-3.5 text-indigo-600" />
                  Upload to {plan.title}
                </Button>
              </CardHeader>

              <CardContent className="p-0">
                {assignedVideos.length === 0 ? (
                  <div className="flex items-center justify-between px-5 py-5 text-xs text-slate-500">
                    <span>No videos assigned to {plan.title} yet.</span>
                    <button
                      type="button"
                      onClick={() => onUploadToTier(plan.id)}
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add video
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {assignedVideos.map((video) => {
                      const busy = savingId === video.id;
                      return (
                        <div
                          key={video.id}
                          className="flex flex-col gap-3 px-5 py-3.5 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {video.posterDataUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={video.posterDataUrl}
                                alt={video.title}
                                className="h-11 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                              />
                            ) : (
                              <div className="flex h-11 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                                <Film className="h-4 w-4" />
                              </div>
                            )}

                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onOpenVideoWorkspace(video.id)}
                                className="truncate text-left text-sm font-semibold text-slate-950 hover:text-indigo-600 cursor-pointer"
                              >
                                {video.title}
                              </button>
                              <p className="truncate text-xs text-slate-500 tabular-nums">
                                {video.category} · {formatTimestamp(video.duration)}{" "}
                                · {video.chapters.length} steps
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onTogglePublish(video)}
                              className="cursor-pointer"
                              title={
                                video.published
                                  ? "Click to unpublish"
                                  : "Click to publish"
                              }
                            >
                              <Badge
                                variant={video.published ? "success" : "outline"}
                                className="text-[10px]"
                              >
                                {video.published
                                  ? "Live"
                                  : video.scheduledPublishAt
                                    ? "Scheduled"
                                    : "Draft"}
                              </Badge>
                            </button>

                            <select
                              value={video.subscriptionType ?? "basic"}
                              disabled={busy}
                              aria-label={`Package tier for ${video.title}`}
                              onChange={(e) =>
                                onChangeVideoTier(
                                  video.id,
                                  e.target.value as SubscriptionTier
                                )
                              }
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800"
                            >
                              {TIER_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => onOpenVideoWorkspace(video.id)}
                              className="h-8 text-xs"
                            >
                              Edit
                            </Button>

                            <Link
                              href={`/?video=${video.id}`}
                              aria-label={`Preview ${video.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </motion.div>
  );
}
