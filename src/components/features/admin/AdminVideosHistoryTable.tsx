"use client";

import * as React from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  ExternalLink,
  Film,
  Flag,
  HelpCircle,
  History,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableEmptyRow } from "@/components/ui/empty-state";
import { TableSkeletonRows } from "@/components/ui/loaders";
import { ActionTooltip } from "@/components/ui/tooltip";
import type { VideoRecord } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import {
  formatBytes,
  formatDateTimeShort,
  formatTimestamp,
} from "@/shared/utils/format";

interface AdminVideosHistoryTableProps {
  videos: VideoRecord[];
  totalCount?: number;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  savingId: string | null;
  reanalyzingId: string | null;
  onScheduleVideo: (videoId: string) => void;
  onTogglePublish: (video: VideoRecord) => void;
  onReanalyze: (video: VideoRecord) => void;
  onDelete: (video: VideoRecord) => Promise<void>;
}

export function AdminVideosHistoryTable({
  videos,
  totalCount,
  hasActiveFilters = false,
  onClearFilters,
  savingId,
  reanalyzingId,
  onScheduleVideo,
  onTogglePublish,
  onReanalyze,
  onDelete,
}: AdminVideosHistoryTableProps) {
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );

  const handleConfirmDelete = async (video: VideoRecord) => {
    await onDelete(video);
    setConfirmDeleteId(null);
  };

  return (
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
              {totalCount !== undefined && totalCount !== videos.length
                ? `${videos.length} / ${totalCount}`
                : videos.length}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0">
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
                {videos.length === 0 ? (
                  <TableEmptyRow
                    colSpan={7}
                    icon={History}
                    title="No data found"
                    description={
                      hasActiveFilters
                        ? "No therapy videos match the active filters."
                        : "No therapy videos have been uploaded yet."
                    }
                    action={
                      hasActiveFilters && onClearFilters ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={onClearFilters}
                        >
                          Clear filters
                        </Button>
                      ) : (
                        <Link href="/admin/therapies/new" prefetch>
                          <Button type="button" size="sm">
                            <Plus className="h-3.5 w-3.5" />
                            Add a Therapy
                          </Button>
                        </Link>
                      )
                    }
                  />
                ) : (
                  videos.map((video) => {
                    const isConfirmingDelete = confirmDeleteId === video.id;
                    const faqCount = video.faqs?.length ?? 0;

                    return (
                      <tr
                        key={`hist-${video.id}`}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3">
                          <Link
                            href={`/admin/therapies/${video.id}`}
                            prefetch
                            className="group flex items-center gap-3"
                          >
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

                            <span className="max-w-[220px] truncate font-semibold text-slate-950 transition-colors group-hover:text-indigo-600">
                              {video.title}
                            </span>
                          </Link>
                        </td>

                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary" className="text-[10px]">
                              {video.category}
                            </Badge>
                            <Badge
                              variant="outline"
                              className="text-[10px] capitalize"
                            >
                              {video.subscriptionType ?? "basic"}
                            </Badge>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-500 tabular-nums">
                          {formatDateTimeShort(video.createdAt)}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-600 tabular-nums">
                          {formatTimestamp(video.duration)} ·{" "}
                          {formatBytes(video.fileSize)}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-700 tabular-nums">
                          <div className="inline-flex items-center gap-2.5">
                            <ActionTooltip
                              label={`${video.chapters.length} ${video.chapters.length === 1 ? "chapter step" : "chapter steps"}`}
                            >
                              <span
                                tabIndex={0}
                                aria-label={`${video.chapters.length} chapter steps`}
                                className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-slate-100"
                              >
                                <Layers className="h-3.5 w-3.5 text-indigo-600" />
                                {video.chapters.length}
                              </span>
                            </ActionTooltip>

                            <ActionTooltip
                              label={`${video.analysis.totalBreakpoints} ${video.analysis.totalBreakpoints === 1 ? "breakpoint cue" : "breakpoint cues"}`}
                            >
                              <span
                                tabIndex={0}
                                aria-label={`${video.analysis.totalBreakpoints} breakpoint cues`}
                                className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-slate-100"
                              >
                                <Flag className="h-3.5 w-3.5 text-indigo-600" />
                                {video.analysis.totalBreakpoints}
                              </span>
                            </ActionTooltip>

                            <ActionTooltip
                              label={`${faqCount} ${faqCount === 1 ? "AI Support FAQ" : "AI Support FAQs"}`}
                            >
                              <span
                                tabIndex={0}
                                aria-label={`${faqCount} AI Support FAQs`}
                                className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-slate-100"
                              >
                                <HelpCircle className="h-3.5 w-3.5 text-emerald-600" />
                                {faqCount}
                              </span>
                            </ActionTooltip>
                          </div>
                        </td>

                        <td className="px-3 py-3">
                          <ActionTooltip
                            label={
                              video.published
                                ? "Click to hide"
                                : "Click to publish"
                            }
                          >
                            <button
                              type="button"
                              onClick={() => onTogglePublish(video)}
                              disabled={savingId === video.id}
                              className="cursor-pointer"
                            >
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
                                    ? "Scheduled"
                                    : "Draft"}
                              </Badge>
                            </button>
                          </ActionTooltip>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            {isConfirmingDelete ? (
                              <>
                                <ActionTooltip label="Confirm delete">
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    size="icon"
                                    aria-label="Confirm delete"
                                    onClick={() =>
                                      void handleConfirmDelete(video)
                                    }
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
                                <ActionTooltip label="Edit therapy, preview & breakpoints">
                                  <Link
                                    href={`/admin/therapies/${video.id}`}
                                    prefetch
                                  >
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Edit ${video.title}`}
                                      className="h-7 w-7 text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                  </Link>
                                </ActionTooltip>
                                <ActionTooltip label="Schedule publish on calendar">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Schedule publish"
                                    onClick={() => onScheduleVideo(video.id)}
                                    className="h-7 w-7 text-indigo-600 hover:bg-indigo-50"
                                  >
                                    <Calendar className="h-3.5 w-3.5" />
                                  </Button>
                                </ActionTooltip>
                                <ActionTooltip label="Open on User View">
                                  <Link href={`/?video=${video.id}`} prefetch>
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
                                    onClick={() => onReanalyze(video)}
                                    className="h-7 w-7"
                                  >
                                    <RefreshCw
                                      className={cn(
                                        "h-3.5 w-3.5",
                                        reanalyzingId === video.id &&
                                          "animate-spin"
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
                                    onClick={() => setConfirmDeleteId(video.id)}
                                    className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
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
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

export { TableSkeletonRows };
