"""Video chapter, breakpoint, caption, and FAQ analysis engine (deterministic + AI/RAG)."""

from __future__ import annotations

import base64
import json
import math
import re
from datetime import UTC, datetime
from typing import Any

from app.ai.gemini_client import (
    delete_gemini_file,
    is_gemini_configured,
    parse_data_url_to_inline_image,
    request_gemini_json,
    upload_video_to_gemini,
)
from app.ai.openai_client import request_openai_json
from app.ai.rag_engine import retrieve_relevant_knowledge
from app.models.domain import (
    Breakpoint,
    Chapter,
    SceneSample,
    SubscriptionTier,
    TherapyFaq,
    VideoAnalysis,
    VideoCaptionCue,
)
from app.utils.formatters import format_timestamp, title_from_file_name

THERAPY_STEP_BLUEPRINTS: list[dict[str, Any]] = [
    {
        "title": "Calm Setup & Visual Cue",
        "focus": "Creates a low-distraction environment and establishes eye-level visual attention.",
        "keyPoints": [
            "Prepare calm seating and clear visual cue",
            "Wait for steady joint attention before prompting",
        ],
        "breakpointLabels": ["Sensory readiness cue", "Eye-contact anchor"],
    },
    {
        "title": "Therapist Modeling Step",
        "focus": "Demonstrates the target autism therapy skill slowly with clear gestures.",
        "keyPoints": [
            "Model action slowly with concise verbal cue",
            "Keep visual materials centered and predictable",
        ],
        "breakpointLabels": ["Modeling start", "Gesture highlight"],
    },
    {
        "title": "Guided Prompt & Wait Time",
        "focus": "Gives the child calm 3–5 second processing time before offering gentle guidance.",
        "keyPoints": [
            "Deliver one clear prompt at a time",
            "Allow 3–5s calm processing pause",
        ],
        "breakpointLabels": ["Prompt delivery", "Wait-time pause"],
    },
    {
        "title": "Child Response & Reinforcement",
        "focus": "Celebrates child attempt immediately with warm, specific positive reinforcement.",
        "keyPoints": [
            "Reward effort immediately with praise or preferred cue",
            "Keep tone encouraging and sensory-friendly",
        ],
        "breakpointLabels": ["Response window", "Positive reinforcement"],
    },
    {
        "title": "Guided Repetition & Generalization",
        "focus": "Repeats the therapy step calmly to build confidence and consistency.",
        "keyPoints": [
            "Repeat with minimal prompt fading",
            "Maintain calm, predictable rhythm",
        ],
        "breakpointLabels": ["Repetition cue", "Prompt fade"],
    },
    {
        "title": "Calm Wrap-Up & Transition",
        "focus": "Signals lesson completion clearly and transitions smoothly to the next activity.",
        "keyPoints": [
            "Give clear visual finish cue",
            "Transition calmly to rest or play",
        ],
        "breakpointLabels": ["Completion cue", "Transition marker"],
    },
]

_STOP_WORDS = {
    "this",
    "that",
    "with",
    "from",
    "your",
    "about",
    "video",
    "upload",
    "step",
    "steps",
    "into",
    "have",
    "will",
}


def _clean_topic_from_title(title: str, file_name: str) -> str:
    source = title.strip() or title_from_file_name(file_name)
    return re.sub(r"\s+", " ", source).strip()


def _derive_topics(title: str, description: str, category: str) -> list[str]:
    words = re.sub(r"[^a-z0-9\s]", " ", f"{title} {description} {category}".lower()).split()
    unique: list[str] = []
    for word in words:
        if len(word) < 4 or word in _STOP_WORDS:
            continue
        formatted = word[0].upper() + word[1:]
        if formatted not in unique:
            unique.append(formatted)
        if len(unique) >= 4:
            break
    return unique or ["Joint Attention", "Guided Prompting", "Positive Reinforcement"]


def _pick_chapter_boundaries(duration: float, samples: list[SceneSample]) -> list[float]:
    safe_duration = max(4.0, round(duration, 1))
    desired_count = (
        3 if safe_duration < 20 else 4 if safe_duration < 50 else 5 if safe_duration < 120 else 6
    )

    if len(samples) < 4:
        boundaries = [0.0]
        for i in range(1, desired_count):
            boundaries.append(round((safe_duration * i) / desired_count, 1))
        boundaries.append(safe_duration)
        return boundaries

    min_gap = max(2.5, safe_duration / (desired_count * 1.45))
    sorted_peaks = sorted(
        [
            s
            for s in samples
            if min_gap * 0.7 < s.timestamp < safe_duration - min_gap * 0.7
        ],
        key=lambda s: s.deltaScore,
        reverse=True,
    )

    selected: list[float] = []
    for peak in sorted_peaks:
        if len(selected) >= desired_count - 1:
            break
        if not any(abs(t - peak.timestamp) < min_gap for t in selected):
            selected.append(round(peak.timestamp, 1))

    safety = 0
    while len(selected) < desired_count - 1 and safety < 20:
        safety += 1
        all_points = [0.0, *sorted(selected), safe_duration]
        widest_start = 0.0
        widest_gap = 0.0
        for i in range(len(all_points) - 1):
            gap = all_points[i + 1] - all_points[i]
            if gap > widest_gap:
                widest_gap = gap
                widest_start = all_points[i]
        if widest_gap < 2.0:
            break
        selected.append(round(widest_start + widest_gap / 2.0, 1))

    return [0.0, *sorted(selected), safe_duration]


