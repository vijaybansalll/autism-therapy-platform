"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  CalendarClock,
  Check,
  Eye,
  Film,
  Layers,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { AdminBreadcrumbs } from "@/components/features/admin/AdminBreadcrumbs";
import { AdminVideosHistoryTable } from "@/components/features/admin/AdminVideosHistoryTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SUBSCRIPTION_TIER_OPTIONS } from "@/shared/constants/plans";
import { THERAPY_CATEGORIES } from "@/shared/constants/therapy";
import type { VideoRecord } from "@/shared/types/domain";
import { formatDateTimeShort } from "@/shared/utils/format";

const PublishScheduleCalendarModal = dynamic(() =>
  import("@/components/features/admin/PublishScheduleCalendarModal").then(
    (mod) => mod.PublishScheduleCalendarModal
  )
);

export function AdminTherapiesClient({
  initialVideos,
}: {
  initialVideos: VideoRecord[];
}) {
  const [videos, setVideos] = React.useState<VideoRecord[]>(initialVideos);
  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "live" | "scheduled" | "draft"
  >("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [tierFilter, setTierFilter] = React.useState<string>("all");

  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [reanalyzingId, setReanalyzingId] = React.useState<string | null>(null);
  const [scheduleModalVideoId, setScheduleModalVideoId] = React.useState<
    string | null
  >(null);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);
  const [errorNotice, setErrorNotice] = React.useState<string | null>(null);

  const stats = React.useMemo(() => {
    const live = videos.filter((v) => v.published).length;
    const scheduled = videos.filter(
      (v) => !v.published && Boolean(v.scheduledPublishAt)
    ).length;
    const drafts = videos.length - live - scheduled;
    const totalSteps = videos.reduce((sum, v) => sum + v.chapters.length, 0);
    const totalBreakpoints = videos.reduce(
      (sum, v) => sum + (v.analysis?.totalBreakpoints ?? 0),
      0
    );
    return { live, scheduled, drafts, totalSteps, totalBreakpoints };
  }, [videos]);

  const categories = React.useMemo(() => {
    const set = new Set<string>(THERAPY_CATEGORIES);
    for (const v of videos) {
      if (v.category) set.add(v.category);
    }
    return Array.from(set);
  }, [videos]);

  const filteredVideos = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return videos.filter((v) => {
      if (statusFilter === "live" && !v.published) return false;
      if (
        statusFilter === "scheduled" &&
        (v.published || !v.scheduledPublishAt)
      ) {
        return false;
      }
      if (
        statusFilter === "draft" &&
        (v.published || Boolean(v.scheduledPublishAt))
      ) {
        return false;
      }
      if (categoryFilter !== "all" && v.category !== categoryFilter) {
        return false;
      }
      if (tierFilter !== "all" && (v.subscriptionType ?? "basic") !== tierFilter) {
        return false;
      }
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        v.fileName.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q)
      );
    });
  }, [videos, query, statusFilter, categoryFilter, tierFilter]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    statusFilter !== "all" ||
    categoryFilter !== "all" ||
    tierFilter !== "all";

  const clearFilters = () => {
    setQuery("");
    setStatusFilter("all");
    setCategoryFilter("all");
    setTierFilter("all");
  };

  const patchVideo = async (
    videoId: string,
    payload: Record<string, unknown>
  ): Promise<VideoRecord | null> => {
    setSavingId(videoId);
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { video?: VideoRecord; error?: string };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === videoId ? data.video! : v))
        );
        return data.video;
      }
      setErrorNotice(data.error || "Unable to update therapy.");
      return null;
    } catch {
      setErrorNotice("Network error while updating therapy.");
      return null;
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePublish = async (video: VideoRecord) => {
    const updated = await patchVideo(video.id, { published: !video.published });
    if (updated) {
      setSavedNotice(
        updated.published
          ? `${updated.title} is now live`
          : `${updated.title} moved to draft`
      );
    }
  };

  const handleReanalyze = async (video: VideoRecord) => {
    setReanalyzingId(video.id);
    setSavedNotice(null);
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reanalyze" }),
      });
      const data = (await res.json()) as { video?: VideoRecord; error?: string };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === video.id ? data.video! : v))
        );
        setSavedNotice(`Re-analyzed chapters for ${video.title}`);
      } else {
        setErrorNotice(data.error || "Failed to re-analyze video.");
      }
    } catch {
      setErrorNotice("Network error while re-analyzing video.");
    } finally {
      setReanalyzingId(null);
    }
  };

  const handleDelete = async (video: VideoRecord) => {
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/videos/${video.id}`, { method: "DELETE" });
      if (res.ok) {
        setVideos((prev) => prev.filter((v) => v.id !== video.id));
        setSavedNotice(`Deleted ${video.title}`);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorNotice(data.error || "Failed to delete therapy video.");
      }
    } catch {
      setErrorNotice("Network error while deleting therapy video.");
    }
  };

  const handleConfirmSchedule = async (
    videoId: string,
    scheduledIso: string
  ) => {
    const updated = await patchVideo(videoId, {
      scheduledPublishAt: scheduledIso,
      published: false,
    });
    if (updated) {
      setScheduleModalVideoId(null);
      setSavedNotice(
        `${updated.title} scheduled for ${formatDateTimeShort(scheduledIso)}`
      );
    }
  };

  const handleClearSchedule = async (videoId: string) => {
    const updated = await patchVideo(videoId, { scheduledPublishAt: null });
    if (updated) {
      setScheduleModalVideoId(null);
      setSavedNotice(`Schedule cleared for ${updated.title}`);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <AdminBreadcrumbs items={[{ label: "Therapies" }]} />

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Therapies Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse uploaded therapy lessons, filter by status or tier, and open
            any lesson to edit steps, breakpoints, and FAQs.
          </p>
        </div>

        <Link href="/admin/therapies/new" prefetch>
          <Button type="button" variant="primary" size="sm">
            <Plus className="h-4 w-4" />
            Add a Therapy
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
              className="cursor-pointer rounded-full p-1 text-rose-500 transition hover:bg-rose-100 hover:text-rose-800"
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

      {/* Stats Summary */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold">Total Therapies</span>
              <Film className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="font-display mt-1.5 text-2xl font-semibold text-slate-950 tabular-nums">
              {videos.length}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {stats.drafts} draft{stats.drafts === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold">Published Live</span>
              <Eye className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="font-display mt-1.5 text-2xl font-semibold text-slate-950 tabular-nums">
              {stats.live}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Visible on User Portal
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold">Scheduled</span>
              <CalendarClock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="font-display mt-1.5 text-2xl font-semibold text-slate-950 tabular-nums">
              {stats.scheduled}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Queued for release
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold">Steps &amp; Cues</span>
              <Layers className="h-4 w-4 text-violet-600" />
            </div>
            <p className="font-display mt-1.5 text-2xl font-semibold text-slate-950 tabular-nums">
              {stats.totalSteps}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {stats.totalBreakpoints} breakpoint cues
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, filename, description..."
              aria-label="Search uploaded therapies"
              className="h-9 pl-8 text-xs font-medium"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as "all" | "live" | "scheduled" | "draft"
                )
              }
              aria-label="Filter by publish status"
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="live">Live</option>
              <option value="scheduled">Scheduled</option>
              <option value="draft">Draft</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              aria-label="Filter by subscription tier"
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Tiers</option>
              {SUBSCRIPTION_TIER_OPTIONS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end lg:col-span-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!hasActiveFilters}
              onClick={clearFilters}
              className="h-9 w-full text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        </div>
      </Card>

      <AdminVideosHistoryTable
        videos={filteredVideos}
        totalCount={videos.length}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        savingId={savingId}
        reanalyzingId={reanalyzingId}
        onScheduleVideo={(videoId) => setScheduleModalVideoId(videoId)}
        onTogglePublish={(vid) => void handleTogglePublish(vid)}
        onReanalyze={(vid) => void handleReanalyze(vid)}
        onDelete={handleDelete}
      />

      <PublishScheduleCalendarModal
        open={Boolean(scheduleModalVideoId)}
        video={videos.find((v) => v.id === scheduleModalVideoId) ?? null}
        allVideos={videos}
        saving={Boolean(scheduleModalVideoId && savingId === scheduleModalVideoId)}
        onClose={() => setScheduleModalVideoId(null)}
        onConfirmSchedule={handleConfirmSchedule}
        onClearSchedule={handleClearSchedule}
        onSelectVideo={(id) => setScheduleModalVideoId(id)}
      />
    </motion.div>
  );
}
