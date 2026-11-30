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
          <div className="whitespace-pre-line">
            {msg.content.replace(/\*\*/g, "")}
          </div>

          {!isUser && msg.practiceAnalysis && (
            <div className="mt-3 space-y-2.5 border-t border-slate-200/80 pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Webcam vs Video Comparison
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
                      Key Improvement Points
                    </p>
                    <ul className="mt-1 space-y-1 text-[11px] leading-snug text-slate-700">
                      {msg.practiceAnalysis.improvementPoints.map((pt, pIdx) => (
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

              {msg.practiceAnalysis.mismatches.length > 0 && (
                <div className="space-y-2">
                  {msg.practiceAnalysis.mismatches.map((m) => {
                    const points =
                      m.improvementPoints && m.improvementPoints.length > 0
                        ? m.improvementPoints
                        : [m.suggestion];
                    const scoreColor =
                      m.alignmentScore >= 80
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : m.alignmentScore >= 65
                          ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                          : m.alignmentScore >= 50
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-rose-200 bg-rose-50 text-rose-700";

                    return (
                      <div
                        key={m.id}
                        className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSeek(m.timestamp)}
                            className="inline-flex max-w-[70%] cursor-pointer items-center gap-1 truncate rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 tabular-nums"
                          >
                            <span className="truncate">
                              {formatTimestamp(m.timestamp)} · Step{" "}
                              {m.chapterIndex}
                              {m.breakpointLabel
                                ? ` · ${m.breakpointLabel}`
                                : ""}
                            </span>
                          </button>
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                              scoreColor
                            )}
                          >
                            {m.alignmentScore}% match
                          </span>
                        </div>

                        <p className="text-xs font-medium text-slate-800">
                          {m.issue}
                        </p>

                        {(m.visualMatchScore !== undefined ||
                          m.ragSimilarityScore !== undefined ||
                          (m.videoMovement !== undefined &&
                            m.webcamMovement !== undefined)) && (
                          <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                            {m.visualMatchScore !== undefined && (
                              <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                                Visuals: {m.visualMatchScore}%
                              </span>
                            )}
                            {m.ragSimilarityScore !== undefined && (
                              <span className="rounded-md border border-indigo-200 bg-indigo-50/70 px-1.5 py-0.5 text-indigo-700">
                                RAG match: {m.ragSimilarityScore}%
                              </span>
                            )}
                            {m.videoMovement !== undefined &&
                              m.webcamMovement !== undefined && (
                                <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                                  Motion: {m.webcamMovement}% vs{" "}
                                  {m.videoMovement}%
                                </span>
                              )}
                          </div>
                        )}

                        {((m.matchedElements && m.matchedElements.length > 0) ||
                          (m.missingElements &&
                            m.missingElements.length > 0)) && (
                          <div className="space-y-1 text-[10px]">
                            {m.matchedElements && m.matchedElements.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="font-semibold text-emerald-700">
                                  Matched:
                                </span>
                                {m.matchedElements.map((el, idx) => (
                                  <span
                                    key={`${m.id}-hit-${idx}`}
                                    className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700"
                                  >
                                    {el}
                                  </span>
                                ))}
                              </div>
                            )}
                            {m.missingElements && m.missingElements.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="font-semibold text-amber-700">
                                  Needs alignment:
                                </span>
                                {m.missingElements.map((el, idx) => (
                                  <span
                                    key={`${m.id}-miss-${idx}`}
                                    className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700"
                                  >
                                    {el}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onSeek(m.timestamp)}
                            className="group cursor-pointer overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-left"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={m.webcamSnapshot}
                              alt={`Webcam breakpoint at ${formatTimestamp(m.timestamp)}`}
                              className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                            />
                            <div className="px-1.5 py-1 text-[10px] font-semibold text-slate-600">
                              Webcam Breakpoint ({formatTimestamp(m.timestamp)})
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
                                alt={`Video breakpoint at ${formatTimestamp(m.timestamp)}`}
                                className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                              />
                              <div className="px-1.5 py-1 text-[10px] font-semibold text-slate-600">
                                Video Breakpoint ({formatTimestamp(m.timestamp)})
                              </div>
                            </button>
                          )}
                        </div>

                        <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-2 py-1.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            Improvement Points
                          </p>
                          <ul className="mt-1 space-y-0.5 text-[11px] leading-snug text-slate-600">
                            {points.map((pt, idx) => (
                              <li
                                key={`${m.id}-pt-${idx}`}
                                className="flex items-start gap-1.5"
                              >
                                <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                                <span>{pt}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    );
                  })}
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