def _find_closest_sample(samples: list[SceneSample], target_time: float) -> SceneSample | None:
    if not samples:
        return None
    return min(samples, key=lambda s: abs(s.timestamp - target_time))


def _build_fallback_captions(chapters: list[Chapter], duration: float) -> list[VideoCaptionCue]:
    safe_duration = round(max(4.0, duration or 30.0), 1)
    cues: list[VideoCaptionCue] = []
    for ch in chapters:
        ch_start = round(max(0.0, ch.startTime), 1)
        ch_end = round(min(safe_duration, max(ch_start + 1.0, ch.endTime)), 1)
        span = ch_end - ch_start
        sub_count = 2 if span >= 7 and ch.keyPoints else 1
        for i in range(sub_count):
            start_time = round(ch_start + (span * i) / sub_count, 1)
            end_time = round(min(safe_duration, ch_start + (span * (i + 1)) / sub_count), 1)
            if end_time <= start_time:
                continue
            if i == 0:
                lead = ch.keyPoints[0] if ch.keyPoints else ch.summary
                text = f"{ch.title}: {lead}"
            else:
                text = (
                    ch.keyPoints[1]
                    if len(ch.keyPoints) > 1
                    else (ch.breakpoints[0].note if ch.breakpoints else ch.summary)
                )
            cues.append(
                VideoCaptionCue(
                    id=f"cap-{len(cues) + 1}",
                    startTime=start_time,
                    endTime=end_time,
                    text=text.strip()[:200],
                )
            )
    return cues


