"""AI support chat, audio transcription, and live webcam practice session analysis routes."""

from __future__ import annotations

import asyncio
import logging
import math
from typing import Any

from starlette.datastructures import UploadFile
from starlette.requests import Request
from starlette.routing import Route

from app.ai.gemini_client import (
    is_gemini_configured,
    parse_data_url_to_inline_image,
    request_gemini_json,
    transcribe_audio_with_gemini,
)
from app.ai.openai_client import (
    request_openai_json,
    transcribe_audio_with_openai,
)
from app.ai.rag_engine import (
    retrieve_relevant_knowledge,
    score_rag_overall_meaning_similarity,
    score_rag_visual_similarity,
)
from app.ai.support_engine import generate_ai_support_reply
from app.config import get_settings
from app.http.responses import api_error, api_json, read_form_data, read_json_body
from app.models.domain import (
    PracticeMismatchItem,
    PracticeSessionRequest,
    SupportRequest,
    ValidationError,
    is_improper_practice_checkpoint,
    score_to_rating_tier,
)
from app.storage.videos_store import get_video_by_id
from app.utils.formatters import format_timestamp

logger = logging.getLogger(__name__)


def _clamp_percent(value: Any, fallback: float) -> int:
    if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
        return round(max(0.0, min(100.0, float(value))))
    return round(fallback)


async def post_ai_support(request: Request):
    try:
        ok, body = await read_json_body(request)
        if not ok:
            return body
        try:
            parsed = SupportRequest.model_validate(body)
        except ValidationError as exc:
            return api_error("Invalid AI support request", 400, exc.errors())

        video = await get_video_by_id(parsed.videoId)
        if not video:
            return api_error("Video not found", 404)

        result = await generate_ai_support_reply(
            video=video,
            message=parsed.message,
            images=parsed.images,
            current_time=parsed.currentTime,
            history=[{"role": h.role, "content": h.content} for h in parsed.history],
            practice_session=parsed.practiceSession,
        )
        return api_json(result)
    except Exception as exc:
        logger.exception("AI support error: %s", exc)
        return api_error("Failed to generate AI support response", 500)


async def post_ai_transcribe(request: Request):
    try:
        ok_form, form_or_err = await read_form_data(request)
        if not ok_form:
            return api_json({"transcript": "", "transcribed": False, "reason": "error"}, status_code=500)
        form = form_or_err  # type: ignore[assignment]
        audio = form.get("audio")

        if not isinstance(audio, UploadFile):
            return api_error("No audio clip received.", 400)

        audio_bytes = await audio.read()
        if len(audio_bytes) == 0:
            return api_error("No audio clip received.", 400)

        settings = get_settings()
        if len(audio_bytes) > settings.max_audio_bytes:
            return api_error("Audio clip exceeds maximum allowed size.", 413)

        mime_type = audio.content_type
        if is_gemini_configured():
            gemini_result = await transcribe_audio_with_gemini(audio_bytes, mime_type)
            if gemini_result.get("transcribed") or not settings.openai_api_key:
                return api_json(gemini_result)

        result = await transcribe_audio_with_openai(
            audio_bytes, audio.filename or "voice-input.webm", mime_type
        )
        return api_json(result)
    except Exception as exc:
        logger.exception("Audio transcription error: %s", exc)
        return api_json(
            {"transcript": "", "transcribed": False, "reason": "error"},
            status_code=500,
        )


