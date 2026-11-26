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
  Layers,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  UserCheck,
  Video,
} from "lucide-react";
import { AdminUploadPanel } from "@/components/admin/AdminUploadPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  RATING_TIERS,
  getRatingBadgeClasses,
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

export function AdminStudioClient({
  initialVideos,
  initialSubmissions = [],
}: AdminStudioClientProps) {
  const [activeTab, setActiveTab] = React.useState<"videos" | "practice">("videos");
  const [videos, setVideos] = React.useState<VideoRecord[]>(initialVideos);
  const [submissions, setSubmissions] =
    React.useState<PracticeSubmission[]>(initialSubmissions);

  const [selectedId, setSelectedId] = React.useState<string>(
    initialVideos[0]?.id || ""
  );
  const [draftChapters, setDraftChapters] = React.useState<Chapter[]>(
    initialVideos[0]?.chapters || []
  );

  const [selectedPracticeId, setSelectedPracticeId] = React.useState<string>(
    initialSubmissions[0]?.id || ""
  );
  const [draftRatings, setDraftRatings] = React.useState<
    Record<string, RatingTier>
  >({});
  const [adminNote, setAdminNote] = React.useState("");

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
    } else {
      setDraftChapters([]);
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
    setVideos((prev) => [video, ...prev]);
    setSelectedId(video.id);
    setDraftChapters(video.chapters);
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
      setVideos((prev) => {
        const next = prev.filter((v) => v.id !== video.id);
        if (selectedId === video.id) {
          setSelectedId(next[0]?.id || "");
        }
        return next;
      });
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
      setSubmissions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        if (selectedPracticeId === id) {
          setSelectedPracticeId(next[0]?.id || "");
        }
        return next;
      });
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header & Minimal Icon-Led Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="tabular-nums">
            <Film className="h-3 w-3 text-indigo-600" />
            {videos.length}
          </Badge>
          <Badge variant="default" className="tabular-nums">
            <UserCheck className="h-3 w-3" />
            {submissions.length}
          </Badge>
        </div>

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
                  "relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold transition-colors cursor-pointer sm:text-sm",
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

      <AnimatePresence>
        {savedNotice && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800"
          >
            <span className="flex items-center gap-1.5">
              <Check className="h-4 w-4 text-emerald-600" />
              {savedNotice}
            </span>
            {selectedVideo && (
              <Link href={`/?video=${selectedVideo.id}`}>
                <Button size="sm" variant="outline" title="Open on User View">
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </Link>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {activeTab === "videos" ? (
          <motion.div
            key="admin-videos-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-5"
          >
            <AdminUploadPanel
              onUploaded={handleUploaded}
              onAnalyzingChange={setIsAnalyzingNew}
            />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <Card className="border-slate-200 bg-white lg:col-span-5">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-extrabold">
                    <Film className="h-4 w-4 text-indigo-600" />
                    Lessons
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {isAnalyzingNew && <Skeleton className="h-20 w-full rounded-xl" />}
                  {videos.length === 0 && !isAnalyzingNew ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 p-6 text-center text-slate-400">
                      <Film className="h-6 w-6" />
                    </div>
                  ) : (
                    videos.map((video, idx) => {
                      const isSelected = video.id === selectedVideo?.id;
                      return (
                        <motion.div
                          key={video.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.03 }}
                          onClick={() => setSelectedId(video.id)}
                          className={cn(
                            "cursor-pointer rounded-xl border p-3 transition-all",
                            isSelected
                              ? "border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-200"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate text-sm font-extrabold text-slate-950">
                              {video.title}
                            </h3>
                            <Badge
                              variant={video.published ? "success" : "outline"}
                              className="shrink-0 text-[10px]"
                            >
                              {video.published ? "Live" : "Off"}
                            </Badge>
                          </div>

                          <div className="mt-1 flex items-center gap-2 text-[11px] font-bold text-slate-500 tabular-nums">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatTimestamp(video.duration)}
                            </span>
                            <span>· {formatBytes(video.fileSize)}</span>
                            <span>· {video.chapters.length}</span>
                          </div>

                          <div
                            className="mt-2 flex items-center justify-end gap-1 border-t border-slate-100 pt-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Link href={`/?video=${video.id}`}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                title="Open on User View"
                                aria-label="Open on User View"
                                className="h-8 w-8"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Button>
                            </Link>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title={video.published ? "Hide" : "Publish"}
                              aria-label={video.published ? "Hide" : "Publish"}
                              disabled={savingId === video.id}
                              onClick={() => togglePublish(video)}
                              className="h-8 w-8"
                            >
                              {video.published ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title="Re-analyze"
                              aria-label="Re-analyze"
                              disabled={reanalyzingId === video.id}
                              onClick={() => handleReanalyze(video)}
                              className="h-8 w-8"
                            >
                              <RefreshCw
                                className={cn(
                                  "h-3.5 w-3.5",
                                  reanalyzingId === video.id && "animate-spin"
                                )}
                              />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title="Delete"
                              aria-label="Delete"
                              onClick={() => handleDelete(video)}
                              className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              <Card className="border-slate-200 bg-white lg:col-span-7">
                <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-extrabold">
                    <Layers className="h-4 w-4 text-indigo-600" />
                    {selectedVideo ? selectedVideo.title : "Chapters"}
                  </CardTitle>
                  {selectedVideo && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingId === selectedVideo.id}
                      onClick={saveChapterEdits}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save
                    </Button>
                  )}
                </CardHeader>

                <CardContent className="space-y-3">
                  {reanalyzingId && reanalyzingId === selectedVideo?.id ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-24 w-full rounded-xl" />
                      ))}
                    </div>
                  ) : !selectedVideo ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 p-8 text-slate-400">
                      <Layers className="h-6 w-6" />
                    </div>
                  ) : (
                    draftChapters.map((chapter) => (
                      <div
                        key={chapter.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="default" className="tabular-nums">
                              {String(chapter.index).padStart(2, "0")}
                            </Badge>
                            <span className="text-xs font-bold text-slate-500 tabular-nums">
                              {formatTimestamp(chapter.startTime)} –{" "}
                              {formatTimestamp(chapter.endTime)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => addBreakpoint(chapter)}
                            title="Add breakpoint"
                            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <Flag className="h-3 w-3" />
                          </button>
                        </div>

                        <Input
                          value={chapter.title}
                          onChange={(e) =>
                            updateChapterTitle(chapter.id, e.target.value)
                          }
                          aria-label={`Step ${chapter.index} title`}
                          className="font-bold"
                        />

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {chapter.breakpoints.map((bp) => (
                            <div
                              key={bp.id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-800"
                            >
                              <Flag className="h-3 w-3 text-indigo-600" />
                              <span className="tabular-nums text-indigo-600">
                                {formatTimestamp(bp.timestamp)}
                              </span>
                              <span>{bp.label}</span>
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
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="admin-practice-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="grid grid-cols-1 gap-5 lg:grid-cols-12"
          >
            <Card className="border-slate-200 bg-white lg:col-span-5">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-extrabold">
                  <Video className="h-4 w-4 text-indigo-600" />
                  Recordings
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {submissions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-6 text-slate-400">
                    <Video className="h-6 w-6" />
                  </div>
                ) : (
                  submissions.map((sub) => {
                    const isSelected = sub.id === selectedPractice?.id;
                    return (
                      <div
                        key={sub.id}
                        onClick={() => setSelectedPracticeId(sub.id)}
                        className={cn(
                          "cursor-pointer rounded-xl border p-3 transition-all",
                          isSelected
                            ? "border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-200"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-extrabold text-slate-950">
                            {sub.learnerName}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase",
                              getRatingBadgeClasses(sub.overallRating)
                            )}
                          >
                            {getRatingEmoji(sub.overallRating)} {sub.overallRating}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] font-bold text-slate-500 tabular-nums">
                          <span className="truncate">{sub.videoTitle}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deletePractice(sub.id);
                            }}
                            title="Delete"
                            aria-label="Delete"
                            className="text-red-600 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
                <CardTitle className="text-sm font-extrabold">
                  {selectedPractice ? selectedPractice.learnerName : "Review"}
                </CardTitle>
                {selectedPractice && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingId === selectedPractice.id}
                    onClick={savePracticeRatings}
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </Button>
                )}
              </CardHeader>

              <CardContent className="space-y-4">
                {!selectedPractice ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-8 text-slate-400">
                    <UserCheck className="h-6 w-6" />
                  </div>
                ) : (
                  <>
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
                      <video
                        key={selectedPractice.id}
                        src={`/api/practice/${selectedPractice.id}/stream`}
                        poster={selectedPractice.posterDataUrl}
                        controls
                        playsInline
                        className="aspect-video w-full object-contain"
                      />
                    </div>

                    <div className="space-y-2">
                      {selectedPractice.chapterRatings.map((cr) => {
                        const activeRating =
                          draftRatings[cr.chapterId] ?? cr.rating;
                        return (
                          <div
                            key={cr.chapterId}
                            className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <Badge variant="secondary" className="tabular-nums">
                                {String(cr.chapterIndex).padStart(2, "0")}
                              </Badge>
                              <span className="truncate text-xs font-extrabold text-slate-950">
                                {cr.chapterTitle}
                              </span>
                            </div>

                            <div className="flex shrink-0 flex-wrap gap-1">
                              {RATING_TIERS.map((tier) => (
                                <button
                                  key={tier}
                                  type="button"
                                  onClick={() =>
                                    setDraftRatings((prev) => ({
                                      ...prev,
                                      [cr.chapterId]: tier,
                                    }))
                                  }
                                  className={cn(
                                    "rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold uppercase transition cursor-pointer",
                                    activeRating === tier
                                      ? getRatingBadgeClasses(tier)
                                      : "border-slate-200 bg-white text-slate-500 hover:text-slate-800"
                                  )}
                                >
                                  {getRatingEmoji(tier)} {tier}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="relative">
                      <MessageSquare className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <Input
                        value={adminNote}
                        onChange={(e) => setAdminNote(e.target.value)}
                        placeholder="Note..."
                        aria-label="Therapist note"
                        className="pl-8"
                      />
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