def build_deterministic_video_analysis(
    *,
    title: str,
    description: str,
    category: str,
    subscription_type: SubscriptionTier | None = None,
    target_age: str | None = None,
    therapy_goal: str | None = None,
    file_name: str,
    duration: float,
    width: int,
    height: int,
    scene_samples: list[SceneSample],
) -> dict[str, Any]:
    del width, height
    safe_duration = max(4.0, float(duration or 30.0))
    boundaries = _pick_chapter_boundaries(safe_duration, scene_samples)
    topic_label = _clean_topic_from_title(title, file_name)

    chapters: list[Chapter] = []
    total_breakpoints = 0

    for i in range(len(boundaries) - 1):
        start_time = boundaries[i]
        end_time = boundaries[i + 1]
        bp_def = THERAPY_STEP_BLUEPRINTS[i % len(THERAPY_STEP_BLUEPRINTS)]

        segment_samples = [
            s for s in scene_samples if start_time <= s.timestamp <= end_time
        ]
        mid_time = round((start_time + end_time) / 2.0, 1)
        anchor = next((s for s in segment_samples if s.thumbnailDataUrl), None) or _find_closest_sample(
            scene_samples,
            start_time + min(2.0, (end_time - start_time) * 0.25),
        )
        max_delta = max([s.deltaScore for s in segment_samples], default=0.28)

        candidate_times: list[float] = [start_time]
        seg_peaks = sorted(
            [
                s
                for s in segment_samples
                if start_time + 1.0 < s.timestamp < end_time - 1.0
            ],
            key=lambda s: s.deltaScore,
            reverse=True,
        )
        if seg_peaks:
            candidate_times.append(round(seg_peaks[0].timestamp, 1))
        elif end_time - start_time >= 6.0:
            candidate_times.append(mid_time)

        breakpoints: list[Breakpoint] = []
        for bp_idx, ts in enumerate(candidate_times):
            label = (
                bp_def["breakpointLabels"][0]
                if bp_idx == 0
                else (
                    bp_def["breakpointLabels"][1]
                    if len(bp_def["breakpointLabels"]) > 1
                    else "Therapy cue"
                )
            )
            breakpoints.append(
                Breakpoint(
                    id=f"bp-{i + 1}-{bp_idx + 1}",
                    timestamp=ts,
                    label=label,
                    note=f"{bp_def['title']} ({format_timestamp(ts)})",
                )
            )

        total_breakpoints += len(breakpoints)
        chapters.append(
            Chapter(
                id=f"ch-{i + 1}",
                index=i + 1,
                title=bp_def["title"],
                summary=(
                    f"{bp_def['focus']} "
                    f'({format_timestamp(start_time)} – {format_timestamp(end_time)} in "{topic_label}")'
                ),
                startTime=start_time,
                endTime=end_time,
                keyPoints=list(bp_def["keyPoints"]),
                breakpoints=breakpoints,
                sceneScore=round(min(0.99, max(0.22, max_delta)), 2),
                thumbnailDataUrl=anchor.thumbnailDataUrl if anchor else None,
            )
        )

    scene_changes = sum(1 for s in scene_samples if s.deltaScore >= 0.14)
    captions = _build_fallback_captions(chapters, safe_duration)
    now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")

    analysis = VideoAnalysis(
        overview=(
            description.strip()
            or f'Autism therapy lesson "{topic_label}" segmented into {len(chapters)} steps and {total_breakpoints} breakpoints.'
        ),
        detectedTopics=_derive_topics(title, description, category),
        pacing="Calm Child-Paced Therapy",
        totalBreakpoints=total_breakpoints,
        sceneChangesDetected=max(scene_changes, len(chapters) - 1),
        analysisMethod="scene-telemetry-engine",
        analyzedAt=now_iso,
        captions=captions,
    )

    tier_str = subscription_type or "basic"
    del tier_str  # Unused in exercise/lesson-focused FAQs
    age_text = (target_age or "").strip() or "children aged 3–10"
    goal_text = (
        (therapy_goal or "").strip()
        or description.strip()
        or f"building consistent {category.lower()} skills"
    )
    topics_list = analysis.detectedTopics or [category]
    topics_summary = ", ".join(topics_list[:3])
    first_step = chapters[0] if chapters else None
    mid_step = chapters[min(1, len(chapters) - 1)] if chapters else None
    last_step = chapters[-1] if chapters else None

    faqs: list[TherapyFaq] = [
        TherapyFaq(
            id="faq-1",
            question=f'What does the "{topic_label}" therapy exercise teach?',
            answer=(
                f"{description.strip() or f'This {category} therapy exercise teaches {goal_text}.'} "
                f"Across {len(chapters)} guided steps ({format_timestamp(duration)} total), it breaks down {topics_summary.lower()} into calm, repeatable cues."
            ),
        ),
        TherapyFaq(
            id="faq-2",
            question=f'What lessons will the targeted child ({age_text}) get from "{topic_label}"?',
            answer=(
                f"A child in the {age_text} group practicing this exercise learns {goal_text}, "
                f"building confidence step by step from {first_step.title if first_step else 'the opening cue'} "
                f"to {last_step.title if last_step else 'independent completion'}."
            ),
        ),
        TherapyFaq(
            id="faq-3",
            question=(
                f'What foundational skill does Step 1 ({first_step.title}) teach the child?'
                if first_step
                else f'What foundational skill does the opening of "{topic_label}" teach the child?'
            ),
            answer=(
                f"Starting at {format_timestamp(first_step.startTime)}, this exercise teaches readiness and calm attention before a prompt is given: "
                f"{first_step.summary} The child learns to notice {'. '.join(first_step.keyPoints).lower()}."
                if first_step
                else "The opening teaches sensory readiness, calm seating, and focusing on one clear visual cue before responding."
            ),
        ),
        TherapyFaq(
            id="faq-4",
            question=(
                f'What lesson does the child practice during {mid_step.title} ({format_timestamp(mid_step.startTime)})?'
                if mid_step
                else "What core lesson does the child practice during the middle prompt steps?"
            ),
            answer=(
                f"During {mid_step.title}, the exercise teaches guided imitation and self-paced processing: {mid_step.summary} "
                f"By giving 3–5 seconds of calm wait time, the targeted child learns to process the cue and initiate the response independently."
                if mid_step
                else "The middle practice teaches the child to process one clear prompt at a time and respond calmly without rushed hand-over-hand prompting."
            ),
        ),
        TherapyFaq(
            id="faq-5",
            question=(
                f'What lasting takeaway does the child get by {last_step.title} ({format_timestamp(last_step.startTime)})?'
                if last_step
                else f'What lasting takeaway does the child get after completing "{topic_label}"?'
            ),
            answer=(
                f"By {last_step.title}, the child learns that calm effort leads to warm positive reinforcement and predictable closure. "
                f"This helps the targeted child carry {goal_text} from the video into everyday play and family routines."
                if last_step
                else f"Completing the exercise helps the child connect calm effort with positive reinforcement and apply {goal_text} in daily routines."
            ),
        ),
        TherapyFaq(
            id="faq-6",
            question=f'How can we tell the targeted child ({age_text}) is absorbing the lessons from "{topic_label}"?',
            answer=(
                f"Look for steady progress across the {analysis.totalBreakpoints} marked teaching moments—such as pausing calmly to focus, "
                f"responding with fewer repeated prompts, and using {category.lower()} skills naturally outside of practice time."
            ),
        ),
    ]

    return {"chapters": chapters, "analysis": analysis, "faqs": faqs}


def _finalize_faq_list(
    ai_faqs: list[dict[str, Any]] | None, fallback_faqs: list[TherapyFaq]
) -> list[TherapyFaq]:
    seen_questions: set[str] = set()
    collected: list[TherapyFaq] = []

    for item in ai_faqs or []:
        if not isinstance(item, dict):
            continue
        q = str(item.get("question") or "").strip()
        a = str(item.get("answer") or "").strip()
        if not q or not a:
            continue
        key = q.lower()
        if key in seen_questions:
            continue
        seen_questions.add(key)
        collected.append(TherapyFaq(id=f"faq-{len(collected) + 1}", question=q, answer=a))
        if len(collected) >= 10:
            break

    if collected:
        return collected

    for fb in fallback_faqs[:6]:
        key = fb.question.strip().lower()
        if key in seen_questions:
            continue
        seen_questions.add(key)
        collected.append(
            TherapyFaq(id=f"faq-{len(collected) + 1}", question=fb.question, answer=fb.answer)
        )

    return collected


