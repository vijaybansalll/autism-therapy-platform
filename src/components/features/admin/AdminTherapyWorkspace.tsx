"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  Globe,
  HelpCircle,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { AdminBreadcrumbs } from "@/components/features/admin/AdminBreadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ActionTooltip } from "@/components/ui/tooltip";
import { SUBSCRIPTION_TIER_OPTIONS } from "@/shared/constants/plans";
import { THERAPY_CATEGORIES } from "@/shared/constants/therapy";
import type {
  Chapter,
  SubscriptionTier,
  TherapyFaq,
  VideoRecord,
} from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import {
  formatBytes,
  formatDateTimeShort,
  formatTimestamp,
} from "@/shared/utils/format";

const PublishScheduleCalendarModal = dynamic(() =>
  import("@/components/features/admin/PublishScheduleCalendarModal").then(
    (mod) => mod.PublishScheduleCalendarModal
  )
);

interface AdminTherapyWorkspaceProps {
  initialVideo: VideoRecord;
  allVideos: VideoRecord[];
}

export function AdminTherapyWorkspace({
  initialVideo,
  allVideos,
}: AdminTherapyWorkspaceProps) {
  const router = useRouter();
  const previewVideoRef = React.useRef<HTMLVideoElement | null>(null);

  const [video, setVideo] = React.useState<VideoRecord>(initialVideo);
  const [title, setTitle] = React.useState(initialVideo.title);
  const [description, setDescription] = React.useState(
    initialVideo.description || ""
  );
  const [category, setCategory] = React.useState(initialVideo.category);
  const [subscriptionType, setSubscriptionType] =
    React.useState<SubscriptionTier>(initialVideo.subscriptionType ?? "basic");
  const [targetAge, setTargetAge] = React.useState(
    initialVideo.targetAge || ""
  );
  const [therapyGoal, setTherapyGoal] = React.useState(
    initialVideo.therapyGoal || ""
  );

  const [draftChapters, setDraftChapters] = React.useState<Chapter[]>(
    initialVideo.chapters
  );
  const [draftFaqs, setDraftFaqs] = React.useState<TherapyFaq[]>(
    initialVideo.faqs || []
  );
  const [editingFaqId, setEditingFaqId] = React.useState<string | null>(null);

  const [saving, setSaving] = React.useState(false);
  const [reanalyzing, setReanalyzing] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [scheduleOpen, setScheduleOpen] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);
  const [errorNotice, setErrorNotice] = React.useState<string | null>(null);

  const categoryOptions = React.useMemo(() => {
    const set = new Set<string>(THERAPY_CATEGORIES);
    if (category) set.add(category);
    return Array.from(set);
  }, [category]);

  const seekPreviewVideo = (timestamp: number) => {
    const el = previewVideoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, timestamp);
    el.play().catch(() => undefined);
  };

  const patchVideo = async (
    payload: Record<string, unknown>
  ): Promise<VideoRecord | null> => {
    setSaving(true);
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { video?: VideoRecord; error?: string };
      if (res.ok && data.video) {
        setVideo(data.video);
        setDraftChapters(data.video.chapters);
        setDraftFaqs(data.video.faqs || []);
        return data.video;
      }
      setErrorNotice(data.error || "Unable to save therapy changes.");
      return null;
    } catch {
      setErrorNotice("Network error while saving therapy changes.");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const buildDetailsAndContentPayload = (publishNow?: boolean) => {
    const cleanFaqs = draftFaqs.filter(
      (f) => f.question.trim().length > 0 && f.answer.trim().length > 0
    );
    return {
      title: title.trim() || video.title,
      description: description.trim(),
      category,
      subscriptionType,
      targetAge: targetAge.trim(),
      therapyGoal: therapyGoal.trim(),
      chapters: draftChapters,
      faqs: cleanFaqs,
      ...(publishNow !== undefined ? { published: publishNow } : {}),
    };
  };

  const handleSaveAll = async (publishNow?: boolean) => {
    setSavedNotice(null);
    const updated = await patchVideo(buildDetailsAndContentPayload(publishNow));
    if (updated) {
      setEditingFaqId(null);
      setSavedNotice(
        publishNow
          ? `${updated.title} published & synced to User Portal`
          : `${updated.title} saved`
      );
    }
  };

  const handleTogglePublish = async () => {
    setSavedNotice(null);
    const updated = await patchVideo({ published: !video.published });
    if (updated) {
      setSavedNotice(
        updated.published
          ? `${updated.title} is now live`
          : `${updated.title} moved to draft`
      );
    }
  };

  const handleReanalyze = async () => {
    setReanalyzing(true);
    setSavedNotice(null);
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reanalyze",
          title: title.trim() || video.title,
          description: description.trim(),
          category,
          subscriptionType,
          targetAge: targetAge.trim(),
          therapyGoal: therapyGoal.trim(),
        }),
      });
      const data = (await res.json()) as { video?: VideoRecord; error?: string };
      if (res.ok && data.video) {
        setVideo(data.video);
        setDraftChapters(data.video.chapters);
        setDraftFaqs(data.video.faqs || []);
        setSavedNotice("Re-analyzed chapters, breakpoints, captions, and FAQs");
      } else {
        setErrorNotice(data.error || "Failed to re-analyze video.");
      }
    } catch {
      setErrorNotice("Network error while re-analyzing video.");
    } finally {
      setReanalyzing(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/videos/${video.id}`, { method: "DELETE" });
      if (res.ok) {
        router.push("/admin/therapies");
        router.refresh();
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorNotice(data.error || "Failed to delete therapy.");
        setDeleting(false);
      }
    } catch {
      setErrorNotice("Network error while deleting therapy.");
      setDeleting(false);
    }
  };

  const handleConfirmSchedule = async (
    _videoId: string,
    scheduledIso: string
  ) => {
    const updated = await patchVideo({
      ...buildDetailsAndContentPayload(false),
      scheduledPublishAt: scheduledIso,
    });
    if (updated) {
      setScheduleOpen(false);
      setSavedNotice(
        `${updated.title} scheduled for ${formatDateTimeShort(scheduledIso)}`
      );
    }
  };

  const handleClearSchedule = async () => {
    const updated = await patchVideo({ scheduledPublishAt: null });
    if (updated) {
      setScheduleOpen(false);
      setSavedNotice(`Schedule cleared for ${updated.title}`);
    }
  };

  const updateChapterTitle = (chapterId: string, nextTitle: string) => {
    setDraftChapters((prev) =>
      prev.map((ch) => (ch.id === chapterId ? { ...ch, title: nextTitle } : ch))
    );
  };

  const addBreakpoint = (chapter: Chapter) => {
    const mid = Number(((chapter.startTime + chapter.endTime) / 2).toFixed(1));
    setDraftChapters((prev) =>
      prev.map((ch) =>
        ch.id === chapter.id
          ? {
              ...ch,
              breakpoints: [
                ...ch.breakpoints,
                {
                  id: `bp-${Date.now()}`,
                  timestamp: mid,
                  label: "Cue",
                  note: `${formatTimestamp(mid)}`,
                },
              ],
            }
          : ch
      )
    );
  };

  const removeBreakpoint = (chapterId: string, bpId: string) => {
    setDraftChapters((prev) =>
      prev.map((ch) =>
        ch.id === chapterId
          ? { ...ch, breakpoints: ch.breakpoints.filter((b) => b.id !== bpId) }
          : ch
      )
    );
  };

  const updateFaqField = (
    faqId: string,
    field: "question" | "answer",
    value: string
  ) => {
    setDraftFaqs((prev) =>
      prev.map((f) => (f.id === faqId ? { ...f, [field]: value } : f))
    );
  };

  const addFaqItem = () => {
    const newId = `faq-${Date.now()}`;
    setDraftFaqs((prev) => [
      ...prev,
      {
        id: newId,
        question: "New caregiver FAQ question",
        answer: "Provide clear, step-by-step guidance for this therapy.",
      },
    ]);
    setEditingFaqId(newId);
  };

  const saveSingleFaq = async () => {
    setSavedNotice(null);
    const cleanFaqs = draftFaqs.filter(
      (f) => f.question.trim().length > 0 && f.answer.trim().length > 0
    );
    const updated = await patchVideo({ faqs: cleanFaqs });
    if (updated) {
      setEditingFaqId(null);
      setSavedNotice("FAQ saved");
    }
  };

  const removeFaqItem = async (faqId: string) => {
    const nextFaqs = draftFaqs.filter((f) => f.id !== faqId);
    setDraftFaqs(nextFaqs);
    if (editingFaqId === faqId) setEditingFaqId(null);
    const updated = await patchVideo({ faqs: nextFaqs });
    if (updated) {
      setSavedNotice("FAQ removed");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <AdminBreadcrumbs
        items={[
          { label: "Therapies", href: "/admin/therapies" },
          { label: video.title },
        ]}
      />

      {/* Page Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/admin/therapies" prefetch>
            <Button type="button" variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display truncate text-lg font-semibold tracking-tight text-slate-950 sm:text-2xl">
                {video.title}
              </h1>
              <Badge
                variant={
                  video.published
                    ? "success"
                    : video.scheduledPublishAt
                      ? "warning"
                      : "outline"
                }
                className="text-[10px]"
              >
                {video.published
                  ? "Live"
                  : video.scheduledPublishAt
                    ? `Scheduled · ${formatDateTimeShort(video.scheduledPublishAt)}`
                    : "Draft"}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {formatTimestamp(video.duration)} · {formatBytes(video.fileSize)}{" "}
              · {draftChapters.length} steps · {draftFaqs.length} FAQs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <ActionTooltip label="Open on User View">
            <Link href={`/?video=${video.id}`} prefetch>
              <Button type="button" variant="outline" size="sm">
                <ExternalLink className="h-3.5 w-3.5" />
                User View
              </Button>
            </Link>
          </ActionTooltip>

          <ActionTooltip
            label={video.published ? "Hide from users" : "Publish to users"}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => void handleTogglePublish()}
            >
              {video.published ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Unpublish
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Publish
                </>
              )}
            </Button>
          </ActionTooltip>

          <ActionTooltip label="Re-analyze chapters & FAQs">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reanalyzing || saving}
              onClick={() => void handleReanalyze()}
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", reanalyzing && "animate-spin")}
              />
              Re-analyze
            </Button>
          </ActionTooltip>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => setScheduleOpen(true)}
          >
            <Calendar className="h-3.5 w-3.5 text-indigo-600" />
            Schedule
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => void handleSaveAll()}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={saving}
            onClick={() => void handleSaveAll(true)}
          >
            <Globe className="h-3.5 w-3.5" />
            {video.published ? "Update Live" : "Publish Live"}
          </Button>

          {confirmDelete ? (
            <div className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2 py-1">
              <span className="text-[11px] font-semibold text-rose-700">
                Delete?
              </span>
              <Button
                type="button"
                variant="destructive"
                size="icon"
                disabled={deleting}
                aria-label="Confirm delete therapy"
                onClick={() => void handleDelete()}
                className="h-6 w-6"
              >
                <Check className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={deleting}
                aria-label="Cancel delete therapy"
                onClick={() => setConfirmDelete(false)}
                className="h-6 w-6"
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
          ) : (
            <ActionTooltip label="Delete therapy">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Delete therapy"
                onClick={() => setConfirmDelete(true)}
                className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </ActionTooltip>
          )}
        </div>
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

      {/* Top Layout: Video Element at Top-Left + Editable Details at Top-Right */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Top-Left Video Player */}
        <Card className="overflow-hidden border-slate-200 bg-white lg:col-span-6">
          <CardHeader className="border-b border-slate-100 py-3">
            <CardTitle className="text-sm font-semibold">
              Video Preview
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
              <video
                ref={previewVideoRef}
                key={video.id}
                src={`/api/videos/${video.id}/stream`}
                poster={video.posterDataUrl}
                controls
                playsInline
                preload="metadata"
                className="aspect-video w-full object-contain"
              />
            </div>
            <p className="mt-2.5 text-[11px] text-slate-500">
              Click any step or breakpoint timestamp below to jump directly to
              that moment in the video.
            </p>
          </CardContent>
        </Card>

        {/* Top-Right Editable Therapy Details */}
        <Card className="border-slate-200 bg-white lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 py-3">
            <CardTitle className="text-sm font-semibold">
              Editable Therapy Details
            </CardTitle>
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={() => void handleSaveAll()}
              className="h-7 px-3 text-xs"
            >
              <Save className="h-3 w-3" />
              Save Details
            </Button>
          </CardHeader>
          <CardContent className="space-y-4 p-4">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-therapy-title"
                className="text-xs font-semibold text-slate-700"
              >
                Title
              </label>
              <Input
                id="edit-therapy-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Therapy lesson title"
                className="h-9 text-xs sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-therapy-category"
                  className="text-xs font-semibold text-slate-700"
                >
                  Category
                </label>
                <select
                  id="edit-therapy-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-therapy-tier"
                  className="text-xs font-semibold text-slate-700"
                >
                  Subscription Tier
                </label>
                <select
                  id="edit-therapy-tier"
                  value={subscriptionType}
                  onChange={(e) =>
                    setSubscriptionType(e.target.value as SubscriptionTier)
                  }
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {SUBSCRIPTION_TIER_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-therapy-age"
                  className="text-xs font-semibold text-slate-700"
                >
                  Target Age
                </label>
                <Input
                  id="edit-therapy-age"
                  value={targetAge}
                  onChange={(e) => setTargetAge(e.target.value)}
                  placeholder="e.g. 4–8 years"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-therapy-goal"
                  className="text-xs font-semibold text-slate-700"
                >
                  Therapy Goal
                </label>
                <Input
                  id="edit-therapy-goal"
                  value={therapyGoal}
                  onChange={(e) => setTherapyGoal(e.target.value)}
                  placeholder="e.g. Joint attention & eye contact"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-therapy-description"
                className="text-xs font-semibold text-slate-700"
              >
                Description
              </label>
              <Textarea
                id="edit-therapy-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe this guided therapy session for caregivers..."
                className="min-h-[84px] text-xs leading-relaxed"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Chapters & Breakpoints Editor */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600" />
            <CardTitle className="text-sm font-semibold sm:text-base">
              Chapters &amp; Breakpoints
            </CardTitle>
            <Badge variant="secondary" className="tabular-nums">
              {draftChapters.length}
            </Badge>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => void handleSaveAll()}
          >
            <Save className="h-3.5 w-3.5" />
            Save Chapters
          </Button>
        </CardHeader>

        <CardContent className="p-4">
          {reanalyzing ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-28 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {draftChapters.map((chapter) => (
                <div
                  key={chapter.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => seekPreviewVideo(chapter.startTime)}
                      className="flex cursor-pointer items-center gap-2"
                    >
                      <Badge variant="default" className="tabular-nums">
                        {String(chapter.index).padStart(2, "0")}
                      </Badge>
                      <span className="font-mono text-xs font-semibold text-slate-500 hover:text-indigo-600 tabular-nums">
                        {formatTimestamp(chapter.startTime)} –{" "}
                        {formatTimestamp(chapter.endTime)}
                      </span>
                    </button>
                    <ActionTooltip label="Add breakpoint">
                      <button
                        type="button"
                        onClick={() => addBreakpoint(chapter)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <Flag className="h-3 w-3" />
                      </button>
                    </ActionTooltip>
                  </div>

                  <Input
                    value={chapter.title}
                    onChange={(e) =>
                      updateChapterTitle(chapter.id, e.target.value)
                    }
                    aria-label={`Step ${chapter.index} title`}
                    className="h-9 bg-white text-xs font-semibold sm:text-sm"
                  />

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {chapter.breakpoints.map((bp) => (
                      <div
                        key={bp.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                      >
                        <button
                          type="button"
                          onClick={() => seekPreviewVideo(bp.timestamp)}
                          className="inline-flex cursor-pointer items-center gap-1 hover:text-indigo-600"
                        >
                          <Flag className="h-3 w-3 text-indigo-600" />
                          <span className="font-mono text-indigo-600 tabular-nums">
                            {formatTimestamp(bp.timestamp)}
                          </span>
                          <span className="max-w-[120px] truncate">
                            {bp.label}
                          </span>
                        </button>
                        {chapter.breakpoints.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              removeBreakpoint(chapter.id, bp.id)
                            }
                            className="cursor-pointer text-slate-400 hover:text-rose-600"
                            aria-label="Remove breakpoint"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Therapy FAQs Editor */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-200 py-3.5">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-emerald-600" />
            <CardTitle className="text-sm font-semibold sm:text-base">
              Therapy FAQs
            </CardTitle>
            <Badge variant="secondary" className="tabular-nums">
              {draftFaqs.length}
            </Badge>
          </div>
          <button
            type="button"
            onClick={addFaqItem}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add FAQ
          </button>
        </CardHeader>

        <CardContent className="p-4">
          {reanalyzing ? (
            <div className="space-y-3 py-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-4 w-2/3 rounded-md" />
                  <Skeleton className="h-3 w-full rounded-md" />
                </div>
              ))}
            </div>
          ) : draftFaqs.length === 0 ? (
            <EmptyState
              compact
              icon={HelpCircle}
              title="No FAQs found"
              description="Click Add FAQ or Re-analyze to generate caregiver FAQs."
            />
          ) : (
            <div className="divide-y divide-slate-200/80">
              {draftFaqs.map((faq, faqIdx) => {
                const isEditing = editingFaqId === faq.id;
                return (
                  <div key={faq.id} className="py-3 first:pt-1 last:pb-1">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1 space-y-1">
                        {isEditing ? (
                          <>
                            <input
                              type="text"
                              autoFocus
                              value={faq.question}
                              onChange={(e) =>
                                updateFaqField(
                                  faq.id,
                                  "question",
                                  e.target.value
                                )
                              }
                              placeholder="Question"
                              aria-label={`FAQ ${faqIdx + 1} question`}
                              className="w-full border-0 bg-transparent p-0 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0 sm:text-sm"
                            />
                            <textarea
                              value={faq.answer}
                              rows={Math.max(
                                2,
                                Math.ceil(faq.answer.length / 78)
                              )}
                              onChange={(e) =>
                                updateFaqField(faq.id, "answer", e.target.value)
                              }
                              placeholder="Answer fed to AI Support"
                              aria-label={`FAQ ${faqIdx + 1} answer`}
                              className="block w-full resize-none border-0 bg-transparent p-0 text-xs leading-relaxed text-slate-500 placeholder:text-slate-400 focus:outline-none focus:ring-0"
                            />
                          </>
                        ) : (
                          <>
                            <p className="text-xs font-semibold text-slate-900 sm:text-sm">
                              {faq.question}
                            </p>
                            <p className="text-xs leading-relaxed text-slate-500">
                              {faq.answer}
                            </p>
                          </>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1 pt-0.5">
                        {isEditing ? (
                          <>
                            <ActionTooltip label="Save FAQ">
                              <button
                                type="button"
                                aria-label={`Save FAQ ${faqIdx + 1}`}
                                disabled={saving}
                                onClick={() => void saveSingleFaq()}
                                className="cursor-pointer rounded-md p-1.5 text-emerald-600 transition hover:bg-emerald-50 disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </ActionTooltip>
                            <ActionTooltip label="Cancel edit">
                              <button
                                type="button"
                                aria-label={`Cancel editing FAQ ${faqIdx + 1}`}
                                onClick={() => {
                                  setDraftFaqs(video.faqs || []);
                                  setEditingFaqId(null);
                                }}
                                className="cursor-pointer rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </ActionTooltip>
                          </>
                        ) : (
                          <>
                            <ActionTooltip label="Edit FAQ">
                              <button
                                type="button"
                                aria-label={`Edit FAQ ${faqIdx + 1}`}
                                onClick={() => setEditingFaqId(faq.id)}
                                className="cursor-pointer rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </ActionTooltip>
                            <ActionTooltip label="Remove FAQ">
                              <button
                                type="button"
                                aria-label={`Remove FAQ ${faqIdx + 1}`}
                                onClick={() => void removeFaqItem(faq.id)}
                                className="cursor-pointer rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </ActionTooltip>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <PublishScheduleCalendarModal
        open={scheduleOpen}
        video={video}
        allVideos={allVideos}
        saving={saving}
        onClose={() => setScheduleOpen(false)}
        onConfirmSchedule={handleConfirmSchedule}
        onClearSchedule={handleClearSchedule}
      />
    </motion.div>
  );
}
