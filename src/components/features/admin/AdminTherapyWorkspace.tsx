"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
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
import { AdminUploadPanel } from "@/components/features/admin/AdminUploadPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionTooltip } from "@/components/ui/tooltip";
import type {
  Chapter,
  SubscriptionTier,
  TherapyFaq,
  VideoRecord,
} from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import { formatDateTimeShort, formatTimestamp } from "@/shared/utils/format";

interface AdminTherapyWorkspaceProps {
  videos: VideoRecord[];
  selectedVideo: VideoRecord;
  draftChapters: Chapter[];
  draftFaqs: TherapyFaq[];
  editingFaqId: string | null;
  uploadTierPreset: SubscriptionTier;
  isAnalyzingNew: boolean;
  savingId: string | null;
  reanalyzingId: string | null;
  onSelectVideo: (videoId: string) => void;
  onUploaded: (video: VideoRecord) => void;
  onAnalyzingChange: (analyzing: boolean) => void;
  onTogglePublish: (video: VideoRecord) => void;
  onReanalyze: (video: VideoRecord) => void;
  onDelete: (video: VideoRecord) => void;
  onSaveEdits: (publishNow?: boolean) => void;
  onOpenSchedule: (videoId: string) => void;
  onUpdateChapterTitle: (chapterId: string, title: string) => void;
  onAddBreakpoint: (chapter: Chapter) => void;
  onRemoveBreakpoint: (chapterId: string, bpId: string) => void;
  onUpdateFaqField: (
    faqId: string,
    field: "question" | "answer",
    value: string
  ) => void;
  onSetEditingFaqId: (faqId: string | null) => void;
  onResetDraftFaqs: () => void;
  onAddFaqItem: () => void;
  onSaveSingleFaq: () => void;
  onRemoveFaqItem: (faqId: string) => void;
}