def _pick_representative_frames(
    samples: list[SceneSample], max_frames: int = 8
) -> list[SceneSample]:
    with_thumbs = sorted(
        [s for s in samples if s.thumbnailDataUrl],
        key=lambda s: s.timestamp,
    )
    if len(with_thumbs) <= max_frames:
        return with_thumbs
    picked: list[SceneSample] = []
    for i in range(max_frames):
        idx = round((i * (len(with_thumbs) - 1)) / (max_frames - 1))
        item = with_thumbs[idx]
        if item not in picked:
            picked.append(item)
    return picked


def normalize_ai_chapters(
    *,
    ai_chapters: list[dict[str, Any]] | None,
    duration: float,
    scene_samples: list[SceneSample],
    fallback_chapters: list[Chapter],
) -> list[Chapter]:
    safe_duration = round(max(4.0, float(duration or 30.0)), 1)
    valid_drafts = [
        c
        for c in (ai_chapters or [])
        if isinstance(c, dict) and isinstance(c.get("title"), str) and c["title"].strip()
    ][:8]
    if not valid_drafts:
        return fallback_chapters

    def _sort_key(item: dict[str, Any]) -> float:
        st = item.get("startTime")
        if isinstance(st, (int, float)) and not isinstance(st, bool) and math.isfinite(st):
            return float(st)
        idx_val = item.get("index")
        return float(idx_val) if isinstance(idx_val, (int, float)) else 0.0

    sorted_drafts = sorted(valid_drafts, key=_sort_key)
    count = len(sorted_drafts)
    min_span = min(1.5, safe_duration / (count * 1.5))
    starts: list[float] = [0.0]

    for i in range(1, count):
        prev_start = starts[i - 1]
        remaining_slots = count - i
        max_allowed = round(safe_duration - remaining_slots * min_span, 1)
        cand = sorted_drafts[i].get("startTime")
        even_fallback = round(prev_start + (safe_duration - prev_start) / (remaining_slots + 1), 1)
        if (
            isinstance(cand, (int, float))
            and not isinstance(cand, bool)
            and math.isfinite(cand)
            and prev_start + min_span <= cand <= max_allowed
        ):
            next_start = round(float(cand), 1)
        else:
            next_start = max(round(prev_start + min_span, 1), even_fallback)
        starts.append(min(max_allowed, next_start))

    chapters: list[Chapter] = []
    for idx, draft in enumerate(sorted_drafts):
        start_time = starts[idx]
        end_time = safe_duration if idx == count - 1 else starts[idx + 1]
        ch_index = idx + 1
        raw_title = str(draft["title"]).strip()
        cleaned_title = re.sub(r"^step\s+\d+\s*[:\-–.]\s*", "", raw_title, flags=re.IGNORECASE).strip()
        title = (cleaned_title or raw_title)[:180]
        fb = fallback_chapters[min(idx, len(fallback_chapters) - 1)] if fallback_chapters else None

        seg_samples = [s for s in scene_samples if start_time <= s.timestamp <= end_time]
        anchor = next((s for s in seg_samples if s.thumbnailDataUrl), None) or _find_closest_sample(
            scene_samples,
            start_time + min(2.0, (end_time - start_time) * 0.25),
        )
        max_delta = max(
            [s.deltaScore for s in seg_samples],
            default=(fb.sceneScore if fb else 0.3),
        )

        max_bp_time = max(start_time, round(end_time - 0.1, 1))
        normalized_bps: list[Breakpoint] = []
        raw_bps = draft.get("breakpoints") if isinstance(draft.get("breakpoints"), list) else []
        for raw_bp in raw_bps[:4]:
            if not isinstance(raw_bp, dict):
                continue
            bp_label = str(raw_bp.get("label") or "").strip()
            if not bp_label:
                continue
            raw_ts = raw_bp.get("timestamp")
            ts_val = (
                float(raw_ts)
                if isinstance(raw_ts, (int, float))
                and not isinstance(raw_ts, bool)
                and math.isfinite(raw_ts)
                else start_time
            )
            clamped_ts = round(max(start_time, min(max_bp_time, ts_val)), 1)
            if any(abs(b.timestamp - clamped_ts) < 0.6 for b in normalized_bps):
                continue
            note_val = str(raw_bp.get("note") or "").strip()[:460]
            normalized_bps.append(
                Breakpoint(
                    id=f"bp-{ch_index}-{len(normalized_bps) + 1}",
                    timestamp=clamped_ts,
                    label=bp_label[:140],
                    note=note_val or f"{bp_label} ({format_timestamp(clamped_ts)})",
                )
            )

        normalized_bps.sort(key=lambda b: b.timestamp)
        if not normalized_bps:
            normalized_bps.append(
                Breakpoint(
                    id=f"bp-{ch_index}-1",
                    timestamp=start_time,
                    label=f"{title} Cue"[:140],
                    note=f"{title} ({format_timestamp(start_time)})",
                )
            )

        raw_kps = draft.get("keyPoints") if isinstance(draft.get("keyPoints"), list) else []
        clean_kps = [str(kp).strip() for kp in raw_kps if isinstance(kp, str) and kp.strip()][:4]
        summary_raw = str(draft.get("summary") or "").strip()[:1400]

        chapters.append(
            Chapter(
                id=f"ch-{ch_index}",
                index=ch_index,
                title=title,
                summary=(
                    summary_raw
                    or (fb.summary if fb else "")
                    or f"Practice {title} calmly between {format_timestamp(start_time)} and {format_timestamp(end_time)}."
                ),
                startTime=start_time,
                endTime=end_time,
                keyPoints=clean_kps or (list(fb.keyPoints) if fb else [title]),
                breakpoints=normalized_bps,
                sceneScore=round(min(0.99, max(0.22, max_delta)), 2),
                thumbnailDataUrl=(
                    anchor.thumbnailDataUrl
                    if anchor and anchor.thumbnailDataUrl
                    else (fb.thumbnailDataUrl if fb else None)
                ),
            )
        )

    return chapters


