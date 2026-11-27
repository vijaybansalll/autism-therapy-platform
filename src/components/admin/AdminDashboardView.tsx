"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  CreditCard,
  DollarSign,
  ExternalLink,
  Film,
  Layers,
  Sparkles,
  UploadCloud,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlanMeta,
} from "@/lib/subscriptions-data";
import type {
  PlatformUser,
  PracticeSubmission,
  VideoRecord,
} from "@/lib/types";
import { cn, formatTimestamp } from "@/lib/utils";

interface AdminDashboardViewProps {
  plans?: SubscriptionPlanMeta[];
  videos: VideoRecord[];
  users: PlatformUser[];
  submissions: PracticeSubmission[];
  savingId: string | null;
  onOpenUpload: () => void;
  onOpenVideoWorkspace: (videoId?: string) => void;
  onOpenVideosHistory: () => void;
  onOpenSubscriptions: () => void;
  onOpenUsers: (options?: { openAddForm?: boolean }) => void;
  onOpenScheduleModal: (videoId?: string) => void;
  onTogglePublish: (video: VideoRecord) => void;
}

export function AdminDashboardView({
  plans = SUBSCRIPTION_PLANS,
  videos,
  users,
  submissions,
  savingId,
  onOpenUpload,
  onOpenVideoWorkspace,
  onOpenVideosHistory,
  onOpenSubscriptions,
  onOpenUsers,
  onTogglePublish,
}: AdminDashboardViewProps) {
  const stats = React.useMemo(() => {
    const publishedCount = videos.filter((v) => v.published).length;
    const scheduledCount = videos.filter(
      (v) => !v.published && Boolean(v.scheduledPublishAt)
    ).length;
    const draftCount = videos.length - publishedCount - scheduledCount;

    const totalChapters = videos.reduce(
      (acc, v) => acc + v.chapters.length,
      0
    );
    const totalBreakpoints = videos.reduce(
      (acc, v) => acc + (v.analysis?.totalBreakpoints ?? 0),
      0
    );
    const totalFaqs = videos.reduce((acc, v) => acc + (v.faqs?.length ?? 0), 0);

    const activeUsers = users.filter((u) => u.status === "active");
    const totalSessions = users.reduce(
      (acc, u) => acc + (u.sessionsCompleted || 0),
      0
    );
    const monthlyRecurring = activeUsers.reduce((acc, u) => {
      const plan =
        plans.find((p) => p.id === u.subscriptionPlan) ?? plans[0];
      return acc + (plan?.monthlyPrice ?? 0);
    }, 0);

    const packages = plans.map((plan) => ({
      id: plan.id,
      title: plan.title,
      monthlyPrice: plan.monthlyPrice,
      subscribers: users.filter((u) => u.subscriptionPlan === plan.id).length,
      videos: videos.filter((v) => (v.subscriptionType ?? "basic") === plan.id)
        .length,
    }));

    return {
      publishedCount,
      scheduledCount,
      draftCount,
      totalChapters,
      totalBreakpoints,
      totalFaqs,
      activeUsersCount: activeUsers.length,
      totalSessions,
      monthlyRecurring,
      packages,
    };
  }, [plans, videos, users]);

  return (
    <motion.div
      key="admin-dashboard-view"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      {/* Header & Primary CTAs */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Platform metrics, recent therapies, and quick access to admin pages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={onOpenUpload}>
            <UploadCloud className="h-4 w-4" />
            Upload Therapy
          </Button>
          <Link href="/">
            <Button type="button" variant="outline" size="sm">
              <ExternalLink className="h-3.5 w-3.5" />
              View Website
            </Button>
          </Link>
        </div>
      </div>

      {/* Website Stats (4 Clean KPI Cards) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-slate-200 bg-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Therapies</span>
              <Film className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
              {videos.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.publishedCount} live · {stats.draftCount} draft
              {stats.scheduledCount > 0 ? ` · ${stats.scheduledCount} scheduled` : ""}
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Users</span>
              <Users className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
              {users.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.activeUsersCount} active · {stats.totalSessions} sessions
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Monthly Revenue</span>
              <DollarSign className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
              ${stats.monthlyRecurring}
              <span className="text-xs font-normal text-slate-400">/mo</span>
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.activeUsersCount} active subscriptions
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Chapters &amp; Practice</span>
              <Sparkles className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
              {stats.totalChapters}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.totalBreakpoints} cues · {submissions.length} practice runs
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Core Preview Panels: Recent Therapies & Subscription Packages */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Recent Therapies */}
        <Card className="border-slate-200 bg-white lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 py-3.5">
            <CardTitle className="text-sm font-semibold">
              Recent Therapies
            </CardTitle>
            <button
              type="button"
              onClick={onOpenVideosHistory}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <CardContent className="p-0">
            {videos.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-10 text-center">
                <p className="text-xs text-slate-500">
                  No therapies uploaded yet.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={onOpenUpload}
                  className="mt-3"
                >
                  Upload First Therapy
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {videos.slice(0, 4).map((vid) => (
                  <div
                    key={vid.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50/70"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenVideoWorkspace(vid.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer group"
                    >
                      {vid.posterDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={vid.posterDataUrl}
                          alt={vid.title}
                          className="h-10 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                          <Film className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-950 group-hover:text-indigo-600 sm:text-sm">
                          {vid.title}
                        </p>
                        <p className="truncate text-xs text-slate-500 tabular-nums">
                          <span className="capitalize">
                            {vid.subscriptionType ?? "basic"}
                          </span>{" "}
                          · {formatTimestamp(vid.duration)} ·{" "}
                          {vid.chapters.length} steps
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={savingId === vid.id}
                        onClick={() => onTogglePublish(vid)}
                        className="cursor-pointer"
                        title={
                          vid.published
                            ? "Click to unpublish"
                            : "Click to publish"
                        }
                      >
                        <Badge
                          variant={vid.published ? "success" : "outline"}
                          className="text-[10px]"
                        >
                          {vid.published
                            ? "Live"
                            : vid.scheduledPublishAt
                              ? "Scheduled"
                              : "Draft"}
                        </Badge>
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onOpenVideoWorkspace(vid.id)}
                        className="h-7 px-2.5 text-xs"
                      >
                        Edit
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Subscription Packages Summary */}
        <Card className="border-slate-200 bg-white lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 py-3.5">
            <CardTitle className="text-sm font-semibold">
              Subscription Packages
            </CardTitle>
            <button
              type="button"
              onClick={onOpenSubscriptions}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-100">
              {stats.packages.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={onOpenSubscriptions}
                  className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-slate-50/70 cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-950 sm:text-sm">
                      {pkg.title}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      ${pkg.monthlyPrice}/mo · {pkg.subscribers} users
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                    {pkg.videos} {pkg.videos === 1 ? "video" : "videos"}
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pages & Quick Actions */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="flex flex-col justify-between border-slate-200 bg-white p-4">
          <div>
            <div className="flex items-center gap-2 text-slate-950">
              <Film className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold">Therapies Studio</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Upload lessons, edit breakpoints, and manage AI FAQs.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenVideosHistory}
            className="mt-4 w-full justify-between"
          >
            <span>Open Therapies</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Card>

        <Card className="flex flex-col justify-between border-slate-200 bg-white p-4">
          <div>
            <div className="flex items-center gap-2 text-slate-950">
              <CreditCard className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold">Subscriptions</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Review packages and assign uploaded videos by tier.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenSubscriptions}
            className="mt-4 w-full justify-between"
          >
            <span>Open Packages</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Card>

        <Card className="flex flex-col justify-between border-slate-200 bg-white p-4">
          <div>
            <div className="flex items-center gap-2 text-slate-950">
              <Users className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold">Users</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Manage caregiver accounts, learner profiles, and plans.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenUsers()}
            className="mt-4 w-full justify-between"
          >
            <span>Manage Users</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Card>

        <Card className="flex flex-col justify-between border-slate-200 bg-white p-4">
          <div>
            <div className="flex items-center gap-2 text-slate-950">
              <Layers className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold">User Portal</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Preview live lessons, practice lab, and public pricing.
            </p>
          </div>
          <Link href="/" className="mt-4 block">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full justify-between"
            >
              <span>Preview Site</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </Card>
      </div>
    </motion.div>
  );
}
