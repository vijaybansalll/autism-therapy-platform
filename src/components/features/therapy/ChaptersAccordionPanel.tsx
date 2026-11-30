"use client";

import * as React from "react";
import { motion } from "motion/react";
import { CheckCircle2, Flag, ListVideo, RefreshCw } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ActionTooltip } from "@/components/ui/tooltip";
import { SPRING_GENTLE } from "@/shared/constants/motion";
import { getRatingBadgeClasses, getRatingEmoji } from "@/shared/constants/ratings";
import type { Chapter, ChapterRating } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import { formatTimestamp } from "@/shared/utils/format";

interface ChaptersAccordionPanelProps {
  chapters: Chapter[];
  currentTime: number;
  activeChapterId?: string;
  chapterRatings?: ChapterRating[];
  onSeek: (timestamp: number) => void;
}

export function ChaptersAccordionPanel({
  chapters,
  currentTime,
  activeChapterId,
  chapterRatings,
  onSeek,
}: ChaptersAccordionPanelProps) {
  const [autoSync, setAutoSync] = React.useState(true);
  const [openValue, setOpenValue] = React.useState<string>(
    activeChapterId || chapters[0]?.id || ""
  );

  React.useEffect(() => {
    if (autoSync && activeChapterId) {
      setOpenValue(activeChapterId);
    }
  }, [autoSync, activeChapterId]);

  React.useEffect(() => {
    if (chapters.length > 0 && !chapters.some((c) => c.id === openValue)) {
      setOpenValue(chapters[0].id);
    }
  }, [chapters, openValue]);

  return (
    <div className="surface-card flex h-full min-h-0 flex-col rounded-2xl">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <ListVideo className="h-4 w-4 text-indigo-600" />
          <h2 className="font-display text-sm font-semibold tracking-tight text-slate-950">
            Steps
          </h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
            {chapters.length}
          </span>
        </div>

        <ActionTooltip label="Auto-sync steps with playback">
          <button
            type="button"
            aria-pressed={autoSync}
            onClick={() => setAutoSync((prev) => !prev)}
            className={cn(
              "flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
              autoSync
                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900"
            )}
          >
            <RefreshCw
              className={cn("h-3 w-3", autoSync && "text-indigo-600")}
            />
            Sync
          </button>
        </ActionTooltip>
      </div>

      <ScrollArea className="max-h-[460px] min-h-0 flex-1 p-3 lg:max-h-none">
        <Accordion
          type="single"
          collapsible
          value={openValue}
          onValueChange={(val) => setOpenValue(val)}
          className="space-y-2"
        >
          {chapters.map((chapter) => {
            const isActive = chapter.id === activeChapterId;
            const isCompleted = currentTime > chapter.endTime;
            const span = Math.max(0.5, chapter.endTime - chapter.startTime);
            const chapterProgress = isCompleted
              ? 100
              : isActive
                ? Math.min(
                    100,
                    Math.max(0, ((currentTime - chapter.startTime) / span) * 100)
                  )
                : 0;
            const stepRating = chapterRatings?.find(
              (r) => r.chapterId === chapter.id
            );

            return (
              <motion.div
                key={chapter.id}
                initial={false}
                animate={{ opacity: 1, y: 0 }}
                transition={SPRING_GENTLE}
              >
                <AccordionItem
                  value={chapter.id}
                  className={cn(
                    "overflow-hidden transition-all",
                    isActive
                      ? "border-indigo-300 bg-indigo-50/45 ring-1 ring-indigo-200/90"
                      : "border-slate-200/90 bg-white hover:border-slate-300"
                  )}
                >
                  <AccordionTrigger
                    onClick={() => onSeek(chapter.startTime)}
                    className="px-3 py-2.5 hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/40"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-semibold tabular-nums transition-colors",
                          isActive
                            ? "bg-indigo-600 text-white shadow-2xs"
                            : isCompleted
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-700"
                        )}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          String(chapter.index).padStart(2, "0")
                        )}
                      </span>

                      <div className="min-w-0 flex-1 text-left">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-slate-950 sm:text-sm">
                            {chapter.title}
                          </span>
                          {stepRating && (
                            <ActionTooltip label={`Step rating: ${stepRating.rating}`}>
                              <span
                                className={cn(
                                  "shrink-0 rounded-full border px-1.5 py-0.5 text-[11px] leading-none",
                                  getRatingBadgeClasses(stepRating.rating)
                                )}
                              >
                                {getRatingEmoji(stepRating.rating)}
                              </span>
                            </ActionTooltip>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                          {formatTimestamp(chapter.startTime)} –{" "}
                          {formatTimestamp(chapter.endTime)}
                        </div>
                      </div>
                    </div>
                  </AccordionTrigger>

                  <AccordionContent className="px-3 pb-3">
                    <div className="flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2.5">
                      {chapter.breakpoints.map((bp) => {
                        const bpActive =
                          Math.abs(currentTime - bp.timestamp) <= 2.2;
                        return (
                          <motion.button
                            key={bp.id}
                            type="button"
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => onSeek(bp.timestamp)}
                            className={cn(
                              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                              bpActive
                                ? "border-indigo-500 bg-indigo-600 text-white shadow-2xs"
                                : "border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50"
                            )}
                          >
                            <Flag className="h-3 w-3" />
                            <span className="font-mono tabular-nums">
                              {formatTimestamp(bp.timestamp)}
                            </span>
                            <span>{bp.label}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </AccordionContent>

                  {chapterProgress > 0 && (
                    <div className="h-0.5 w-full bg-slate-200/80">
                      <div
                        style={{ width: `${chapterProgress}%` }}
                        className="h-full bg-indigo-600 transition-[width] duration-200 ease-out"
                      />
                    </div>
                  )}
                </AccordionItem>
              </motion.div>
            );
          })}
        </Accordion>
      </ScrollArea>
    </div>
  );
}