def normalize_ai_captions(
    *,
    ai_captions: list[dict[str, Any]] | None,
    duration: float,
    chapters: list[Chapter],
) -> list[VideoCaptionCue]:
    safe_duration = round(max(4.0, float(duration or 30.0)), 1)
    cleaned: list[dict[str, Any]] = []
    for idx, cap in enumerate(ai_captions or []):
        if not isinstance(cap, dict):
            continue
        text = str(cap.get("text") or "").strip()
        if not text:
            continue
        raw_st = cap.get("startTime")
        raw_et = cap.get("endTime")
        st = (
            float(raw_st)
            if isinstance(raw_st, (int, float)) and not isinstance(raw_st, bool) and math.isfinite(raw_st)
            else idx * 3.0
        )
        et = (
            float(raw_et)
            if isinstance(raw_et, (int, float)) and not isinstance(raw_et, bool) and math.isfinite(raw_et)
            else (idx + 1) * 3.0
        )
        cleaned.append({"startTime": st, "endTime": et, "text": text[:220]})

    cleaned.sort(key=lambda c: c["startTime"])
    cleaned = cleaned[:40]
    if not cleaned:
        return _build_fallback_captions(chapters, safe_duration)

    normalized: list[VideoCaptionCue] = []
    for i, curr in enumerate(cleaned):
        prev_end = normalized[-1].endTime if normalized else 0.0
        start_time = round(max(prev_end, min(safe_duration - 0.5, curr["startTime"])), 1)
        next_start = cleaned[i + 1]["startTime"] if i + 1 < len(cleaned) else None
        raw_end = max(start_time + 0.8, curr["endTime"])
        bounded_end = (
            min(raw_end, next_start)
            if isinstance(next_start, (int, float)) and next_start > start_time + 0.6
            else raw_end
        )
        end_time = round(min(safe_duration, max(start_time + 0.5, bounded_end)), 1)
        if end_time <= start_time:
            continue
        normalized.append(
            VideoCaptionCue(
                id=f"cap-{len(normalized) + 1}",
                startTime=start_time,
                endTime=end_time,
                text=curr["text"],
            )
        )

    return normalized or _build_fallback_captions(chapters, safe_duration)


INLINE_VIDEO_MAX_BYTES = 12 * 1024 * 1024
FILES_API_VIDEO_MAX_BYTES = 75 * 1024 * 1024


async def _prepare_gemini_video_part(
    *,
    video_bytes: bytes | None,
    video_mime_type: str | None,
    display_name: str,
) -> tuple[dict[str, str] | None, str | None]:
    """Build a Gemini multimodal video input part (inline or uploaded via Files API)."""
    if not video_bytes or not is_gemini_configured():
        return (None, None)
    clean_mime = (video_mime_type or "").split(";")[0].strip() or "video/mp4"
    size = len(video_bytes)
    if size <= INLINE_VIDEO_MAX_BYTES:
        return (
            {
                "type": "video",
                "mime_type": clean_mime,
                "data": base64.b64encode(video_bytes).decode("ascii"),
            },
            None,
        )
    if size <= FILES_API_VIDEO_MAX_BYTES:
        uploaded = await upload_video_to_gemini(
            video_bytes, clean_mime, display_name=display_name
        )
        if uploaded:
            file_name, file_uri = uploaded
            return (
                {
                    "type": "video",
                    "mime_type": clean_mime,
                    "uri": file_uri,
                },
                file_name,
            )
    return (None, None)


def _format_knowledge_entries(matches: list[Any]) -> list[dict[str, Any]]:
    return [
        {
            "lesson": m.chunk.get("videoTitle"),
            "sourceType": m.chunk.get("sourceType"),
            "timestamp": m.chunk.get("timestamp"),
            "title": m.chunk.get("title"),
            "content": m.chunk.get("content"),
        }
        for m in matches
    ]


