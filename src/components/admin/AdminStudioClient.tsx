"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Check,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Flag,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { AdminUploadPanel } from "@/components/admin/AdminUploadPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Chapter, VideoRecord } from "@/lib/types";
import { cn, formatBytes, formatTimestamp } from "@/lib/utils";

interface AdminStudioClientProps {
  initialVideos: VideoRecord[];
}

export function AdminStudioClient({ initialVideos }: AdminStudioClientProps) {
  const [videos, setVideos] = React.useState<VideoRecord[]>(initialVideos);
  const [selectedId, setSelectedId] = React.useState<string>(
    initialVideos[0]?.id || ""
  );
  const [draftChapters, setDraftChapters] = React.useState<Chapter[]>(
    initialVideos[0]?.chapters || []
  );
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [reanalyzingId, setReanalyzingId] = React.useState<string | null>(null);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);

  const selectedVideo = videos.find((v) => v.id === selectedId) ?? videos[0];

  React.useEffect(() => {
    if (selectedVideo) {
      setDraftChapters(selectedVideo.chapters);
    } else {
      setDraftChapters([]);
    }
  }, [selectedVideo]);

  const handleUploaded = (video: VideoRecord) => {
    setVideos((prev) => [video, ...prev]);
    setSelectedId(video.id);
    setDraftChapters(video.chapters);
    setSavedNotice(`"${video.title}" analyzed into ${video.chapters.length} chapters.`);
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
        setSavedNotice(`Re-analyzed "${video.title}".`);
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
                  label: "Breakpoint",
                  note: `Breakpoint at ${formatTimestamp(mid)}`,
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
        setSavedNotice("Changes saved.");
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
          Admin Studio
        </h1>
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 tabular-nums">
          <Badge variant="secondary">{videos.length} Videos</Badge>
          <Badge variant="default">
            {videos.filter((v) => v.published).length} Published
          </Badge>
        </div>
      </div>

      <AdminUploadPanel onUploaded={handleUploaded} />

      {savedNotice && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-600" />
            {savedNotice}
          </span>
          {selectedVideo && (
            <Link href={`/?video=${selectedVideo.id}`}>
              <Button size="sm" variant="outline">
                Open User View
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
          )}
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Video List */}
        <Card className="border-slate-200 bg-white lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-extrabold">
              <Film className="h-4 w-4 text-indigo-600" />
              Videos ({videos.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {videos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs font-medium text-slate-500">
                No videos yet.
              </div>
            ) : (
              videos.map((video) => {
                const isSelected = video.id === selectedVideo?.id;
                return (
                  <div
                    key={video.id}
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
                        {video.published ? "Live" : "Hidden"}
                      </Badge>
                    </div>

                    <div className="mt-1 flex items-center gap-2 text-[11px] font-bold text-slate-500 tabular-nums">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatTimestamp(video.duration)}
                      </span>
                      <span>· {formatBytes(video.fileSize)}</span>
                      <span>· {video.chapters.length} steps</span>
                    </div>

                    <div
                      className="mt-2.5 flex flex-wrap items-center justify-end gap-1 border-t border-slate-100 pt-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link href={`/?video=${video.id}`}>
                        <Button type="button" variant="ghost" size="sm">
                          <ExternalLink className="h-3.5 w-3.5" />
                          View
                        </Button>
                      </Link>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={savingId === video.id}
                        onClick={() => togglePublish(video)}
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
                        size="sm"
                        disabled={reanalyzingId === video.id}
                        onClick={() => handleReanalyze(video)}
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
                        size="sm"
                        onClick={() => handleDelete(video)}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Minimal Chapter & Breakpoint Editor */}
        <Card className="border-slate-200 bg-white lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-extrabold">
              <Layers className="h-4 w-4 text-indigo-600" />
              {selectedVideo
                ? `Chapters — ${selectedVideo.title}`
                : "Chapter Inspector"}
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
            {!selectedVideo ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs font-medium text-slate-500">
                Select a video to view its chapters.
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
                        Step {String(chapter.index).padStart(2, "0")}
                      </Badge>
                      <span className="text-xs font-bold text-slate-500 tabular-nums">
                        {formatTimestamp(chapter.startTime)} –{" "}
                        {formatTimestamp(chapter.endTime)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => addBreakpoint(chapter)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      Breakpoint
                    </button>
                  </div>

                  <Input
                    value={chapter.title}
                    onChange={(e) => updateChapterTitle(chapter.id, e.target.value)}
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
    </div>
  );
}