async def post_ai_practice_session(request: Request):
    try:
        ok, body = await read_json_body(request)
        if not ok:
            return body
        try:
            parsed = PracticeSessionRequest.model_validate(body)
        except ValidationError:
            return api_error("Invalid practice session payload", 400)

        base_analysis = parsed.analysis
        if not base_analysis.mismatches:
            return api_json({"analysis": base_analysis.model_dump()})

        video = await get_video_by_id(base_analysis.videoId)
        if not video:
            return api_json({"analysis": base_analysis.model_dump()})

        mismatch_queries = " ".join(
            f"{m.chapterTitle} {m.breakpointLabel or ''} {m.issue}".strip()
            for m in base_analysis.mismatches
        )
        try:
            rag_context = await retrieve_relevant_knowledge(
                query=mismatch_queries or video.title,
                active_video=video,
                top_k=6,
            )
        except Exception:
            rag_context = []

        caption_excerpt = "\n".join(
            f"- [{format_timestamp(c.startTime)}–{format_timestamp(c.endTime)}] {c.text}"
            for c in (video.analysis.captions or [])[:24]
        )
        rag_block = "\n".join(
            f"- [{format_timestamp(float(m.chunk.get('timestamp') or 0))}] {m.chunk.get('title')}: {m.chunk.get('content')}"
            for m in rag_context
        )
        steps_block = "\n".join(
            f"Step {c.index} ({format_timestamp(c.startTime)}-{format_timestamp(c.endTime)}): {c.title} — {c.summary} | Breakpoints: "
            + (
                ", ".join(f"{format_timestamp(b.timestamp)} ({b.label})" for b in c.breakpoints)
                or "start"
            )
            for c in video.chapters
        )
        faq_excerpt = "\n".join(
            f"- {f.question} {f.answer}" for f in (video.faqs or [])[:6]
        )
        overall_meaning_block = (
            f"Title: {video.title}\n"
            f"Category: {video.category}\n"
            f"Target Age: {video.targetAge or 'General child learners'}\n"
            f"Therapy Goal: {video.therapyGoal or video.description or video.analysis.overview}\n"
            f"Overview: {video.analysis.overview}"
            + (f"\nWhat This Exercise Teaches (FAQs):\n{faq_excerpt}" if faq_excerpt else "")
        )
        checkpoints = base_analysis.mismatches[:6]
        pairs_block = "\n".join(
            f"#{i + 1} at {format_timestamp(m.timestamp)} (Step {m.chapterIndex}: {m.chapterTitle}, "
            f'Breakpoint: "{m.breakpointLabel or "Checkpoint"}", video movement={m.videoMovement if m.videoMovement is not None else "n/a"}%, '
            f"webcam movement={m.webcamMovement if m.webcamMovement is not None else 'n/a'}%, movement match={m.alignmentScore}%)"
            for i, m in enumerate(checkpoints)
        )

        comparison_prompt = (
            f'Analyze and visually compare the learner\'s WEBCAM practice snapshots against the ACTUAL THERAPY VIDEO breakpoint snapshots for "{video.title}".\n'
            f"Therapy Video Overall Meaning & Goal:\n{overall_meaning_block}\n\n"
            f"Retrieved Therapy Guidance (RAG):\n{rag_block}\n\n"
            f"{f'Timed Video Captions:{chr(10)}{caption_excerpt}{chr(10)}' if caption_excerpt else ''}"
            f"Therapy Steps & Breakpoints:\n{steps_block}\n\n"
            f"Captured Breakpoint Pairs ({len(checkpoints)} checkpoints, motion baseline: {base_analysis.overallScore}%):\n{pairs_block}\n\n"
            "Evaluate BOTH the OVERALL MEANING similarity of the practice webcam session and each numbered checkpoint:\n"
            "0) OVERALL MEANING CHECK (`isOverallMeaningSimilar`, `overallMeaningSimilarity`, `overallWebcamMeaning`): "
            "Look across ALL webcam snapshots together. Is the learner's practice webcam video conveying the SAME or SIMILAR overall meaning, "
            "therapy purpose, and activity as the therapy video (even if timing, camera angle, or room props differ slightly)? "
            "Score `overallMeaningSimilarity` from 0 to 100 accordingly (0 if completely unrelated/idle/absent; 15-40 if weakly related; "
            "45-74 if similar overall meaning and therapy intent; 75-100 if clearly performing the same overall therapy exercise and meaning). "
            "Summarize what the webcam practice session is doing overall in `overallWebcamMeaning`.\n"
            "1) CRITICAL SIMILARITY CHECK (`isSameActivity`): Is the person in the WEBCAM snapshot genuinely performing the SAME or SIMILAR therapy activity, posture, and objects/actions shown in the THERAPY VIDEO snapshot? If the webcam shows an unrelated activity, empty room, idle sitting without attempting the step, or missing the demonstrated actions/props, set `isSameActivity: false` and `visualMatchPercentage: 0`.\n"
            "2) Identify visible therapy objects/elements, posture, gaze, and hand/body activity in each image (`webcamVisualSummary` & `videoVisualSummary`).\n"
            "3) List `matchedElements` (shared objects/actions truly visible in BOTH images; empty `[]` if unrelated) and `missingElements` (specific mistakes or missing objects/actions in the webcam compared to the therapy video).\n"
            "4) Score `visualMatchPercentage` strictly (0 if unrelated / different activity; 5-30 if same setting but key therapy actions/objects are wrong or missing; 40-70 if partially aligned; 75-100 ONLY if posture, objects, and demonstrated actions clearly match).\n"
            "5) In `issue`, specifically point out the mistakes the user made at this timestamp (what the video demonstrates vs what the user actually did on camera), and give 2-3 clear `improvementPoints`."
        )

        ai_data: dict[str, Any] | None = None
        if is_gemini_configured():
            gemini_parts: list[dict[str, str]] = [{"type": "text", "text": comparison_prompt}]
            for i, m in enumerate(checkpoints):
                ts = format_timestamp(m.timestamp)
                bp_title = m.breakpointLabel or m.chapterTitle
                cam_img = parse_data_url_to_inline_image(m.webcamSnapshot)
                if cam_img:
                    gemini_parts.append(
                        {
                            "type": "text",
                            "text": f"Checkpoint #{i + 1} ({ts} · Step {m.chapterIndex}: {bp_title}) — WEBCAM PRACTICE SNAPSHOT:",
                        }
                    )
                    gemini_parts.append(cam_img)
                if m.videoSnapshot:
                    vid_img = parse_data_url_to_inline_image(m.videoSnapshot)
                    if vid_img:
                        gemini_parts.append(
                            {
                                "type": "text",
                                "text": f"Checkpoint #{i + 1} ({ts} · Step {m.chapterIndex}: {bp_title}) — ACTUAL THERAPY VIDEO BREAKPOINT SNAPSHOT:",
                            }
                        )
                        gemini_parts.append(vid_img)

            ai_data = await request_gemini_json(
                system_instruction=(
                    "You are a strict yet encouraging autism therapy visual coach comparing a learner's WEBCAM practice snapshots against ACTUAL THERAPY VIDEO frames. "
                    "First assess whether the overall meaning and therapy purpose of the webcam video is the same or similar to the therapy video (`isOverallMeaningSimilar` and `overallMeaningSimilarity` 0-100). "
                    "Never award match points for unrelated webcam scenes: whenever the webcam is not performing the same or similar therapy activity/posture/objects shown in the video, set isOverallMeaningSimilar=false, overallMeaningSimilarity=0, isSameActivity=false, and visualMatchPercentage=0. "
                    "Write `summary` (1-2 clear everyday sentences explaining how closely the webcam practice matched the therapy video's meaning and main tips) and `overallImprovementPoints` (2-3 actionable tips) in plain, parent-friendly language without technical terms like telemetry, RAG, vectors, or embeddings."
                ),
                input_content=gemini_parts,
                temperature=0.2,
                schema={
                    "type": "object",
                    "properties": {
                        "isOverallMeaningSimilar": {"type": "boolean"},
                        "overallMeaningSimilarity": {"type": "integer"},
                        "overallWebcamMeaning": {"type": "string"},
                        "summary": {"type": "string"},
                        "overallImprovementPoints": {
                            "type": "array",
                            "items": {"type": "string"},
                        },
                        "items": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "index": {"type": "integer"},
                                    "isSameActivity": {"type": "boolean"},
                                    "visualMatchPercentage": {"type": "integer"},
                                    "webcamVisualSummary": {"type": "string"},
                                    "videoVisualSummary": {"type": "string"},
                                    "matchedElements": {"type": "array", "items": {"type": "string"}},
                                    "missingElements": {"type": "array", "items": {"type": "string"}},
                                    "issue": {"type": "string"},
                                    "suggestion": {"type": "string"},
                                    "improvementPoints": {"type": "array", "items": {"type": "string"}},
                                },
                                "required": [
                                    "index",
                                    "isSameActivity",
                                    "visualMatchPercentage",
                                    "webcamVisualSummary",
                                    "videoVisualSummary",
                                    "matchedElements",
                                    "missingElements",
                                    "issue",
                                    "improvementPoints",
                                ],
                            },
                        },
                    },
                    "required": [
                        "isOverallMeaningSimilar",
                        "overallMeaningSimilarity",
                        "overallWebcamMeaning",
                        "summary",
                        "overallImprovementPoints",
                        "items",
                    ],
                },
            )

        if not ai_data:
            content_parts: list[dict[str, Any]] = [{"type": "text", "text": comparison_prompt}]
            for i, m in enumerate(checkpoints):
                ts = format_timestamp(m.timestamp)
                if m.webcamSnapshot.startswith("data:image/"):
                    content_parts.append(
                        {"type": "text", "text": f"Checkpoint #{i + 1} ({ts}) WEBCAM SNAPSHOT:"}
                    )
                    content_parts.append(
                        {"type": "image_url", "image_url": {"url": m.webcamSnapshot}}
                    )
                if m.videoSnapshot and m.videoSnapshot.startswith("data:image/"):
                    content_parts.append(
                        {
                            "type": "text",
                            "text": f"Checkpoint #{i + 1} ({ts}) ACTUAL THERAPY VIDEO SNAPSHOT:",
                        }
                    )
                    content_parts.append(
                        {"type": "image_url", "image_url": {"url": m.videoSnapshot}}
                    )
            ai_data = await request_openai_json(
                temperature=0.2,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are a strict yet encouraging autism therapy visual coach comparing webcam snapshots vs. therapy video frames. "
                            "Evaluate whether the overall meaning of the webcam practice video is the same or similar to the therapy video (`isOverallMeaningSimilar`, `overallMeaningSimilarity` 0-100, `overallWebcamMeaning`). "
                            "If the webcam is not performing the same or similar therapy activity/objects/actions as the therapy video, set isOverallMeaningSimilar=false, overallMeaningSimilarity=0, isSameActivity=false, and visualMatchPercentage=0. "
                            "Return JSON: { isOverallMeaningSimilar, overallMeaningSimilarity, overallWebcamMeaning, summary, overallImprovementPoints: string[], items: [{ index, isSameActivity, visualMatchPercentage, "
                            "webcamVisualSummary, videoVisualSummary, matchedElements: string[], missingElements: string[], "
                            "issue, suggestion, improvementPoints: string[] }] }."
                        ),
                    },
                    {"role": "user", "content": content_parts},
                ],
            )

        if not ai_data:
            return api_json({"analysis": base_analysis.model_dump()})

        items_list = ai_data.get("items") if isinstance(ai_data.get("items"), list) else []

        async def _enrich(idx: int, m: PracticeMismatchItem) -> tuple[PracticeMismatchItem, bool]:
            match = next(
                (it for it in items_list if isinstance(it, dict) and it.get("index") == idx + 1),
                None,
            )
            raw_pts = match.get("improvementPoints") if match else None
            clean_pts = (
                [str(p).strip() for p in raw_pts if str(p).strip()][:4]
                if isinstance(raw_pts, list)
                else []
            )
            fallback_pts = (
                m.improvementPoints if m.improvementPoints else [m.suggestion]
            )
            final_pts = clean_pts or fallback_pts

            matched_el = (
                [str(e).strip() for e in match.get("matchedElements", []) if str(e).strip()][:6]
                if match and isinstance(match.get("matchedElements"), list)
                else []
            )
            missing_el = (
                [str(e).strip() for e in match.get("missingElements", []) if str(e).strip()][:6]
                if match and isinstance(match.get("missingElements"), list)
                else []
            )

            raw_visual = _clamp_percent(
                match.get("visualMatchPercentage") if match else None,
                m.alignmentScore,
            )
            explicit_unrelated = bool(match is not None and match.get("isSameActivity") is False)
            inferred_unrelated = bool(
                match is not None and raw_visual <= 12 and not matched_el
            )
            is_unrelated = explicit_unrelated or inferred_unrelated

            visual_match = 0 if is_unrelated else raw_visual
            cam_summary_parts = [
                str(match.get("webcamVisualSummary") or "").strip() if match else "",
                f"Shared elements: {', '.join(matched_el)}." if matched_el else "",
            ]
            cam_summary = " ".join(p for p in cam_summary_parts if p)
            vid_summary = (
                (str(match.get("videoVisualSummary") or "").strip() if match else "")
                or f"{m.chapterTitle} {m.breakpointLabel or ''}".strip()
            )

            if is_unrelated:
                rag_score = 0
                combined_score = 0
            else:
                if cam_summary:
                    try:
                        rag_score = await score_rag_visual_similarity(
                            video=video,
                            webcam_summary=cam_summary,
                            video_summary=vid_summary,
                            chapter_index=m.chapterIndex,
                        )
                    except Exception:
                        rag_score = visual_match
                else:
                    rag_score = visual_match

                combined_score = round(
                    max(
                        0.0,
                        min(
                            100.0,
                            visual_match * 0.5 + rag_score * 0.3 + m.alignmentScore * 0.2,
                        ),
                    )
                )

            item = m.model_copy(
                update={
                    "alignmentScore": combined_score,
                    "visualMatchScore": visual_match,
                    "ragSimilarityScore": rag_score,
                    "matchedElements": matched_el or None,
                    "missingElements": missing_el or None,
                    "issue": (str(match.get("issue") or "").strip() if match else "") or m.issue,
                    "suggestion": (
                        (str(match.get("suggestion") or "").strip() if match else "")
                        or final_pts[0]
                        or m.suggestion
                    ),
                    "improvementPoints": final_pts,
                }
            )
            return (item, not is_unrelated)

        enriched_pairs = await asyncio.gather(
            *[_enrich(idx, m) for idx, m in enumerate(base_analysis.mismatches)]
        )
        enriched_list = [pair[0] for pair in enriched_pairs]
        same_flags = [pair[1] for pair in enriched_pairs]

        if enriched_list:
            unrelated_count = sum(1 for same in same_flags if not same)
            avg_visual = sum(
                m.visualMatchScore if m.visualMatchScore is not None else m.alignmentScore
                for m in enriched_list
            ) / len(enriched_list)
            raw_meaning_sim = ai_data.get("overallMeaningSimilarity")
            has_meaning_sim = (
                isinstance(raw_meaning_sim, (int, float))
                and not isinstance(raw_meaning_sim, bool)
                and math.isfinite(raw_meaning_sim)
            )
            explicit_meaning_unrelated = ai_data.get("isOverallMeaningSimilar") is False or (
                has_meaning_sim and _clamp_percent(raw_meaning_sim, 0) == 0
            )
            session_is_unrelated = (
                explicit_meaning_unrelated
                or unrelated_count > len(enriched_list) / 2
                or avg_visual <= 12
            )
            if session_is_unrelated:
                enriched_list = [
                    m.model_copy(
                        update={
                            "alignmentScore": 0,
                            "visualMatchScore": 0,
                            "ragSimilarityScore": 0,
                        }
                    )
                    for m in enriched_list
                ]
                overall_score = 0
            else:
                checkpoint_avg = sum(m.alignmentScore for m in enriched_list) / len(enriched_list)
                if has_meaning_sim:
                    ai_meaning_pct = _clamp_percent(raw_meaning_sim, checkpoint_avg)
                    webcam_meaning_text = str(ai_data.get("overallWebcamMeaning") or "").strip()
                    if webcam_meaning_text:
                        try:
                            overall_rag_pct = await score_rag_overall_meaning_similarity(
                                video=video,
                                webcam_meaning_summary=webcam_meaning_text,
                            )
                            meaning_score = ai_meaning_pct * 0.72 + overall_rag_pct * 0.28
                        except Exception:
                            meaning_score = float(ai_meaning_pct)
                    else:
                        meaning_score = float(ai_meaning_pct)
                    overall_score = round(
                        max(0.0, min(100.0, meaning_score * 0.65 + checkpoint_avg * 0.35))
                    )
                else:
                    overall_score = round(checkpoint_avg)
        else:
            overall_score = round(base_analysis.overallScore)

        improper = [
            m
            for m in enriched_list
            if is_improper_practice_checkpoint(m.alignmentScore, m.missingElements)
        ][:4]
        if overall_score == 0 and not improper and enriched_list:
            improper = enriched_list[:4]

        raw_overall_pts = ai_data.get("overallImprovementPoints")
        overall_pts = (
            [str(p).strip() for p in raw_overall_pts if str(p).strip()][:4]
            if isinstance(raw_overall_pts, list) and raw_overall_pts
            else base_analysis.improvementPoints
        )
        ai_summary = str(ai_data.get("summary") or "").strip()
        if not improper:
            concise_summary = (
                f"Great job! Your practice matched the video well ({overall_score}% match)."
            )
        elif ai_summary:
            concise_summary = ai_summary
        elif overall_score == 0:
            first_issue = improper[0].issue
            concise_summary = (
                f"0% match: Your webcam practice did not match the therapy video activity. {first_issue}"
            )
        else:
            concise_summary = base_analysis.summary

        updated_analysis = base_analysis.model_copy(
            update={
                "overallScore": overall_score,
                "overallRating": score_to_rating_tier(overall_score),
                "summary": concise_summary,
                "improvementPoints": overall_pts,
                "mismatches": improper,
            }
        )
        return api_json({"analysis": updated_analysis.model_dump()})
    except Exception as exc:
        logger.exception("Practice session analysis failed: %s", exc)
        return api_error("Failed to review practice session", 500)


routes = [
    Route("/api/ai/support", post_ai_support, methods=["POST"]),
    Route("/api/ai/transcribe", post_ai_transcribe, methods=["POST"]),
    Route("/api/ai/practice-session", post_ai_practice_session, methods=["POST"]),
]
