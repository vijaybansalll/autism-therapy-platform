import type { ChapterRating, RatingTier, SceneSample, VideoRecord } from "./types";

interface CompareInput {
  lesson: VideoRecord;
  practiceDuration: number;
  practiceSamples: SceneSample[];
}

export function scoreToRatingTier(score: number): RatingTier {
  if (score >= 85) return "excellent";
  if (score >= 68) return "good";
  if (score >= 48) return "average";
  return "poor";
}

function buildStepFeedback(
  tier: RatingTier,
  chapterTitle: string,
  coverageRatio: number
): string {
  if (tier === "excellent") {
    return `Strong alignment with "${chapterTitle}" pacing and engagement cues.`;
  }
  if (tier === "good") {
    return `Solid practice on "${chapterTitle}"; steady response timing.`;
  }
  if (tier === "average") {
    return coverageRatio < 0.65
      ? `Partial step coverage on "${chapterTitle}"; try holding the prompt slightly longer.`
      : `Moderate match on "${chapterTitle}"; repeat this step once more for consistency.`;
  }
  return `Needs extra guided practice on "${chapterTitle}" with slower modeling cues.`;
}

export function comparePracticeWithLesson(input: CompareInput): {
  overallRating: RatingTier;
  overallScore: number;
  chapterRatings: ChapterRating[];
} {
  const { lesson, practiceDuration, practiceSamples } = input;
  const safeLessonDur = Math.max(1, lesson.duration || 20);
  const safePracticeDur = Math.max(1, practiceDuration || 4);

  // Measure overall duration coverage relative to lesson
  const durationRatio = Math.min(1.25, safePracticeDur / safeLessonDur);
  const overallCoverage = Math.min(1, safePracticeDur / Math.max(4, safeLessonDur * 0.7));

  const chapterRatings: ChapterRating[] = lesson.chapters.map((chapter) => {
    const chStartNorm = chapter.startTime / safeLessonDur;
    const chEndNorm = chapter.endTime / safeLessonDur;

    // Map proportional practice window to this chapter
    const pStart = chStartNorm * safePracticeDur;
    const pEnd = chEndNorm * safePracticeDur;

    const windowSamples = practiceSamples.filter(
      (s) => s.timestamp >= pStart && s.timestamp <= pEnd
    );

    const practiceAvgDelta =
      windowSamples.length > 0
        ? windowSamples.reduce((sum, s) => sum + s.deltaScore, 0) / windowSamples.length
        : practiceSamples.length > 0
          ? practiceSamples.reduce((sum, s) => sum + s.deltaScore, 0) /
            practiceSamples.length
          : 0.25;

    // Lesson's target activity score for this step
    const targetDelta = Math.max(0.18, Math.min(0.85, chapter.sceneScore));
    const deltaDiff = Math.abs(practiceAvgDelta - targetDelta);
    const motionSimilarity = Math.max(0, 1 - deltaDiff * 1.15);

    // Step duration coverage inside the practice video
    const windowSpan = pEnd - pStart;
    const stepCoverage = Math.min(1, Math.max(0.25, windowSpan / Math.max(1.5, (chapter.endTime - chapter.startTime) * 0.65)));

    // Combine duration alignment, motion cadence similarity, and sample density
    const sampleBonus = windowSamples.length > 0 ? 12 : 4;
    const rawScore =
      30 * Math.min(1, durationRatio) +
      42 * motionSimilarity +
      16 * stepCoverage +
      sampleBonus;

    const matchScore = Math.round(Math.max(22, Math.min(98, rawScore)));
    const rating = scoreToRatingTier(matchScore);

    return {
      chapterId: chapter.id,
      chapterIndex: chapter.index,
      chapterTitle: chapter.title,
      startTime: chapter.startTime,
      endTime: chapter.endTime,
      rating,
      matchScore,
      feedback: buildStepFeedback(rating, chapter.title, overallCoverage),
    };
  });

  const overallScore =
    chapterRatings.length > 0
      ? Math.round(
          chapterRatings.reduce((sum, c) => sum + c.matchScore, 0) /
            chapterRatings.length
        )
      : 55;

  return {
    overallRating: scoreToRatingTier(overallScore),
    overallScore,
    chapterRatings,
  };
}
