"""Practice clip vs therapy lesson deterministic comparison service."""

from __future__ import annotations

from app.models.domain import (
    ChapterRating,
    RatingTier,
    SceneSample,
    VideoRecord,
    score_to_rating_tier,
)


def _build_step_feedback(
    tier: RatingTier, chapter_title: str, coverage_ratio: float
) -> str:
    if tier == "excellent":
        return f'Strong alignment with "{chapter_title}" pacing and engagement cues.'
    if tier == "good":
        return f'Solid practice on "{chapter_title}"; steady response timing.'
    if tier == "average":
        if coverage_ratio < 0.65:
            return f'Partial step coverage on "{chapter_title}"; try holding the prompt slightly longer.'
        return f'Moderate match on "{chapter_title}"; repeat this step once more for consistency.'
    return f'Needs extra guided practice on "{chapter_title}" with slower modeling cues.'


def compare_practice_with_lesson(
    *,
    lesson: VideoRecord,
    practice_duration: float,
    practice_samples: list[SceneSample],
) -> dict[str, object]:
    safe_lesson_dur = max(1.0, float(lesson.duration or 20))
    safe_practice_dur = max(1.0, float(practice_duration or 4))

    duration_ratio = min(1.25, safe_practice_dur / safe_lesson_dur)
    overall_coverage = min(1.0, safe_practice_dur / max(4.0, safe_lesson_dur * 0.7))

    chapter_ratings: list[ChapterRating] = []
    for chapter in lesson.chapters:
        ch_start_norm = chapter.startTime / safe_lesson_dur
        ch_end_norm = chapter.endTime / safe_lesson_dur

        p_start = ch_start_norm * safe_practice_dur
        p_end = ch_end_norm * safe_practice_dur

        window_samples = [
            s for s in practice_samples if p_start <= s.timestamp <= p_end
        ]

        if window_samples:
            practice_avg_delta = sum(s.deltaScore for s in window_samples) / len(window_samples)
        elif practice_samples:
            practice_avg_delta = sum(s.deltaScore for s in practice_samples) / len(practice_samples)
        else:
            practice_avg_delta = 0.25

        target_delta = max(0.18, min(0.85, chapter.sceneScore))
        delta_diff = abs(practice_avg_delta - target_delta)
        motion_similarity = max(0.0, 1.0 - delta_diff * 1.15)

        window_span = p_end - p_start
        step_coverage = min(
            1.0,
            max(
                0.25,
                window_span / max(1.5, (chapter.endTime - chapter.startTime) * 0.65),
            ),
        )

        sample_bonus = 12 if window_samples else 4
        raw_score = (
            30 * min(1.0, duration_ratio)
            + 42 * motion_similarity
            + 16 * step_coverage
            + sample_bonus
        )

        match_score = round(max(22.0, min(98.0, raw_score)))
        rating = score_to_rating_tier(match_score)

        chapter_ratings.append(
            ChapterRating(
                chapterId=chapter.id,
                chapterIndex=chapter.index,
                chapterTitle=chapter.title,
                startTime=chapter.startTime,
                endTime=chapter.endTime,
                rating=rating,
                matchScore=match_score,
                feedback=_build_step_feedback(rating, chapter.title, overall_coverage),
            )
        )

    overall_score = (
        round(sum(c.matchScore for c in chapter_ratings) / len(chapter_ratings))
        if chapter_ratings
        else 55
    )

    return {
        "overallRating": score_to_rating_tier(overall_score),
        "overallScore": overall_score,
        "chapterRatings": chapter_ratings,
    }
