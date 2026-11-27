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
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableEmptyRow } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { TableSkeletonRows } from "@/components/ui/loaders";
import { ActionTooltip } from "@/components/ui/tooltip";
import { THERAPY_CATEGORIES } from "@/shared/constants/therapy";
import type { VideoRecord } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import {
  formatBytes,
  formatDateTimeShort,
  formatTimestamp,
} from "@/shared/utils/format";

interface AdminVideosHistoryTableProps {
  videos: VideoRecord[];
  selectedVideoId?: string;
  showBreakpointsWorkspace: boolean;
  isAnalyzingNew?: boolean;
  savingId: string | null;
  reanalyzingId: string | null;
  onStartNewUpload: () => void;
  onInspectVideo: (videoId: string) => void;
  onScheduleVideo: (videoId: string) => void;
  onTogglePublish: (video: VideoRecord) => void;
  onReanalyze: (video: VideoRecord) => void;
  onSaveRow: (
    videoId: string,
    patch: { title: string; category: string; published: boolean }
  ) => Promise<boolean>;
  onDelete: (video: VideoRecord) => Promise<void>;
}

export function AdminVideosHistoryTable({
  videos,
  selectedVideoId,
  showBreakpointsWorkspace,
  isAnalyzingNew = false,
  savingId,
  reanalyzingId,
  onStartNewUpload,
  onInspectVideo,
  onScheduleVideo,
  onTogglePublish,
  onReanalyze,
  onSaveRow,
  onDelete,
}: AdminVideosHistoryTableProps) {
  const [historyQuery, setHistoryQuery] = React.useState("");
  const [editingRowId, setEditingRowId] = React.useState<string | null>(null);
  const [editRowTitle, setEditRowTitle] = React.useState("");
  const [editRowCategory, setEditRowCategory] = React.useState("");
  const [editRowPublished, setEditRowPublished] = React.useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );

  const filteredHistory = videos.filter((v) => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      v.title.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q) ||
      v.fileName.toLowerCase().includes(q)
    );
  });

  const startRowEdit = (video: VideoRecord) => {
    setEditingRowId(video.id);
    setEditRowTitle(video.title);
    setEditRowCategory(video.category);
    setEditRowPublished(video.published);
    setConfirmDeleteId(null);
  };

  const handleSaveRow = async (videoId: string) => {
    const trimmed = editRowTitle.trim();
    if (!trimmed) return;
    const ok = await onSaveRow(videoId, {
      title: trimmed,
      category: editRowCategory,
      published: editRowPublished,
    });
    if (ok) {
      setEditingRowId(null);
    }
  };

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
            <Button type="button" size="sm" onClick={onStartNewUpload}>
              <Plus className="h-3.5 w-3.5" />
              Upload
            </Button>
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
                {isAnalyzingNew && <TableSkeletonRows rows={1} columns={7} />}
                {filteredHistory.length === 0 && !isAnalyzingNew ? (
                  <TableEmptyRow
                    colSpan={7}
                    icon={History}
                    title="No data found"
                    description={
                      historyQuery.trim()
                        ? `No therapy videos match "${historyQuery.trim()}".`
                        : "No therapy videos have been uploaded yet."
                    }
                    action={
                      historyQuery.trim() ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setHistoryQuery("")}
                        >
                          Clear filter
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={onStartNewUpload}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Upload Therapy
                        </Button>
                      )
                    }
                  />
                ) : (
                  filteredHistory.map((video) => {
                    const isEditing = editingRowId === video.id;
                    const isConfirmingDelete = confirmDeleteId === video.id;

                    return (
                      <tr
                        key={`hist-${video.id}`}
                        className={cn(
                          "transition-colors hover:bg-slate-50/70",
                          video.id === selectedVideoId &&
                            showBreakpointsWorkspace &&
                            "bg-indigo-50/30"
                        )}
                      >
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

                        <td className="px-3 py-3">
                          {isEditing ? (
                            <select
                              value={editRowCategory}
                              onChange={(e) =>
                                setEditRowCategory(e.target.value)
                              }
                              aria-label="Edit category"
                              className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-950"
                            >
                              {THERAPY_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          ) : (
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
                          )}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-500 tabular-nums">
                          {formatDateTimeShort(video.createdAt)}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-600 tabular-nums">
                          {formatTimestamp(video.duration)} ·{" "}
                          {formatBytes(video.fileSize)}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-700 tabular-nums">
                          <span className="mr-2 inline-flex items-center gap-1">
                            <Layers className="h-3 w-3 text-indigo-600" />
                            {video.chapters.length}
                          </span>
                          <span className="mr-2 inline-flex items-center gap-1">
                            <Flag className="h-3 w-3 text-indigo-600" />
                            {video.analysis.totalBreakpoints}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <HelpCircle className="h-3 w-3 text-emerald-600" />
                            {video.faqs?.length ?? 0}
                          </span>
                        </td>

                        <td className="px-3 py-3">
                          {isEditing ? (
                            <button
                              type="button"
                              onClick={() => setEditRowPublished((p) => !p)}
                              className={cn(
                                "cursor-pointer rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase",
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
                                    video.published ? "success" : "outline"
                                  }
                                  className="text-[10px]"
                                >
                                  {video.published
                                    ? "Live"
                                    : video.scheduledPublishAt
                                      ? "Scheduled"
                                      : "Off"}
                                </Badge>
                              </button>
                            </ActionTooltip>
                          )}
                        </td>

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
                                    onClick={() => void handleSaveRow(video.id)}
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
                                <ActionTooltip label="Preview & edit breakpoints">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Inspect breakpoints & preview"
                                    onClick={() => onInspectVideo(video.id)}
                                    className="h-7 w-7"
                                  >
                                    <Play className="h-3.5 w-3.5" />
                                  </Button>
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
