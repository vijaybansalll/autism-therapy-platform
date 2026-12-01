import type { RatingTier } from "@/shared/types/domain";

export const RATING_TIERS: readonly RatingTier[] = [
  "poor",
  "average",
  "good",
  "excellent",
] as const;

export function scoreToRatingTier(score: number): RatingTier {
  if (score >= 85) return "excellent";
  if (score >= 68) return "good";
  if (score >= 48) return "average";
  return "poor";
}

export function getRatingBadgeClasses(rating: RatingTier): string {
  switch (rating) {
    case "excellent":
      return "border-emerald-300 bg-emerald-50 text-emerald-800";
    case "good":
      return "border-indigo-300 bg-indigo-50 text-indigo-800";
    case "average":
      return "border-amber-300 bg-amber-50 text-amber-800";
    case "poor":
      return "border-rose-300 bg-rose-50 text-rose-800";
  }
}

export function getRatingEmoji(rating: RatingTier): string {
  switch (rating) {
    case "excellent":
      return "🌟";
    case "good":
      return "🙂";
    case "average":
      return "😐";
    case "poor":
      return "😟";
  }
}

export function getRatingBarClasses(rating: RatingTier): string {
  switch (rating) {
    case "excellent":
      return "bg-emerald-500";
    case "good":
      return "bg-indigo-600";
    case "average":
      return "bg-amber-500";
    case "poor":
      return "bg-rose-500";
  }
}

export function formatRatingLabel(rating: RatingTier): string {
  return rating.charAt(0).toUpperCase() + rating.slice(1);
}

/**
 * Returns true only when a practiced breakpoint was performed incorrectly or
 * improperly (low comparison score or missing required therapy elements).
 */
export function isImproperPracticeCheckpoint(item: {
  alignmentScore: number;
  missingElements?: string[];
}): boolean {
  return item.alignmentScore < 75 || (item.missingElements?.length ?? 0) > 0;
}