export function AdminTherapyWorkspace({
  videos,
  selectedVideo,
  draftChapters,
  draftFaqs,
  editingFaqId,
  uploadTierPreset,
  isAnalyzingNew,
  savingId,
  reanalyzingId,
  onSelectVideo,
  onUploaded,
  onAnalyzingChange,
  onTogglePublish,
  onReanalyze,
  onDelete,
  onSaveEdits,
  onOpenSchedule,
  onUpdateChapterTitle,
  onAddBreakpoint,
  onRemoveBreakpoint,
  onUpdateFaqField,
  onSetEditingFaqId,
  onResetDraftFaqs,
  onAddFaqItem,
  onSaveSingleFaq,
  onRemoveFaqItem,
}: AdminTherapyWorkspaceProps) {
  const previewVideoRef = React.useRef<HTMLVideoElement | null>(null);

  const seekPreviewVideo = (timestamp: number) => {
    const el = previewVideoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, timestamp);
    el.play().catch(() => undefined);
  };

  return (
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
          defaultSubscriptionType={uploadTierPreset}
          onUploaded={onUploaded}
          onAnalyzingChange={onAnalyzingChange}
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
                      onClick={() => onSelectVideo(video.id)}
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

      <div className="space-y-5 lg:col-span-8">
        <Card className="border-slate-200 bg-white">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
            <div className="flex min-w-0 items-center gap-2">
              <HelpCircle className="h-4 w-4 shrink-0 text-indigo-600" />
              <CardTitle className="truncate text-sm font-semibold sm:text-base">
                {selectedVideo.title}
              </CardTitle>
              <Badge
                variant="secondary"
                className="shrink-0 text-[10px] capitalize"
              >
                {selectedVideo.subscriptionType ?? "basic"}
              </Badge>
              <Badge
                variant={selectedVideo.published ? "success" : "outline"}
                className="shrink-0 text-[10px]"
              >
                {selectedVideo.published
                  ? "Live"
                  : selectedVideo.scheduledPublishAt
                    ? `Scheduled · ${formatDateTimeShort(selectedVideo.scheduledPublishAt)}`
                    : "Draft"}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-1">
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
              <ActionTooltip
                label={
                  selectedVideo.published ? "Hide from users" : "Publish to users"
                }
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={selectedVideo.published ? "Hide" : "Publish"}
                  disabled={savingId === selectedVideo.id}
                  onClick={() => onTogglePublish(selectedVideo)}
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
                  onClick={() => onReanalyze(selectedVideo)}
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
                  onClick={() => onDelete(selectedVideo)}
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </ActionTooltip>
              <ActionTooltip label="Save FAQs and chapters as draft">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={savingId === selectedVideo.id}
                  onClick={() => onSaveEdits()}
                  className="ml-1"
                >
                  {savingId === selectedVideo.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save
                </Button>
              </ActionTooltip>
              <ActionTooltip label="Open calendar to schedule publish">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={savingId === selectedVideo.id}
                  onClick={() => onOpenSchedule(selectedVideo.id)}
                >
                  <Calendar className="h-3.5 w-3.5 text-indigo-600" />
                  Schedule
                </Button>
              </ActionTooltip>
              <ActionTooltip label="Publish therapy & feed FAQs to AI Support">
                <Button
                  type="button"
                  size="sm"
                  disabled={savingId === selectedVideo.id}
                  onClick={() => onSaveEdits(true)}
                >
                  {savingId === selectedVideo.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Globe className="h-3.5 w-3.5" />
                  )}
                  {selectedVideo.published ? "Update Live" : "Publish"}
                </Button>
              </ActionTooltip>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 p-4">
            <div className="space-y-2 py-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Therapy FAQs ({draftFaqs.length})
                </h3>
                <button
                  type="button"
                  onClick={onAddFaqItem}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add FAQ
                </button>
              </div>

              {reanalyzingId === selectedVideo.id ? (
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
                                    onUpdateFaqField(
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
                                    onUpdateFaqField(
                                      faq.id,
                                      "answer",
                                      e.target.value
                                    )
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
                                    disabled={savingId === selectedVideo.id}
                                    onClick={onSaveSingleFaq}
                                    className="cursor-pointer rounded-md p-1.5 text-emerald-600 transition hover:bg-emerald-50 disabled:opacity-50"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                </ActionTooltip>
                                <ActionTooltip label="Cancel edit">
                                  <button
                                    type="button"
                                    aria-label={`Cancel editing FAQ ${faqIdx + 1}`}
                                    onClick={onResetDraftFaqs}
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
                                    onClick={() => onSetEditingFaqId(faq.id)}
                                    className="cursor-pointer rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                </ActionTooltip>
                                <ActionTooltip label="Remove FAQ">
                                  <button
                                    type="button"
                                    aria-label={`Remove FAQ ${faqIdx + 1}`}
                                    onClick={() => onRemoveFaqItem(faq.id)}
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
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-600" />
              <CardTitle className="text-sm font-semibold sm:text-base">
                Video Preview &amp; Chapters / Breakpoints
              </CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {draftChapters.length}
              </Badge>
            </div>

            <ActionTooltip label="Save chapters and breakpoints">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={savingId === selectedVideo.id}
                onClick={() => onSaveEdits()}
              >
                <Save className="h-3.5 w-3.5" />
                Save Chapters
              </Button>
            </ActionTooltip>
          </CardHeader>

          <CardContent className="space-y-4 p-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
              <video
                ref={previewVideoRef}
                key={selectedVideo.id}
                src={`/api/videos/${selectedVideo.id}/stream`}
                poster={selectedVideo.posterDataUrl}
                controls
                playsInline
                preload="metadata"
                className="aspect-video max-h-[320px] w-full object-contain"
              />
            </div>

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
                      <button
                        type="button"
                        onClick={() => seekPreviewVideo(chapter.startTime)}
                        className="flex cursor-pointer items-center gap-2"
                      >
                        <Badge variant="default" className="tabular-nums">
                          {String(chapter.index).padStart(2, "0")}
                        </Badge>
                        <span className="text-xs font-semibold text-slate-500 hover:text-indigo-600 tabular-nums">
                          {formatTimestamp(chapter.startTime)} –{" "}
                          {formatTimestamp(chapter.endTime)}
                        </span>
                      </button>
                      <ActionTooltip label="Add breakpoint">
                        <button
                          type="button"
                          onClick={() => onAddBreakpoint(chapter)}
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
                        onUpdateChapterTitle(chapter.id, e.target.value)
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
                            <span className="text-indigo-600 tabular-nums">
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
                                onRemoveBreakpoint(chapter.id, bp.id)
                              }
                              className="cursor-pointer text-slate-400 hover:text-red-600"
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
      </div>
    </motion.div>
  );
}
