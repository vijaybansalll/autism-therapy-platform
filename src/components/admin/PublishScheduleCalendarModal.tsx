"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { VideoRecord } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PublishScheduleCalendarModalProps {
  open: boolean;
  video: VideoRecord | null;
  allVideos: VideoRecord[];
  saving?: boolean;
  onClose: () => void;
  onConfirmSchedule: (videoId: string, scheduledIso: string) => Promise<void>;
  onClearSchedule: (videoId: string) => Promise<void>;
  onSelectVideo?: (videoId: string) => void;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const TIME_PRESETS = ["09:00", "12:00", "15:00", "18:00"] as const;

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toTimeInputValue(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatTimeShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function formatReadableDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(dt);
}

export function PublishScheduleCalendarModal({
  open,
  video,
  allVideos,
  saving = false,
  onClose,
  onConfirmSchedule,
  onClearSchedule,
  onSelectVideo,
}: PublishScheduleCalendarModalProps) {
  const todayKey = React.useMemo(() => toDateKey(new Date()), []);

  const [viewMonth, setViewMonth] = React.useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateKey, setSelectedDateKey] = React.useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toDateKey(tomorrow);
  });
  const [selectedTime, setSelectedTime] = React.useState<string>("09:00");

  React.useEffect(() => {
    if (!open || !video) return;
    if (video.scheduledPublishAt) {
      const existing = new Date(video.scheduledPublishAt);
      if (!Number.isNaN(existing.getTime())) {
        setViewMonth(new Date(existing.getFullYear(), existing.getMonth(), 1));
        setSelectedDateKey(toDateKey(existing));
        setSelectedTime(toTimeInputValue(existing));
        return;
      }
    }
    const now = new Date();
    setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDateKey(toDateKey(now));
    setSelectedTime("09:00");
  }, [open, video]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const calendarDays = React.useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const startOffset = firstDayOfMonth.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);

    const cells: Array<{
      date: Date;
      key: string;
      inCurrentMonth: boolean;
    }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      );
      cells.push({
        date: d,
        key: toDateKey(d),
        inCurrentMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [viewMonth]);

  // Group all scheduled therapies (and live therapies by createdAt if desired—focus on scheduledPublishAt first!)
  const eventsByDate = React.useMemo(() => {
    const map = new Map<
      string,
      Array<{
        id: string;
        title: string;
        timeLabel: string;
        kind: "scheduled" | "live";
        tier: string;
      }>
    >();

    for (const v of allVideos) {
      if (v.scheduledPublishAt && !v.published) {
        const dt = new Date(v.scheduledPublishAt);
        if (!Number.isNaN(dt.getTime())) {
          const key = toDateKey(dt);
          const list = map.get(key) ?? [];
          list.push({
            id: v.id,
            title: v.title,
            timeLabel: formatTimeShort(v.scheduledPublishAt),
            kind: "scheduled",
            tier: v.subscriptionType ?? "basic",
          });
          map.set(key, list);
        }
      }
    }
    return map;
  }, [allVideos]);

  const selectedDayEvents = eventsByDate.get(selectedDateKey) ?? [];
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(viewMonth);

  const handleSave = async () => {
    if (!video) return;
    const [y, m, d] = selectedDateKey.split("-").map(Number);
    const [hh, mm] = selectedTime.split(":").map(Number);
    const scheduledDate = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0);
    await onConfirmSchedule(video.id, scheduledDate.toISOString());
  };

  return (
    <AnimatePresence>
      {open && video && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-6"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-calendar-title"
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            {/* Top Bar */}
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-white">
                  <Calendar className="h-4 w-4" />
                </div>
                <div>
                  <h2
                    id="schedule-calendar-title"
                    className="text-sm font-semibold tracking-tight text-slate-950 sm:text-base"
                  >
                    Schedule Therapy Publish
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pick a date &amp; time on the calendar. Existing scheduled
                    therapies appear on their dates.
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close calendar"
                onClick={onClose}
                className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {/* Body: Big Month Calendar (Left) + Day Scheduler Sidebar (Right) */}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
              {/* Left: Big 21st.dev-style Monthly Calendar Grid */}
              <div className="flex min-w-0 flex-1 flex-col border-b border-slate-200 lg:border-b-0 lg:border-r lg:overflow-y-auto">
                {/* Month Navigation Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold tracking-tight text-slate-950 sm:text-lg">
                      {monthLabel}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const now = new Date();
                        setViewMonth(
                          new Date(now.getFullYear(), now.getMonth(), 1)
                        );
                        setSelectedDateKey(toDateKey(now));
                      }}
                      className="h-8 rounded-lg px-3 text-xs"
                    >
                      Today
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Previous month"
                      onClick={() =>
                        setViewMonth(
                          (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
                        )
                      }
                      className="h-8 w-8 rounded-lg"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Next month"
                      onClick={() =>
                        setViewMonth(
                          (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)
                        )
                      }
                      className="h-8 w-8 rounded-lg"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70">
                  {WEEKDAYS.map((day) => (
                    <div
                      key={day}
                      className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                {/* Full Month Day Cells */}
                <div className="grid flex-1 grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-200/80">
                  {calendarDays.map((cell) => {
                    const isToday = cell.key === todayKey;
                    const isSelected = cell.key === selectedDateKey;
                    const dayEvents = eventsByDate.get(cell.key) ?? [];

                    return (
                      <div
                        key={cell.key}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedDateKey(cell.key)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            setSelectedDateKey(cell.key);
                          }
                        }}
                        className={cn(
                          "group relative flex min-h-[84px] flex-col gap-1 p-1.5 text-left transition-colors cursor-pointer sm:min-h-[104px] sm:p-2",
                          !cell.inCurrentMonth && "bg-slate-50/60 text-slate-400",
                          cell.inCurrentMonth && "bg-white hover:bg-slate-50/90",
                          isSelected &&
                            "bg-indigo-50/50 ring-2 ring-inset ring-indigo-500"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={cn(
                              "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                              isSelected
                                ? "bg-indigo-600 text-white"
                                : isToday
                                  ? "bg-slate-950 text-white"
                                  : cell.inCurrentMonth
                                    ? "text-slate-800"
                                    : "text-slate-400"
                            )}
                          >
                            {cell.date.getDate()}
                          </span>

                          {dayEvents.length > 0 && (
                            <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 tabular-nums">
                              {dayEvents.length}
                            </span>
                          )}
                        </div>

                        <div className="mt-0.5 space-y-1 overflow-hidden">
                          {dayEvents.slice(0, 2).map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDateKey(cell.key);
                                onSelectVideo?.(ev.id);
                              }}
                              title={`${ev.timeLabel} · ${ev.title}`}
                              className={cn(
                                "flex w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-left text-[10px] font-semibold transition cursor-pointer",
                                ev.id === video.id
                                  ? "border-indigo-400 bg-indigo-600 text-white"
                                  : "border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                              )}
                            >
                              <span className="shrink-0 opacity-80 tabular-nums">
                                {ev.timeLabel}
                              </span>
                              <span className="truncate">{ev.title}</span>
                            </button>
                          ))}
                          {dayEvents.length > 2 && (
                            <span className="block px-1 text-[10px] font-semibold text-slate-500">
                              +{dayEvents.length - 2} more
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Schedule Controls & Selected Day Agenda */}
              <aside className="flex w-full shrink-0 flex-col justify-between gap-5 bg-slate-50/60 p-5 lg:w-88 lg:overflow-y-auto">
                <div className="space-y-5">
                  {/* Target Therapy Summary */}
                  <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Selected Therapy
                      </span>
                      <Badge variant="secondary" className="text-[10px] capitalize">
                        {video.subscriptionType ?? "basic"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                        <Film className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-950">
                          {video.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {video.chapters.length} steps · {video.faqs?.length ?? 0}{" "}
                          FAQs
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Selected Date & Time Picker */}
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Publish Date
                      </span>
                      <p className="text-sm font-semibold text-slate-950">
                        {formatReadableDate(selectedDateKey)}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="schedule-publish-time"
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                      >
                        <Clock className="h-3.5 w-3.5 text-indigo-600" />
                        Publish Time
                      </label>
                      <input
                        id="schedule-publish-time"
                        type="time"
                        value={selectedTime}
                        onChange={(e) => setSelectedTime(e.target.value)}
                        className="flex h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {TIME_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setSelectedTime(preset)}
                          className={cn(
                            "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer tabular-nums",
                            selectedTime === preset
                              ? "border-slate-950 bg-slate-950 text-white"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"
                          )}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      Edited FAQs &amp; steps will publish automatically at this
                      time.
                    </p>
                  </div>

                  {/* Existing Scheduled Therapies on Selected Date */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Scheduled on This Day ({selectedDayEvents.length})
                    </h4>

                    {selectedDayEvents.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 bg-white px-3 py-4 text-center text-xs text-slate-400">
                        No therapies scheduled on this date yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {selectedDayEvents.map((ev) => (
                          <div
                            key={`day-${ev.id}`}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {ev.title}
                              </p>
                              <p className="text-[11px] text-slate-500 capitalize">
                                {ev.timeLabel} · {ev.tier} plan
                              </p>
                            </div>
                            <Badge variant="default" className="shrink-0 text-[10px]">
                              Scheduled
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="w-full rounded-full text-xs sm:text-sm"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    {saving ? "Scheduling…" : "Confirm Schedule"}
                  </Button>

                  {video.scheduledPublishAt && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => onClearSchedule(video.id)}
                      className="w-full rounded-full text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Clear Schedule
                    </Button>
                  )}
                </div>
              </aside>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
