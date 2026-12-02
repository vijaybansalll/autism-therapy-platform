"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, ChevronDown, GraduationCap, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TherapyFaq } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";

interface TherapyFaqSectionProps {
  faqs: TherapyFaq[];
  targetAge?: string;
  therapyGoal?: string;
  onSeek?: (timestamp: number) => void;
}

const TIMESTAMP_PATTERN = /\b(\d{1,2}):(\d{2})\b/g;

function renderAnswerWithTimestamps(
  text: string,
  onSeek?: (timestamp: number) => void
): React.ReactNode {
  if (!onSeek) return text;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  TIMESTAMP_PATTERN.lastIndex = 0;

  while ((match = TIMESTAMP_PATTERN.exec(text)) !== null) {
    const [full, mins, secs] = match;
    const secNum = Number(secs);
    if (secNum >= 60) continue;
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const seconds = Number(mins) * 60 + secNum;
    parts.push(
      <button
        key={`${match.index}-${full}`}
        type="button"
        onClick={() => onSeek(seconds)}
        className="mx-0.5 inline-flex cursor-pointer items-center rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100"
      >
        {full}
      </button>
    );
    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length > 0 ? parts : text;
}

export function TherapyFaqSection({
  faqs,
  targetAge,
  therapyGoal,
  onSeek,
}: TherapyFaqSectionProps) {
  const [openIds, setOpenIds] = React.useState<string[]>(() =>
    faqs.slice(0, 2).map((f) => f.id)
  );

  React.useEffect(() => {
    setOpenIds(faqs.slice(0, 2).map((f) => f.id));
  }, [faqs]);

  if (faqs.length === 0) {
    return null;
  }

  const allExpanded = faqs.every((f) => openIds.includes(f.id));

  const toggleItem = (id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    setOpenIds(allExpanded ? [] : faqs.map((f) => f.id));
  };

  return (
    <section aria-labelledby="exercise-lessons-faq-heading">
      <Card className="border-slate-200/90 bg-white">
        <CardHeader className="flex flex-col gap-3 border-b border-slate-200/80 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <GraduationCap className="h-4 w-4" />
              </span>
              <CardTitle
                id="exercise-lessons-faq-heading"
                className="text-sm font-semibold sm:text-base"
              >
                What This Exercise Teaches &amp; Child Lessons
              </CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {faqs.length} FAQs
              </Badge>
            </div>
            <p className="text-xs text-slate-600">
              Skills practiced in this therapy video and the key lessons the
              targeted child will take away.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {targetAge && (
              <Badge variant="outline" className="text-[11px]">
                <BookOpen className="h-3 w-3 text-indigo-600" />
                Target: {targetAge}
              </Badge>
            )}
            {therapyGoal && (
              <Badge variant="success" className="max-w-xs truncate text-[11px]">
                <Sparkles className="h-3 w-3 shrink-0" />
                <span className="truncate">{therapyGoal}</span>
              </Badge>
            )}
            <button
              type="button"
              onClick={toggleAll}
              className="cursor-pointer rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
            >
              {allExpanded ? "Collapse all" : "Expand all"}
            </button>
          </div>
        </CardHeader>

        <CardContent className="divide-y divide-slate-200/80 p-0">
          {faqs.map((faq, index) => {
            const isOpen = openIds.includes(faq.id);
            const panelId = `therapy-faq-panel-${faq.id}`;
            return (
              <div key={faq.id} className="px-5 py-3.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleItem(faq.id)}
                  className="flex w-full cursor-pointer items-start justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  <span className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                      {index + 1}
                    </span>
                    <span className="text-xs font-semibold leading-snug text-slate-900 sm:text-sm">
                      {faq.question}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200",
                      isOpen && "rotate-180 text-indigo-600"
                    )}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden"
                    >
                      <p className="pl-7.5 pt-2.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                        {renderAnswerWithTimestamps(faq.answer, onSeek)}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </section>
  );
}
