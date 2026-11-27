"use client";

import { motion } from "motion/react";
import {
  formatRatingLabel,
  getRatingBadgeClasses,
} from "@/shared/constants/ratings";
import type { ChatMessage } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import { formatTimestamp } from "@/shared/utils/format";

interface AiSupportMessageItemProps {
  message: ChatMessage;
  showFollowUps: boolean;
  onSeek: (timestamp: number) => void;
  onSelectFollowUp: (prompt: string) => void;
}

export function AiSupportMessageItem({
  message: msg,
  showFollowUps,
  onSeek,
  onSelectFollowUp,
}: AiSupportMessageItemProps) {
  const isUser = msg.role === "user";

  return (
    <motion.div
      initial={msg.id.startsWith("welcome") ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16 }}
      className={cn("flex flex-col gap-1.5", isUser ? "items-end" : "items-start")}
    >
      {isUser && msg.images && msg.images.length > 0 && (
        <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5">
          {msg.images.map((src, idx) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${msg.id}-img-${idx}`}
              src={src}
              alt={`Uploaded attachment ${idx + 1}`}
              className="h-20 w-20 rounded-xl border border-slate-200 object-cover shadow-xs"
            />
          ))}
        </div>
      )}

      {msg.content && (
        <div
          className={cn(
            "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
            isUser
              ? "rounded-br-sm bg-slate-950 text-white"
              : "rounded-bl-sm border border-slate-200/80 bg-slate-50/80 text-slate-800"
          )}
        >
          <div className="whitespace-pre-line">
            {msg.content.replace(/\*\*/g, "")}
          </div>

          {!isUser && msg.practiceAnalysis && (
            <div className="mt-3 space-y-2.5 border-t border-slate-200/80 pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Practice Analysis
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                    getRatingBadgeClasses(msg.practiceAnalysis.overallRating)
                  )}
                >
                  {msg.practiceAnalysis.overallScore}% ·{" "}
                  {formatRatingLabel(msg.practiceAnalysis.overallRating)}
                </span>
              </div>

              {msg.practiceAnalysis.mismatches.length > 0 && (
                <div className="space-y-2">
                  {msg.practiceAnalysis.mismatches.map((m) => (
                    <div
                      key={m.id}
                      className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSeek(m.timestamp)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 tabular-nums"
                        >
                          {formatTimestamp(m.timestamp)} · Step {m.chapterIndex}
                        </button>
                        <span className="text-[11px] font-semibold text-amber-700 tabular-nums">
                          {m.alignmentScore}% match
                        </span>
                      </div>

                      <p className="text-xs font-medium text-slate-800">
                        {m.issue}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Tip: {m.suggestion}
                      </p>

                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onSeek(m.timestamp)}
                          className="group cursor-pointer overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-left"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.webcamSnapshot}
                            alt={`Webcam practice at ${formatTimestamp(m.timestamp)}`}
                            className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                          />
                          <div className="px-1.5 py-1 text-[10px] font-semibold text-slate-600">
                            Your Practice
                          </div>
                        </button>

                        {m.videoSnapshot && (
                          <button
                            type="button"
                            onClick={() => onSeek(m.timestamp)}
                            className="group cursor-pointer overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-left"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={m.videoSnapshot}
                              alt={`Therapy video at ${formatTimestamp(m.timestamp)}`}
                              className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                            />
                            <div className="px-1.5 py-1 text-[10px] font-semibold text-slate-600">
                              Video ({formatTimestamp(m.timestamp)})
                            </div>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!isUser && msg.citations && msg.citations.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2">
              {msg.citations.map((c, idx) => (
                <button
                  key={`${msg.id}-cite-${idx}`}
                  type="button"
                  onClick={() => onSeek(c.timestamp)}
                  className="inline-flex cursor-pointer items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700 tabular-nums"
                >
                  {formatTimestamp(c.timestamp)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {showFollowUps && msg.followUps && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {msg.followUps.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onSelectFollowUp(q)}
              className="cursor-pointer rounded-full border border-slate-200/90 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </motion.div>
  );
}
