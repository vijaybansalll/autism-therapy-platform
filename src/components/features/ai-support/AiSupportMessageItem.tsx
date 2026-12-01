"use client";

import { motion } from "motion/react";
import { Mic, Volume2 } from "lucide-react";
import {
  formatRatingLabel,
  getRatingBadgeClasses,
  isImproperPracticeCheckpoint,
} from "@/shared/constants/ratings";
import type { ChatMessage } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import { formatTimestamp, stripMarkdownBold } from "@/shared/utils/format";

interface AiSupportMessageItemProps {
  message: ChatMessage;
  showFollowUps: boolean;
  onSeek: (timestamp: number) => void;
  onSelectFollowUp: (prompt: string) => void;
  onSpeak?: (text: string) => void;
}

export function AiSupportMessageItem({
  message: msg,
  showFollowUps,
  onSeek,
  onSelectFollowUp,
  onSpeak,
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
              className="h-20 w-20 rounded-xl border border-slate-200 object-cover"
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
          {isUser && msg.inputMode === "voice" && (
            <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/90">
              <Mic className="h-2.5 w-2.5" />
              Voice
            </span>
          )}
          <div className="whitespace-pre-line">
            {stripMarkdownBold(msg.content)}
          </div>

          {!isUser && msg.practiceAnalysis && (
            <div className="mt-3 space-y-2.5 border-t border-slate-200/80 pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Practice Summary
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                    getRatingBadgeClasses(msg.practiceAnalysis.overallRating)
                  )}
                >
                  {msg.practiceAnalysis.overallScore}% Match ·{" "}
                  {formatRatingLabel(msg.practiceAnalysis.overallRating)}
                </span>
              </div>

              {msg.practiceAnalysis.improvementPoints &&
                msg.practiceAnalysis.improvementPoints.length > 0 && (
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                      How to Improve
                    </p>
                    <ul className="mt-1 space-y-1 text-[11px] leading-snug text-slate-700">
                      {msg.practiceAnalysis.improvementPoints
                        .slice(0, 3)
                        .map((pt, pIdx) => (
                          <li
                            key={`${msg.id}-imp-${pIdx}`}
                            className="flex items-start gap-1.5"
                          >
                            <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-indigo-500" />
                            <span>{pt}</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}

              {(() => {
                const filteredCheckpoints =
                  msg.practiceAnalysis.mismatches.filter(
                    isImproperPracticeCheckpoint
                  );
                const improperCheckpoints =
                  filteredCheckpoints.length > 0
                    ? filteredCheckpoints
                    : msg.practiceAnalysis.overallScore === 0
                      ? msg.practiceAnalysis.mismatches
                      : [];
                if (improperCheckpoints.length === 0) return null;
                return (
                  <div data-snapshot-proof="true" className="space-y-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Mistakes &amp; Proof Snapshots
                    </p>
                    <div className="space-y-2">
                      {improperCheckpoints.slice(0, 4).map((m) => (
                        <div
                          key={m.id}
                          className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="font-semibold text-indigo-700 tabular-nums">
                              {formatTimestamp(m.timestamp)} ·{" "}
                              {m.breakpointLabel ?? m.chapterTitle}
                            </span>
                            <span className="shrink-0 font-semibold text-rose-600 tabular-nums">
                              {Math.round(m.alignmentScore)}% match
                            </span>
                          </div>
                          {m.issue && (
                            <p className="text-[11px] leading-snug text-slate-800">
                              {m.issue}
                            </p>
                          )}
                          {m.missingElements && m.missingElements.length > 0 && (
                            <p className="text-[10px] text-rose-700">
                              Missing: {m.missingElements.slice(0, 3).join(", ")}
                            </p>
                          )}
                          <div
                            className={cn(
                              "grid gap-1.5",
                              m.videoSnapshot ? "grid-cols-2" : "grid-cols-1"
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => onSeek(m.timestamp)}
                              className="group cursor-pointer overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-left"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={m.webcamSnapshot}
                                alt={`Your camera at ${formatTimestamp(m.timestamp)}`}
                                className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                              />
                              <div className="px-1.5 py-1 text-[10px] font-semibold text-slate-600">
                                Your Camera ({formatTimestamp(m.timestamp)})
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
                                  Therapy Video ({formatTimestamp(m.timestamp)})
                                </div>
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {!isUser && (onSpeak || (msg.citations && msg.citations.length > 0)) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2">
              {onSpeak && (
                <button
                  type="button"
                  onClick={() => onSpeak(stripMarkdownBold(msg.content))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Volume2 className="h-3 w-3" />
                  <span>Listen</span>
                </button>
              )}
              {msg.citations?.map((c, idx) => (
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
