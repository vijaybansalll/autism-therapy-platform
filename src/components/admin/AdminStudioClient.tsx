"use client";

import * as React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import {
  Check,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Flag,
  Globe,
  History,
  Layers,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UploadCloud,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import { AdminUploadPanel } from "@/components/admin/AdminUploadPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionTooltip } from "@/components/ui/tooltip";
import {
  RATING_TIERS,
  getRatingBadgeClasses,
  getRatingBarClasses,
  getRatingEmoji,
} from "@/lib/rating-ui";
import type {
  Chapter,
  PracticeSubmission,
  RatingTier,
  VideoRecord,
} from "@/lib/types";
import { cn, formatBytes, formatTimestamp } from "@/lib/utils";

interface AdminStudioClientProps {
  initialVideos: VideoRecord[];
  initialSubmissions?: PracticeSubmission[];
}

const HISTORY_CATEGORIES = [
  "Therapy & Coaching",
  "Guided Walkthrough",
  "Product Demo",
  "Training Module",
  "Educational Lesson",
];

export function AdminStudioClient({
  initialVideos,
  initialSubmissions = [],
}: AdminStudioClientProps) {
  const [activeTab, setActiveTab] = React.useState<"videos" | "practice">("videos");
  const [videos, setVideos] = React.useState<VideoRecord[]>(initialVideos);
  const [submissions, setSubmissions] =
    React.useState<PracticeSubmission[]>(initialSubmissions);

  // Initially false so Upload section appears large and centered; flips true after upload or row selection
  const [showBreakpointsWorkspace, setShowBreakpointsWorkspace] =
    React.useState(false);

  const [selectedId, setSelectedId] = React.useState<string>(
    initialVideos[0]?.id || ""
  );
  const [draftChapters, setDraftChapters] = React.useState<Chapter[]>(
    initialVideos[0]?.chapters || []
  );
  const [showPreview, setShowPreview] = React.useState(false);
  const justUploadedIdRef = React.useRef<string | null>(null);

  // History table CRUD state
  const [historyQuery, setHistoryQuery] = React.useState("");
  const [editingRowId, setEditingRowId] = React.useState<string | null>(null);
  const [editRowTitle, setEditRowTitle] = React.useState("");
  const [editRowCategory, setEditRowCategory] = React.useState("");
  const [editRowPublished, setEditRowPublished] = React.useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );

  const [selectedPracticeId, setSelectedPracticeId] = React.useState<string>(
    initialSubmissions[0]?.id || ""
  );
  const [draftRatings, setDraftRatings] = React.useState<
    Record<string, RatingTier>
  >({});
  const [adminNote, setAdminNote] = React.useState("");
  const [practiceQuery, setPracticeQuery] = React.useState("");
  const [editingPracticeRowId, setEditingPracticeRowId] = React.useState<
    string | null
  >(null);
  const [editPracticeNote, setEditPracticeNote] = React.useState("");
  const [confirmDeletePracticeId, setConfirmDeletePracticeId] = React.useState<
    string | null
  >(null);

  const [isAnalyzingNew, setIsAnalyzingNew] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [reanalyzingId, setReanalyzingId] = React.useState<string | null>(null);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);

  const selectedVideo = videos.find((v) => v.id === selectedId) ?? videos[0];
  const selectedPractice =
    submissions.find((s) => s.id === selectedPracticeId) ?? submissions[0];

  React.useEffect(() => {
    if (selectedVideo) {
      setDraftChapters(selectedVideo.chapters);
      if (selectedVideo.id === justUploadedIdRef.current) {
        setShowPreview(true);
        justUploadedIdRef.current = null;
      } else {
        setShowPreview(false);
      }
    } else {
      setDraftChapters([]);
      setShowPreview(false);
    }
  }, [selectedVideo]);

  React.useEffect(() => {
    if (selectedPractice) {
      const map: Record<string, RatingTier> = {};
      for (const cr of selectedPractice.chapterRatings) {
        map[cr.chapterId] = cr.rating;
      }
      setDraftRatings(map);
      setAdminNote(selectedPractice.adminNote || "");
    } else {
      setDraftRatings({});
      setAdminNote("");
    }
  }, [selectedPractice]);

  const handleUploaded = (video: VideoRecord) => {
    justUploadedIdRef.current = video.id;
    setVideos((prev) => [video, ...prev]);
    setSelectedId(video.id);
    setDraftChapters(video.chapters);
    setShowPreview(true);
    setShowBreakpointsWorkspace(true);
    setSavedNotice(video.title);
  };

  const togglePublish = async (video: VideoRecord) => {
    setSavingId(video.id);
    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !video.published }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) => prev.map((v) => (v.id === video.id ? data.video! : v)));
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleReanalyze = async (video: VideoRecord) => {
    setReanalyzingId(video.id);
    setSavedNotice(null);
    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reanalyze" }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) => prev.map((v) => (v.id === video.id ? data.video! : v)));
        if (selectedId === video.id) {
          setDraftChapters(data.video.chapters);
        }
        setSavedNotice(video.title);
      }
    } finally {
      setReanalyzingId(null);
    }
  };

  const handleDelete = async (video: VideoRecord) => {
    const res = await fetch(`/api/videos/${video.id}`, { method: "DELETE" });
    if (res.ok) {
      setConfirmDeleteId(null);
      setVideos((prev) => {
        const next = prev.filter((v) => v.id !== video.id);
        if (selectedId === video.id) {
          setSelectedId(next[0]?.id || "");
        }
        if (next.length === 0) {
          setShowBreakpointsWorkspace(false);
        }
        return next;
      });
    }
  };

  const startRowEdit = (video: VideoRecord) => {
    setEditingRowId(video.id);
    setEditRowTitle(video.title);
    setEditRowCategory(video.category);
    setEditRowPublished(video.published);
    setConfirmDeleteId(null);
  };

  const saveRowEdit = async (videoId: string) => {
    const trimmed = editRowTitle.trim();
    if (!trimmed) return;
    setSavingId(videoId);
    try {
      const res = await fetch(`/api/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmed,
          category: editRowCategory,
          published: editRowPublished,
        }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) => prev.map((v) => (v.id === videoId ? data.video! : v)));
        setEditingRowId(null);
        setSavedNotice(data.video.title);
      }
    } finally {
      setSavingId(null);
    }
  };

  const updateChapterTitle = (chapterId: string, title: string) => {
    setDraftChapters((prev) =>
      prev.map((ch) => (ch.id === chapterId ? { ...ch, title } : ch))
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

  const saveChapterEdits = async () => {
    if (!selectedVideo) return;
    setSavingId(selectedVideo.id);
    setSavedNotice(null);
    try {
      const res = await fetch(`/api/videos/${selectedVideo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapters: draftChapters }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === selectedVideo.id ? data.video! : v))
        );
        setSavedNotice(selectedVideo.title);
      }
    } finally {
      setSavingId(null);
    }
  };

  const savePracticeRatings = async () => {
    if (!selectedPractice) return;
    setSavingId(selectedPractice.id);
    setSavedNotice(null);
    try {
      const chapterRatings = selectedPractice.chapterRatings.map((cr) => ({
        chapterId: cr.chapterId,
        rating: draftRatings[cr.chapterId] ?? cr.rating,
      }));
      const res = await fetch(`/api/practice/${selectedPractice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminNote: adminNote.trim(),
          chapterRatings,
        }),
      });
      const data = (await res.json()) as { submission?: PracticeSubmission };
      if (res.ok && data.submission) {
        setSubmissions((prev) =>
          prev.map((s) => (s.id === selectedPractice.id ? data.submission! : s))
        );
        setSavedNotice(selectedPractice.learnerName);
      }
    } finally {
      setSavingId(null);
    }
  };

  const deletePractice = async (id: string) => {
    const res = await fetch(`/api/practice/${id}`, { method: "DELETE" });
    if (res.ok) {
      setConfirmDeletePracticeId(null);
      setSubmissions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        if (selectedPracticeId === id) {
          setSelectedPracticeId(next[0]?.id || "");
        }
        return next;
      });
    }
  };

  const savePracticeRowNote = async (subId: string) => {
    setSavingId(subId);
    try {
      const res = await fetch(`/api/practice/${subId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminNote: editPracticeNote.trim() }),
      });
      const data = (await res.json()) as { submission?: PracticeSubmission };
      if (res.ok && data.submission) {
        setSubmissions((prev) =>
          prev.map((s) => (s.id === subId ? data.submission! : s))
        );
        setEditingPracticeRowId(null);
        setSavedNotice(data.submission.learnerName);
      }
    } finally {
      setSavingId(null);
    }
  };

  const filteredPracticeHistory = submissions.filter((s) => {
    const q = practiceQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.learnerName.toLowerCase().includes(q) ||
      s.videoTitle.toLowerCase().includes(q) ||
      s.overallRating.toLowerCase().includes(q)
    );
  });

  const publishedCount = videos.filter((v) => v.published).length;
  const filteredHistory = videos.filter((v) => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      v.title.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q) ||
      v.fileName.toLowerCase().includes(q)
    );
  });

  const formatUploadDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso));
    } catch {
      return "";
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Compact Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ActionTooltip label={`${videos.length} uploaded therapy videos`}>
            <Badge variant="secondary" className="tabular-nums">
              <Film className="h-3 w-3 text-indigo-600" />
              {videos.length}
            </Badge>
          </ActionTooltip>
          <ActionTooltip label={`${publishedCount} live on User View`}>
            <Badge variant="success" className="tabular-nums">
              <Globe className="h-3 w-3" />
              {publishedCount}
            </Badge>
          </ActionTooltip>
          <ActionTooltip label={`${submissions.length} child practice recordings`}>
            <Badge variant="default" className="tabular-nums">
              <UserCheck className="h-3 w-3" />
              {submissions.length}
            </Badge>
          </ActionTooltip>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === "videos" && showBreakpointsWorkspace && (
            <ActionTooltip label="Upload a new therapy video">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowBreakpointsWorkspace(false)}
              >
                <UploadCloud className="h-3.5 w-3.5 text-indigo-600" />
                New Upload
              </Button>
            </ActionTooltip>
          )}

          <div className="relative inline-flex rounded-full border border-slate-200 bg-slate-100 p-1">
            {(
              [
                { id: "videos", label: "Videos", count: videos.length, icon: Film },
                {
                  id: "practice",
                  label: "Practice",
                  count: submissions.length,
                  icon: UserCheck,
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSavedNotice(null);
                  }}
                  className={cn(
                    "relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer sm:text-sm",
                    active ? "text-slate-950" : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-tab-pill"
                      transition={{ type: "spring", stiffness: 450, damping: 34 }}
                      className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm ring-1 ring-slate-200"
                    />
                  )}
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  <span className="rounded-full bg-slate-200/70 px-1.5 text-[10px] tabular-nums">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {savedNotice && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800"
          >
            <span className="flex items-center gap-1.5">
              <Check className="h-4 w-4 text-emerald-600" />
              {savedNotice}
            </span>
            {selectedVideo && (
              <ActionTooltip label="Open on User View">
                <Link href={`/?video=${selectedVideo.id}`}>
                  <Button size="sm" variant="outline">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </ActionTooltip>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait" initial={false}>
        {activeTab === "videos" ? (
          showBreakpointsWorkspace && selectedVideo ? (
            /* Post-Upload 4:8 Split: Preview + Auto-Generated Breakpoints */
            <motion.div
              key="admin-videos-workspace"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start"
            >
              <div className="space-y-4 lg:col-span-4">
                <AdminUploadPanel
                  variant="compact"
                  onUploaded={handleUploaded}
                  onAnalyzingChange={setIsAnalyzingNew}
                />

                <Card className="border-slate-200 bg-white">
                  <CardHeader className="flex flex-row items-center justify-between pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                      <Film className="h-4 w-4 text-indigo-600" />
                      Lessons
                    </CardTitle>
                    <Badge variant="secondary" className="tabular-nums">
                      {videos.length}
                    </Badge>
                  </CardHeader>
                  <CardContent className="p-3 pt-0">
                    <ScrollArea className="max-h-[380px]">
                      <div className="space-y-2 pr-1">
                        {isAnalyzingNew && (
                          <Skeleton className="h-16 w-full rounded-xl" />
                        )}
                        {videos.map((video) => {
                          const isSelected = video.id === selectedVideo.id;
                          return (
                            <button
                              key={video.id}
                              type="button"
                              onClick={() => setSelectedId(video.id)}
                              className={cn(
                                "w-full cursor-pointer rounded-xl border p-3 text-left transition-all",
                                isSelected
                                  ? "border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-200"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-semibold text-slate-950 sm:text-sm">
                                  {video.title}
                                </span>
                                <span
                                  className={cn(
                                    "h-2 w-2 shrink-0 rounded-full",
                                    video.published ? "bg-emerald-500" : "bg-slate-300"
                                  )}
                                />
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-[11px] font-semibold text-slate-500 tabular-nums">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {formatTimestamp(video.duration)}
                                </span>
                                <span>· {video.chapters.length} steps</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>

              <Card className="border-slate-200 bg-white lg:col-span-8">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <Layers className="h-4 w-4 shrink-0 text-indigo-600" />
                    <CardTitle className="truncate text-sm font-semibold sm:text-base">
                      {selectedVideo.title}
                    </CardTitle>
                    <Badge
                      variant={selectedVideo.published ? "success" : "outline"}
                      className="shrink-0 text-[10px]"
                    >
                      {selectedVideo.published ? "Live" : "Off"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <ActionTooltip label={showPreview ? "Hide preview" : "Preview video"}>
                      <Button
                        type="button"
                        variant={showPreview ? "secondary" : "ghost"}
                        size="icon"
                        aria-label="Preview video"
                        onClick={() => setShowPreview((p) => !p)}
                      >
                        <Play className="h-3.5 w-3.5" />
                      </Button>
                    </ActionTooltip>
                    <ActionTooltip label="Open on User View">
                      <Link href={`/?video=${selectedVideo.id}`}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Open on User View"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </ActionTooltip>
                    <ActionTooltip label={selectedVideo.published ? "Hide from users" : "Publish to users"}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={selectedVideo.published ? "Hide" : "Publish"}
                        disabled={savingId === selectedVideo.id}
                        onClick={() => togglePublish(selectedVideo)}
                      >
                        {selectedVideo.published ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </ActionTooltip>
                    <ActionTooltip label="Re-analyze chapters">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Re-analyze"
                        disabled={reanalyzingId === selectedVideo.id}
                        onClick={() => handleReanalyze(selectedVideo)}
                      >
                        <RefreshCw
                          className={cn(
                            "h-3.5 w-3.5",
                            reanalyzingId === selectedVideo.id && "animate-spin"
                          )}
                        />
                      </Button>
                    </ActionTooltip>
                    <ActionTooltip label="Delete video">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Delete"
                        onClick={() => handleDelete(selectedVideo)}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </ActionTooltip>
                    <ActionTooltip label="Save chapter changes">
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingId === selectedVideo.id}
                        onClick={saveChapterEdits}
                        className="ml-1"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save
                      </Button>
                    </ActionTooltip>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 p-4">
                  <AnimatePresence initial={false}>
                    {showPreview && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950"
                      >
                        <video
                          key={selectedVideo.id}
                          src={`/api/videos/${selectedVideo.id}/stream`}
                          poster={selectedVideo.posterDataUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="aspect-video max-h-[300px] w-full object-contain"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {reanalyzingId === selectedVideo.id ? (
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
                            <div className="flex items-center gap-2">
                              <Badge variant="default" className="tabular-nums">
                                {String(chapter.index).padStart(2, "0")}
                              </Badge>
                              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                                {formatTimestamp(chapter.startTime)} –{" "}
                                {formatTimestamp(chapter.endTime)}
                              </span>
                            </div>
                            <ActionTooltip label="Add breakpoint">
                              <button
                                type="button"
                                onClick={() => addBreakpoint(chapter)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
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
                                <Flag className="h-3 w-3 text-indigo-600" />
                                <span className="tabular-nums text-indigo-600">
                                  {formatTimestamp(bp.timestamp)}
                                </span>
                                <span className="max-w-[120px] truncate">{bp.label}</span>
                                {chapter.breakpoints.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeBreakpoint(chapter.id, bp.id)}
                                    className="text-slate-400 hover:text-red-600 cursor-pointer"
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
            </motion.div>
          ) : (
            /* Initial Centered Hero Upload Section (Breakpoints hidden until upload/selection) */
            <motion.div
              key="admin-hero-upload"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="flex min-h-[52vh] items-center justify-center py-4"
            >
              <div className="w-full max-w-2xl">
                <AdminUploadPanel
                  variant="hero"
                  onUploaded={handleUploaded}
                  onAnalyzingChange={setIsAnalyzingNew}
                />
              </div>
            </motion.div>
          )
        ) : (
          /* Practice Reviews Workspace: Left = Review Video Only, Right = Controls & Ratings (Equal Height) */
          <motion.div
            key="admin-practice-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="flex flex-col gap-5 lg:flex-row lg:items-stretch"
          >
            {/* Left Column (55%): ONLY Review Video Section */}
            <div className="w-full lg:w-[55%]">
              <Card className="flex h-full flex-col overflow-hidden border-slate-200 bg-white">
                <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-200 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Video className="h-4 w-4 shrink-0 text-indigo-600" />
                    <CardTitle className="truncate text-sm font-semibold">
                      {selectedPractice
                        ? `${selectedPractice.learnerName} · ${selectedPractice.videoTitle}`
                        : "Review Video"}
                    </CardTitle>
                  </div>
                  {selectedPractice && (
                    <Badge
                      variant={selectedPractice.reviewedByAdmin ? "success" : "outline"}
                      className="shrink-0 text-[10px]"
                    >
                      {selectedPractice.reviewedByAdmin ? "Reviewed" : "Auto"}
                    </Badge>
                  )}
                </CardHeader>

                <CardContent className="flex flex-1 items-center justify-center bg-slate-950 p-0">
                  {!selectedPractice ? (
                    <div className="flex aspect-video w-full flex-col items-center justify-center bg-slate-50 text-slate-400">
                      <Video className="h-8 w-8" />
                    </div>
                  ) : (
                    <video
                      key={selectedPractice.id}
                      src={`/api/practice/${selectedPractice.id}/stream`}
                      poster={selectedPractice.posterDataUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="aspect-video w-full object-contain"
                    />
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right Column (45%): Minimal Ratings & Note (Exact Same Height) */}
            <div className="w-full lg:relative lg:w-[45%]">
              <Card className="flex h-full flex-col overflow-hidden border-slate-200 bg-white lg:absolute lg:inset-0">
                <CardHeader className="flex shrink-0 flex-row items-center justify-between gap-2 border-b border-slate-200 py-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <UserCheck className="h-4 w-4 shrink-0 text-indigo-600" />
                    {submissions.length > 1 ? (
                      <select
                        value={selectedPractice?.id || ""}
                        onChange={(e) => setSelectedPracticeId(e.target.value)}
                        aria-label="Select practice recording"
                        className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        {submissions.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.learnerName} · {sub.overallRating}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <CardTitle className="truncate text-sm font-semibold">
                        {selectedPractice ? selectedPractice.learnerName : "Review"}
                      </CardTitle>
                    )}
                  </div>

                  {selectedPractice && (
                    <div className="flex shrink-0 items-center gap-1">
                      <ActionTooltip label="Delete recording">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Delete recording"
                          onClick={() => deletePractice(selectedPractice.id)}
                          className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </ActionTooltip>
                      <ActionTooltip label="Save ratings & note">
                        <Button
                          type="button"
                          size="sm"
                          disabled={savingId === selectedPractice.id}
                          onClick={savePracticeRatings}
                          className="h-8"
                        >
                          <Save className="h-3.5 w-3.5" />
                          Save
                        </Button>
                      </ActionTooltip>
                    </div>
                  )}
                </CardHeader>

                {!selectedPractice ? (
                  <CardContent className="flex flex-1 items-center justify-center p-8 text-slate-400">
                    <UserCheck className="h-7 w-7" />
                  </CardContent>
                ) : (
                  <>
                    {/* Minimal Single Overall Rating Strip */}
                    <div className="shrink-0 border-b border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
                      <div className="flex items-center gap-3">
                        <span className="text-lg leading-none">
                          {getRatingEmoji(selectedPractice.overallRating)}
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                          <div
                            style={{
                              width: `${Math.max(10, Math.min(100, selectedPractice.overallScore))}%`,
                            }}
                            className={cn(
                              "h-full rounded-full",
                              getRatingBarClasses(selectedPractice.overallRating)
                            )}
                          />
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase",
                            getRatingBadgeClasses(selectedPractice.overallRating)
                          )}
                        >
                          {selectedPractice.overallRating}
                        </span>
                      </div>
                    </div>

                    {/* Minimal Compact Step Rating Rows */}
                    <ScrollArea className="max-h-[320px] min-h-0 flex-1 lg:max-h-none">
                      <div className="divide-y divide-slate-100 px-3.5">
                        {selectedPractice.chapterRatings.map((cr) => {
                          const activeRating =
                            draftRatings[cr.chapterId] ?? cr.rating;
                          return (
                            <div
                              key={cr.chapterId}
                              className="flex items-center justify-between gap-2 py-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-semibold text-slate-700 tabular-nums">
                                  {String(cr.chapterIndex).padStart(2, "0")}
                                </span>
                                <span className="truncate text-xs font-semibold text-slate-900">
                                  {cr.chapterTitle}
                                </span>
                              </div>

                              <div className="flex shrink-0 items-center gap-1">
                                {RATING_TIERS.map((tier) => (
                                  <ActionTooltip key={tier} label={tier.toUpperCase()}>
                                    <button
                                      type="button"
                                      aria-label={`${cr.chapterTitle}: ${tier}`}
                                      onClick={() =>
                                        setDraftRatings((prev) => ({
                                          ...prev,
                                          [cr.chapterId]: tier,
                                        }))
                                      }
                                      className={cn(
                                        "flex h-7 w-7 items-center justify-center rounded-lg border text-sm transition cursor-pointer",
                                        activeRating === tier
                                          ? getRatingBadgeClasses(tier)
                                          : "border-slate-200 bg-white opacity-55 hover:opacity-100"
                                      )}
                                    >
                                      {getRatingEmoji(tier)}
                                    </button>
                                  </ActionTooltip>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </ScrollArea>

                    {/* Bottom Note */}
                    <div className="shrink-0 border-t border-slate-200 bg-white p-3">
                      <div className="relative">
                        <MessageSquare className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <Input
                          value={adminNote}
                          onChange={(e) => setAdminNote(e.target.value)}
                          placeholder="Note..."
                          aria-label="Therapist note"
                          className="h-9 pl-8 text-xs font-semibold"
                        />
                      </div>
                    </div>
                  </>
                )}
              </Card>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* History CRUD Table Section (Contextual: Uploaded Therapies vs Practice Submissions) */}
      {activeTab === "videos" ? (
        <section aria-labelledby="uploaded-therapies-history">
        <Card className="overflow-hidden border-slate-200 bg-white">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-600" />
              <CardTitle
                id="uploaded-therapies-history"
                className="text-sm font-semibold sm:text-base"
              >
                Uploaded Therapies History
              </CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {videos.length}
              </Badge>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-52">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="Filter..."
                  aria-label="Filter uploaded therapies"
                  className="h-8 pl-8 text-xs font-semibold"
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setActiveTab("videos");
                  setShowBreakpointsWorkspace(false);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Upload
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                <History className="h-6 w-6" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-3">Video</th>
                      <th className="px-3 py-3">Category</th>
                      <th className="px-3 py-3">Uploaded</th>
                      <th className="px-3 py-3">Media</th>
                      <th className="px-3 py-3">Steps</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredHistory.map((video) => {
                      const isEditing = editingRowId === video.id;
                      const isConfirmingDelete = confirmDeleteId === video.id;

                      return (
                        <tr
                          key={`hist-${video.id}`}
                          className={cn(
                            "transition-colors hover:bg-slate-50/70",
                            video.id === selectedVideo?.id &&
                              showBreakpointsWorkspace &&
                              "bg-indigo-50/30"
                          )}
                        >
                          {/* Video Thumbnail & Title */}
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {video.posterDataUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={video.posterDataUrl}
                                  alt={video.title}
                                  className="h-10 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                                  <Film className="h-4 w-4" />
                                </div>
                              )}

                              {isEditing ? (
                                <Input
                                  value={editRowTitle}
                                  onChange={(e) => setEditRowTitle(e.target.value)}
                                  aria-label="Edit title"
                                  className="h-8 min-w-[160px] text-xs font-semibold"
                                />
                              ) : (
                                <span className="max-w-[200px] truncate font-semibold text-slate-950">
                                  {video.title}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Category */}
                          <td className="px-3 py-3">
                            {isEditing ? (
                              <select
                                value={editRowCategory}
                                onChange={(e) => setEditRowCategory(e.target.value)}
                                aria-label="Edit category"
                                className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-950"
                              >
                                {HISTORY_CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <Badge variant="secondary" className="text-[10px]">
                                {video.category}
                              </Badge>
                            )}
                          </td>

                          {/* Uploaded Timestamp */}
                          <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-500 tabular-nums">
                            {formatUploadDate(video.createdAt)}
                          </td>

                          {/* Duration & File Size */}
                          <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-600 tabular-nums">
                            {formatTimestamp(video.duration)} ·{" "}
                            {formatBytes(video.fileSize)}
                          </td>

                          {/* Chapters & Breakpoints */}
                          <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-700 tabular-nums">
                            <span className="inline-flex items-center gap-1 mr-2">
                              <Layers className="h-3 w-3 text-indigo-600" />
                              {video.chapters.length}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Flag className="h-3 w-3 text-indigo-600" />
                              {video.analysis.totalBreakpoints}
                            </span>
                          </td>

                          {/* Published Status */}
                          <td className="px-3 py-3">
                            {isEditing ? (
                              <button
                                type="button"
                                onClick={() => setEditRowPublished((p) => !p)}
                                className={cn(
                                  "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase cursor-pointer",
                                  editRowPublished
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                    : "border-slate-300 bg-slate-100 text-slate-600"
                                )}
                              >
                                {editRowPublished ? "Live" : "Off"}
                              </button>
                            ) : (
                              <ActionTooltip
                                label={
                                  video.published ? "Click to hide" : "Click to publish"
                                }
                              >
                                <button
                                  type="button"
                                  onClick={() => togglePublish(video)}
                                  disabled={savingId === video.id}
                                  className="cursor-pointer"
                                >
                                  <Badge
                                    variant={video.published ? "success" : "outline"}
                                    className="text-[10px]"
                                  >
                                    {video.published ? "Live" : "Off"}
                                  </Badge>
                                </button>
                              </ActionTooltip>
                            )}
                          </td>

                          {/* CRUD Actions */}
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              {isEditing ? (
                                <>
                                  <ActionTooltip label="Save changes">
                                    <Button
                                      type="button"
                                      variant="default"
                                      size="icon"
                                      aria-label="Save row"
                                      disabled={savingId === video.id}
                                      onClick={() => saveRowEdit(video.id)}
                                      className="h-7 w-7"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Cancel edit">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Cancel edit"
                                      onClick={() => setEditingRowId(null)}
                                      className="h-7 w-7"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                </>
                              ) : isConfirmingDelete ? (
                                <>
                                  <ActionTooltip label="Confirm delete">
                                    <Button
                                      type="button"
                                      variant="destructive"
                                      size="icon"
                                      aria-label="Confirm delete"
                                      onClick={() => handleDelete(video)}
                                      className="h-7 w-7"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Cancel delete">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Cancel delete"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="h-7 w-7"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                </>
                              ) : (
                                <>
                                  <ActionTooltip label="Preview & edit breakpoints">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Inspect breakpoints & preview"
                                      onClick={() => {
                                        setActiveTab("videos");
                                        justUploadedIdRef.current = video.id;
                                        setSelectedId(video.id);
                                        setShowPreview(true);
                                        setShowBreakpointsWorkspace(true);
                                        window.scrollTo({ top: 0, behavior: "smooth" });
                                      }}
                                      className="h-7 w-7"
                                    >
                                      <Play className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Edit row">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Edit row"
                                      onClick={() => startRowEdit(video)}
                                      className="h-7 w-7"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Open on User View">
                                    <Link href={`/?video=${video.id}`}>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Open on User View"
                                        className="h-7 w-7"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                      </Button>
                                    </Link>
                                  </ActionTooltip>
                                  <ActionTooltip label="Re-analyze chapters">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Re-analyze"
                                      disabled={reanalyzingId === video.id}
                                      onClick={() => handleReanalyze(video)}
                                      className="h-7 w-7"
                                    >
                                      <RefreshCw
                                        className={cn(
                                          "h-3.5 w-3.5",
                                          reanalyzingId === video.id && "animate-spin"
                                        )}
                                      />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Delete video">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Delete"
                                      onClick={() => {
                                        setEditingRowId(null);
                                        setConfirmDeleteId(video.id);
                                      }}
                                      className="h-7 w-7 text-red-600 hover:bg-red-50 hover:text-red-700"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
      ) : (
        <section aria-labelledby="practice-submissions-history">
          <Card className="overflow-hidden border-slate-200 bg-white">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-indigo-600" />
                <CardTitle
                  id="practice-submissions-history"
                  className="text-sm font-semibold sm:text-base"
                >
                  Practice Submissions History
                </CardTitle>
                <Badge variant="secondary" className="tabular-nums">
                  {submissions.length}
                </Badge>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={practiceQuery}
                  onChange={(e) => setPracticeQuery(e.target.value)}
                  placeholder="Filter..."
                  aria-label="Filter practice submissions"
                  className="h-8 pl-8 text-xs font-semibold"
                />
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredPracticeHistory.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                  <History className="h-6 w-6" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-3">Learner</th>
                        <th className="px-3 py-3">Lesson</th>
                        <th className="px-3 py-3">Submitted</th>
                        <th className="px-3 py-3">Media</th>
                        <th className="px-3 py-3">Rating</th>
                        <th className="px-3 py-3">Note</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredPracticeHistory.map((sub) => {
                        const isEditing = editingPracticeRowId === sub.id;
                        const isConfirming = confirmDeletePracticeId === sub.id;

                        return (
                          <tr
                            key={`ph-${sub.id}`}
                            className={cn(
                              "transition-colors hover:bg-slate-50/70",
                              sub.id === selectedPractice?.id && "bg-indigo-50/30"
                            )}
                          >
                            <td className="px-4 py-3 font-semibold text-slate-950">
                              {sub.learnerName}
                            </td>
                            <td className="max-w-[180px] truncate px-3 py-3 font-semibold text-slate-700">
                              {sub.videoTitle}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-500 tabular-nums">
                              {formatUploadDate(sub.createdAt)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-600 tabular-nums">
                              {formatTimestamp(sub.duration)} ·{" "}
                              {formatBytes(sub.fileSize)}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                                  getRatingBadgeClasses(sub.overallRating)
                                )}
                              >
                                {getRatingEmoji(sub.overallRating)}{" "}
                                {sub.overallRating}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              {isEditing ? (
                                <Input
                                  value={editPracticeNote}
                                  onChange={(e) =>
                                    setEditPracticeNote(e.target.value)
                                  }
                                  aria-label="Edit therapist note"
                                  className="h-8 min-w-[160px] text-xs font-semibold"
                                />
                              ) : (
                                <span className="block max-w-[180px] truncate font-medium text-slate-500">
                                  {sub.adminNote || "—"}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                {isEditing ? (
                                  <>
                                    <ActionTooltip label="Save note">
                                      <Button
                                        type="button"
                                        variant="default"
                                        size="icon"
                                        aria-label="Save note"
                                        disabled={savingId === sub.id}
                                        onClick={() => savePracticeRowNote(sub.id)}
                                        className="h-7 w-7"
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                      </Button>
                                    </ActionTooltip>
                                    <ActionTooltip label="Cancel">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Cancel"
                                        onClick={() => setEditingPracticeRowId(null)}
                                        className="h-7 w-7"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </Button>
                                    </ActionTooltip>
                                  </>
                                ) : isConfirming ? (
                                  <>
                                    <ActionTooltip label="Confirm delete">
                                      <Button
                                        type="button"
                                        variant="destructive"
                                        size="icon"
                                        aria-label="Confirm delete"
                                        onClick={() => deletePractice(sub.id)}
                                        className="h-7 w-7"
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                      </Button>
                                    </ActionTooltip>
                                    <ActionTooltip label="Cancel delete">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Cancel delete"
                                        onClick={() =>
                                          setConfirmDeletePracticeId(null)
                                        }
                                        className="h-7 w-7"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </Button>
                                    </ActionTooltip>
                                  </>
                                ) : (
                                  <>
                                    <ActionTooltip label="Review & play">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Review & play"
                                        onClick={() => {
                                          setSelectedPracticeId(sub.id);
                                          window.scrollTo({
                                            top: 0,
                                            behavior: "smooth",
                                          });
                                        }}
                                        className="h-7 w-7"
                                      >
                                        <Play className="h-3.5 w-3.5" />
                                      </Button>
                                    </ActionTooltip>
                                    <ActionTooltip label="Edit note">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Edit note"
                                        onClick={() => {
                                          setEditingPracticeRowId(sub.id);
                                          setEditPracticeNote(sub.adminNote || "");
                                          setConfirmDeletePracticeId(null);
                                        }}
                                        className="h-7 w-7"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                    </ActionTooltip>
                                    <ActionTooltip label="Delete recording">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Delete"
                                        onClick={() => {
                                          setEditingPracticeRowId(null);
                                          setConfirmDeletePracticeId(sub.id);
                                        }}
                                        className="h-7 w-7 text-red-600 hover:bg-red-50 hover:text-red-700"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </ActionTooltip>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}