async def _synthesize_rag_video_faqs(
    *,
    title: str,
    description: str,
    category: str,
    target_age: str | None,
    therapy_goal: str | None,
    overview: str,
    chapters: list[Chapter],
    captions: list[VideoCaptionCue],
    video_part: dict[str, str] | None,
    frames: list[SceneSample],
    initial_rag: list[Any],
) -> list[dict[str, Any]] | None:
    """Second-pass RAG synthesis generating deep, video-specific caregiver FAQs."""
    if not is_gemini_configured():
        return None

    chapter_terms = " ".join(
        f"{c.title} {c.summary} {' '.join(b.label + ' ' + b.note for b in c.breakpoints)}"
        for c in chapters
    )
    caption_terms = " ".join(c.text for c in captions[:24])
    rag_query = f"{title} {category} {therapy_goal or ''} {overview} {chapter_terms} {caption_terms}"[:2000]

    try:
        deep_rag = await retrieve_relevant_knowledge(query=rag_query, top_k=8)
    except Exception:
        deep_rag = initial_rag

    seen_ids: set[str] = set()
    rag_entries: list[dict[str, Any]] = []
    for m in [*deep_rag, *initial_rag]:
        cid = str(m.chunk.get("id") or "")
        if cid and cid in seen_ids:
            continue
        if cid:
            seen_ids.add(cid)
        rag_entries.append(
            {
                "lesson": m.chunk.get("videoTitle"),
                "sourceType": m.chunk.get("sourceType"),
                "timestamp": m.chunk.get("timestamp"),
                "title": m.chunk.get("title"),
                "content": m.chunk.get("content"),
            }
        )

    evidence = {
        "title": title,
        "description": description,
        "category": category,
        "targetAge": target_age or "",
        "therapyGoal": therapy_goal or "",
        "videoOverview": overview,
        "chapters": [
            {
                "index": c.index,
                "startTime": c.startTime,
                "endTime": c.endTime,
                "title": c.title,
                "summary": c.summary,
                "keyPoints": c.keyPoints,
                "breakpoints": [
                    {"timestamp": b.timestamp, "label": b.label, "note": b.note}
                    for b in c.breakpoints
                ],
            }
            for c in chapters
        ],
        "captions": [
            {"startTime": c.startTime, "endTime": c.endTime, "text": c.text}
            for c in captions[:30]
        ],
        "retrievedRagKnowledge": rag_entries[:10],
    }

    faq_prompt = (
        f'Generate 6 to 8 deeply specific FAQs for the therapy video "{title}" strictly grounded in what actually happens '
        "in the video and the retrieved RAG clinical context.\n\n"
        "CORE FOCUS — FRAME EVERY FAQ AROUND THESE TWO PILLARS:\n"
        "1. WHAT THIS THERAPY EXERCISE TEACHES: Explain the exact developmental, communication, sensory, motor, or social skills "
        "taught by the exercise, why specific props/objects, gestures, spoken phrases, or timing cues at exact moments/timestamps "
        "(e.g., 0:08, Step 2) are used, and how each demonstrated step teaches the skill.\n"
        "2. WHAT LESSONS THE TARGETED CHILD WILL GET: Explain the concrete lessons, behaviors, and takeaways a child matching "
        f'the target profile (age: "{target_age or "children aged 3–10"}", goal: "{therapy_goal or category}") gains from watching and practicing '
        "each part of this video—what the child learns to notice, imitate, initiate, regulate, or carry over into daily life.\n\n"
        "STRICT QUALITY RULES:\n"
        "- NEVER write generic filler FAQs (no 'Which subscription plan includes...', 'How do I use webcam practice?', "
        "or vague 'What is this video about?' boilerplate).\n"
        "- EVERY question and answer MUST reference concrete objects/props, gestures, sensory setups, spoken phrases, "
        "or exact moments/timestamps directly observed in THIS uploaded video or its captions.\n"
        "- Include at least 2 FAQs directly answering what the exercise teaches (overall and in specific key steps) and "
        "at least 3 FAQs detailing the specific lessons and real-world skills the targeted child gains from those moments.\n"
        "- Write clear, warm, practical answers caregivers can immediately apply while practicing along with this exact video.\n\n"
        f"Extracted Video Evidence & RAG Context:\n{json.dumps(evidence)}"
    )

    parts: list[dict[str, str]] = [{"type": "text", "text": faq_prompt}]
    if video_part:
        parts.append(video_part)
    else:
        for frame in frames[:6]:
            inline_img = parse_data_url_to_inline_image(frame.thumbnailDataUrl or "")
            if inline_img:
                parts.append(
                    {
                        "type": "text",
                        "text": f"Frame at {format_timestamp(frame.timestamp)} ({frame.timestamp:.1f}s):",
                    }
                )
                parts.append(inline_img)

    res = await request_gemini_json(
        system_instruction=(
            "You are a senior Board Certified Behavior Analyst (BCBA) and developmental therapist creating deep, "
            "video-specific FAQs explaining what the therapy exercise teaches and what concrete lessons the targeted child gets. "
            "Every FAQ must be anchored to concrete visual scenes, props, spoken cues, and exact timestamps observed in this uploaded video "
            "plus retrieved RAG therapy guidance."
        ),
        input_content=parts,
        temperature=0.25,
        timeout_ms=60_000,
        schema={
            "type": "object",
            "properties": {
                "faqs": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "question": {"type": "string"},
                            "answer": {"type": "string"},
                        },
                        "required": ["question", "answer"],
                    },
                }
            },
            "required": ["faqs"],
        },
    )
    raw_faqs = res.get("faqs") if isinstance(res, dict) and isinstance(res.get("faqs"), list) else None
    return raw_faqs or None


