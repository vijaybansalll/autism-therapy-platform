"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CreditCard,
  ExternalLink,
  Film,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { AdminBreadcrumbs } from "@/components/features/admin/AdminBreadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FADE_UP_VARIANTS } from "@/shared/constants/motion";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlanMeta,
} from "@/shared/constants/plans";
import type {
  PlatformUser,
  PracticeSubmission,
  VideoRecord,
} from "@/shared/types/domain";
import { formatTimestamp } from "@/shared/utils/format";

interface AdminDashboardViewProps {
  initialPlans?: SubscriptionPlanMeta[];
  initialVideos: VideoRecord[];
  initialUsers: PlatformUser[];
  initialSubmissions: PracticeSubmission[];
}

export function AdminDashboardView({
  initialPlans = SUBSCRIPTION_PLANS,
  initialVideos,
  initialUsers,
  initialSubmissions,
}: AdminDashboardViewProps) {
  const [videos, setVideos] = React.useState<VideoRecord[]>(initialVideos);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [errorNotice, setErrorNotice] = React.useState<string | null>(null);

  const handleTogglePublish = async (video: VideoRecord) => {
    setSavingId(video.id);
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !video.published }),
      });
      const data = (await res.json()) as { video?: VideoRecord; error?: string };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === video.id ? data.video! : v))
        );
      } else {
        setErrorNotice(data.error || "Unable to update publish status.");
      }
    } catch {
      setErrorNotice("Network error while updating publish status.");
    } finally {
      setSavingId(null);
    }
  };

  const stats = React.useMemo(() => {
    const publishedCount = videos.filter((v) => v.published).length;
    const scheduledCount = videos.filter(
      (v) => !v.published && Boolean(v.scheduledPublishAt)
    ).length;
    const draftCount = videos.length - publishedCount - scheduledCount;

    const activeUsers = initialUsers.filter((u) => u.status === "active");
    const totalSessions = initialUsers.reduce(
      (acc, u) => acc + (u.sessionsCompleted || 0),
      0
    );

    const avgPracticeScore =
      initialSubmissions.length > 0
        ? Math.round(
            initialSubmissions.reduce((acc, s) => acc + s.overallScore, 0) /
              initialSubmissions.length
          )
        : 0;
    const reviewedPracticeCount = initialSubmissions.filter(
      (s) => s.reviewedByAdmin
    ).length;

    const packages = initialPlans.map((plan) => ({
      id: plan.id,
      title: plan.title,
      monthlyPrice: plan.monthlyPrice,
      subscribers: initialUsers.filter((u) => u.subscriptionPlan === plan.id)
        .length,
      videos: videos.filter((v) => (v.subscriptionType ?? "basic") === plan.id)
        .length,
    }));

    return {
      publishedCount,
      scheduledCount,
      draftCount,
      activeUsersCount: activeUsers.length,
      totalSessions,
      avgPracticeScore,
      reviewedPracticeCount,
      packages,
    };
  }, [initialPlans, videos, initialUsers, initialSubmissions]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <AdminBreadcrumbs items={[{ label: "Dashboard" }]} />

      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Platform metrics, recent therapies, and quick access to admin pages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/therapies/new" prefetch>
            <Button type="button" variant="primary" size="sm">
              <UploadCloud className="h-4 w-4" />
              Add a Therapy
            </Button>
          </Link>
          <Link href="/" prefetch>
            <Button type="button" variant="outline" size="sm">
              <ExternalLink className="h-3.5 w-3.5" />
              View Website
            </Button>
          </Link>
        </div>
      </div>

      {errorNotice && (
        <div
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
            className="cursor-pointer rounded-full p-1 text-rose-500 transition hover:bg-rose-100 hover:text-rose-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div
          custom={0}
          variants={FADE_UP_VARIANTS}
          initial="hidden"
          animate="visible"
        >
          <Link href="/admin/therapies" prefetch className="block h-full">
            <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-[var(--shadow-card-hover)]">
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="text-xs font-semibold">Therapies</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Film className="h-4 w-4" />
                  </span>
                </div>
                <p className="font-display mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
                  {videos.length}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {stats.publishedCount} live · {stats.draftCount} draft
                  {stats.scheduledCount > 0
                    ? ` · ${stats.scheduledCount} scheduled`
                    : ""}
                </p>
              </CardContent>
            </Card>
          </Link>
        </motion.div>

        <motion.div
          custom={1}
          variants={FADE_UP_VARIANTS}
          initial="hidden"
          animate="visible"
        >
          <Link href="/admin/users" prefetch className="block h-full">
            <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[var(--shadow-card-hover)]">
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="text-xs font-semibold">Users</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Users className="h-4 w-4" />
                  </span>
                </div>
                <p className="font-display mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
                  {initialUsers.length}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {stats.activeUsersCount} active · {stats.totalSessions} sessions
                </p>
              </CardContent>
            </Card>
          </Link>
        </motion.div>

        <motion.div
          custom={2}
          variants={FADE_UP_VARIANTS}
          initial="hidden"
          animate="visible"
        >
          <Link href="/admin/subscriptions" prefetch className="block h-full">
            <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-amber-200 hover:shadow-[var(--shadow-card-hover)]">
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="text-xs font-semibold">Subscriptions</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <CreditCard className="h-4 w-4" />
                  </span>
                </div>
                <p className="font-display mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
                  {initialPlans.length}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {stats.activeUsersCount} active subscribers ·{" "}
                  {initialPlans.filter((p) => p.popular).length} featured
                </p>
              </CardContent>
            </Card>
          </Link>
        </motion.div>

        <motion.div
          custom={3}
          variants={FADE_UP_VARIANTS}
          initial="hidden"
          animate="visible"
        >
          <Card className="h-full transition-shadow hover:shadow-[var(--shadow-card-hover)]">
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-slate-600">
                <span className="text-xs font-semibold">Practice Activity</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                  <Activity className="h-4 w-4" />
                </span>
              </div>
              <p className="font-display mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
                {initialSubmissions.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {initialSubmissions.length > 0
                  ? `${stats.avgPracticeScore}% avg match · ${stats.reviewedPracticeCount} reviewed`
                  : `${stats.totalSessions} completed lessons`}
              </p>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="border-slate-200 bg-white lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 py-3.5">
            <CardTitle className="text-sm font-semibold">
              Recent Therapies
            </CardTitle>
            <Link
              href="/admin/therapies"
              prefetch
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {videos.length === 0 ? (
              <EmptyState
                compact
                icon={Film}
                title="No data found"
                description="No therapies have been uploaded yet."
                action={
                  <Link href="/admin/therapies/new" prefetch>
                    <Button type="button" size="sm">
                      <UploadCloud className="h-3.5 w-3.5" />
                      Add First Therapy
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {videos.slice(0, 4).map((vid) => (
                  <div
                    key={vid.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50/70"
                  >
                    <Link
                      href={`/admin/therapies/${vid.id}`}
                      prefetch
                      className="group flex min-w-0 flex-1 items-center gap-3 text-left"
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
                    </Link>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={savingId === vid.id}
                        onClick={() => void handleTogglePublish(vid)}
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
                      <Link href={`/admin/therapies/${vid.id}`} prefetch>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                        >
                          Edit
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 py-3.5">
            <CardTitle className="text-sm font-semibold">
              Subscription Packages
            </CardTitle>
            <Link
              href="/admin/subscriptions"
              prefetch
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-100">
              {stats.packages.map((pkg) => (
                <Link
                  key={pkg.id}
                  href="/admin/subscriptions"
                  prefetch
                  className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-slate-50/70"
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
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
