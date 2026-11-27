"use client";

import { motion } from "motion/react";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionTooltip } from "@/components/ui/tooltip";
import {
  formatRatingLabel,
  getRatingBadgeClasses,
  getRatingBarClasses,
  getRatingEmoji,
} from "@/shared/constants/ratings";
import type { PracticeSubmission } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";

interface StepRatingsBarProps {
  submission?: PracticeSubmission;
  isComparing?: boolean;
}

export function StepRatingsBar({ submission, isComparing }: StepRatingsBarProps) {
  if (isComparing) {
    return (
      <div
        aria-label="Comparing practice video"
        className="flex shrink-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
      >
        <Skeleton className="h-6 w-6 shrink-0 rounded-full" />
        <Skeleton className="h-2.5 flex-1 rounded-full" />
        <Skeleton className="h-5 w-16 shrink-0 rounded-full" />
      </div>
    );
  }

  if (!submission) return null;

  return (
    <ActionTooltip
      label={`Overall practice rating: ${formatRatingLabel(submission.overallRating)} (${submission.overallScore}%)`}
    >
      <motion.div
        key={submission.id}
        initial={{ opacity: 0, scale: 0.96, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 360, damping: 28 }}
        aria-label="Overall practice session rating"
        className="flex shrink-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
      >
        <motion.span
          initial={{ scale: 0.6, rotate: -10 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 20 }}
          className="text-xl leading-none"
          aria-hidden
        >
          {getRatingEmoji(submission.overallRating)}
        </motion.span>

        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200">
          <motion.div
            initial={{ width: 0 }}
            animate={{
              width: `${Math.max(10, Math.min(100, submission.overallScore))}%`,
            }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className={cn(
              "h-full rounded-full",
              getRatingBarClasses(submission.overallRating)
            )}
          />
        </div>

        <span
          className={cn(
            "shrink-0 rounded-full border px-3 py-0.5 text-xs font-semibold uppercase",
            getRatingBadgeClasses(submission.overallRating)
          )}
        >
          {formatRatingLabel(submission.overallRating)}
        </span>
      </motion.div>
    </ActionTooltip>
  );
}