async def analyze_video_content(
    *,
    title: str,
    description: str,
    category: str,
    subscription_type: SubscriptionTier | None = None,
    target_age: str | None = None,
    therapy_goal: str | None = None,
    file_name: str,
    duration: float,
    width: int,
    height: int,
    scene_samples: list[SceneSample],
    video_bytes: bytes | None = None,
    video_mime_type: str | None = None,
) -> dict[str, Any]:
    base = build_deterministic_video_analysis(
        title=title,
        description=description,
        category=category,
        subscription_type=subscription_type,
        target_age=target_age,
        therapy_goal=therapy_goal,
        file_name=file_name,
        duration=duration,
        width=width,
        height=height,
        scene_samples=scene_samples,
    )

    try:
        related_knowledge = await retrieve_relevant_knowledge(
            query=f"{title} {category} {therapy_goal or ''} {description}",
            top_k=6,
        )
    except Exception:
        related_knowledge = []

    safe_duration = round(max(4.0, float(duration or 30.0)), 1)
    payload = {
        "title": title,
        "description": description,
        "category": category,
        "subscriptionType": subscription_type or "basic",
        "targetAge": target_age or "",
        "therapyGoal": therapy_goal or "",
        "durationSeconds": safe_duration,
        "recommendedChapterCount": "3-4" if safe_duration < 20 else "4-5" if safe_duration < 60 else "5-6",
        "relatedTherapyKnowledgeRAG": _format_knowledge_entries(related_knowledge),
        "sceneTimeline": [
            {
                "timestamp": round(s.timestamp, 1),
                "motionDelta": round(s.deltaScore, 2),
                **({"audioEnergy": round(s.audioEnergy, 2)} if s.audioEnergy is not None else {}),
            }
            for s in scene_samples
        ],
    }

    parsed: dict[str, Any] | None = None
    frames = _pick_representative_frames(scene_samples, 8)
    video_part, uploaded_gemini_file = await _prepare_gemini_video_part(
        video_bytes=video_bytes,
        video_mime_type=video_mime_type,
        display_name=title or file_name,
    )

    try:
        if is_gemini_configured():
            modality_hint = (
                "the FULL UPLOADED VIDEO (audio + visual frames + motion)"
                if video_part
                else "the timestamped visual frames and scene motion/audio timeline"
            )
            prompt_text = (
                f"Carefully analyze this autism therapy video using {modality_hint}, metadata, and retrieved RAG therapy knowledge.\n\n"
                f"Your job is to inspect every detail seen and heard in the video and GENERATE directly from the video content and RAG context:\n"
                f"1) Specific overview naming visible therapy materials/props, actions, and coaching strategy; pacing; and 2-4 detectedTopics\n"
                f"2) 3 to 6 sequential chapters covering 0 to {safe_duration} seconds, each with accurate startTime, endTime, specific title, detailed summary referencing observed actions/props/dialogue, 2-3 keyPoints, AND 1 to 3 exact breakpoints inside [startTime, endTime] (each breakpoint with exact timestamp, concise cue label, and parent coaching note)\n"
                f"3) Time-synced closed captions (captions) covering 0 to {safe_duration} seconds in 2.5–5s subtitle segments transcribing/describing actual spoken words and key visual actions\n"
                f"4) 6 to 8 specific, non-generic FAQs structured around TWO core angles: (a) what this therapy exercise teaches "
                f"(the exact skills, sensory/motor/communication techniques, props, and prompts shown) and (b) what lessons the "
                f"targeted child will get (concrete learning outcomes, step-by-step takeaways for the target age/goal, and daily-life skills), "
                f"grounded in exact timestamps, props, verbal prompts, and demonstrations from this video plus RAG guidance (avoid generic plan/webcam FAQs).\n\n"
                f"Metadata, Timeline & RAG Knowledge:\n{json.dumps(payload)}"
            )

            gemini_parts: list[dict[str, str]] = [{"type": "text", "text": prompt_text}]
            if video_part:
                gemini_parts.append(video_part)
            for frame in frames:
                if not frame.thumbnailDataUrl:
                    continue
                inline_img = parse_data_url_to_inline_image(frame.thumbnailDataUrl)
                if not inline_img:
                    continue
                gemini_parts.append(
                    {
                        "type": "text",
                        "text": f"Video frame at {format_timestamp(frame.timestamp)} ({frame.timestamp:.1f}s, motionDelta={frame.deltaScore:.2f}):",
                    }
                )
                gemini_parts.append(inline_img)

            gemini_input: str | list[dict[str, str]] = (
                gemini_parts if len(gemini_parts) > 1 else prompt_text
            )
            parsed = await request_gemini_json(
                system_instruction=(
                    "You are an expert autism therapy video analyst and clinical coach using Multimodal Vision + Audio + RAG. "
                    "Examine the actual video (audio, speech, visual props, therapist/child actions, and frames) plus retrieved RAG therapy context. "
                    "Return strictly valid JSON with dynamic chapters, exact breakpoints, spoken/visual captions, and specific caregiver FAQs — never generic boilerplate."
                ),
                input_content=gemini_input,
                temperature=0.2,
                timeout_ms=90_000 if video_part else 45_000,
                schema={
                    "type": "object",
                    "properties": {
                        "overview": {"type": "string"},
                        "pacing": {"type": "string"},
                        "detectedTopics": {"type": "array", "items": {"type": "string"}},
                        "chapters": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "index": {"type": "integer"},
                                    "title": {"type": "string"},
                                    "summary": {"type": "string"},
                                    "startTime": {"type": "number"},
                                    "endTime": {"type": "number"},
                                    "keyPoints": {"type": "array", "items": {"type": "string"}},
                                    "breakpoints": {
                                        "type": "array",
                                        "items": {
                                            "type": "object",
                                            "properties": {
                                                "timestamp": {"type": "number"},
                                                "label": {"type": "string"},
                                                "note": {"type": "string"},
                                            },
                                            "required": ["timestamp", "label", "note"],
                                        },
                                    },
                                },
                                "required": [
                                    "index",
                                    "title",
                                    "summary",
                                    "startTime",
                                    "endTime",
                                    "keyPoints",
                                    "breakpoints",
                                ],
                            },
                        },
                        "captions": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "startTime": {"type": "number"},
                                    "endTime": {"type": "number"},
                                    "text": {"type": "string"},
                                },
                                "required": ["startTime", "endTime", "text"],
                            },
                        },
                        "faqs": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "question": {"type": "string"},
                                    "answer": {"type": "string"},
                                },
                                "required": ["question", "answer"],
                            },
                        },
                    },
                    "required": [
                        "overview",
                        "pacing",
                        "detectedTopics",
                        "chapters",
                        "captions",
                        "faqs",
                    ],
                },
            )

        if not parsed:
            parsed = await request_openai_json(
                temperature=0.3,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You structure child autism therapy videos using RAG knowledge and scene telemetry. "
                            "Return JSON: { overview, pacing, detectedTopics: string[], chapters: [{ index, title, summary, startTime, endTime, keyPoints: string[], breakpoints: [{ timestamp, label, note }] }], captions: [{ startTime, endTime, text }], faqs: [{ question, answer }] } "
                            "generating dynamic Chapters + Breakpoints + timed Captions covering 0..durationSeconds and 6-8 specific, non-generic FAQs explaining what the therapy exercise teaches and what lessons the targeted child will get."
                        ),
                    },
                    {"role": "user", "content": json.dumps(payload)},
                ],
            )

        if not parsed:
            return base

        generated_chapters = normalize_ai_chapters(
            ai_chapters=parsed.get("chapters") if isinstance(parsed.get("chapters"), list) else None,
            duration=safe_duration,
            scene_samples=scene_samples,
            fallback_chapters=base["chapters"],
        )
        generated_captions = normalize_ai_captions(
            ai_captions=parsed.get("captions") if isinstance(parsed.get("captions"), list) else None,
            duration=safe_duration,
            chapters=generated_chapters,
        )
        total_breakpoints = sum(len(ch.breakpoints) for ch in generated_chapters)
        resolved_overview = str(parsed.get("overview") or "").strip() or base["analysis"].overview

        deep_rag_faqs = await _synthesize_rag_video_faqs(
            title=title,
            description=description,
            category=category,
            target_age=target_age,
            therapy_goal=therapy_goal,
            overview=resolved_overview,
            chapters=generated_chapters,
            captions=generated_captions,
            video_part=video_part,
            frames=frames,
            initial_rag=related_knowledge,
        )
        stage1_faqs = parsed.get("faqs") if isinstance(parsed.get("faqs"), list) else None
        enhanced_faqs = _finalize_faq_list(
            deep_rag_faqs or stage1_faqs,
            base["faqs"],
        )

        base_analysis: VideoAnalysis = base["analysis"]
        raw_topics = parsed.get("detectedTopics")
        detected_topics = (
            [str(t).strip() for t in raw_topics if str(t).strip()][:4]
            if isinstance(raw_topics, list) and raw_topics
            else base_analysis.detectedTopics
        )

        updated_analysis = base_analysis.model_copy(
            update={
                "overview": resolved_overview,
                "pacing": str(parsed.get("pacing") or "").strip() or base_analysis.pacing,
                "totalBreakpoints": total_breakpoints,
                "detectedTopics": detected_topics or base_analysis.detectedTopics,
                "analysisMethod": "multimodal-ai",
                "captions": generated_captions,
            }
        )

        return {
            "chapters": generated_chapters,
            "analysis": updated_analysis,
            "faqs": enhanced_faqs,
        }
    finally:
        if uploaded_gemini_file:
            await delete_gemini_file(uploaded_gemini_file)
