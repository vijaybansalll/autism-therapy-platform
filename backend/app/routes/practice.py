"""Practice submission upload, comparison, admin grading, and streaming routes."""

from __future__ import annotations

import logging
import math
import uuid
from datetime import UTC, datetime
from typing import Any

from starlette.datastructures import UploadFile
from starlette.requests import Request
from starlette.routing import Route

from app.config import get_settings
from app.db.supabase_client import is_supabase_configured
from app.http.media_stream import stream_media_file
from app.http.responses import (
    api_error,
    api_json,
    handle_upload_error,
    read_form_data,
    read_json_body,
)
from app.models.domain import (
    TIER_TO_SCORE,
    PracticePatchRequest,
    PracticeSubmission,
    ValidationError,
    parse_safe_id,
    parse_scene_samples_json,
    score_to_rating_tier,
)
from app.services.practice_comparator import compare_practice_with_lesson
from app.storage.cloud_storage import PRACTICE_BUCKET, stream_from_cloud_storage
from app.storage.practice_store import (
    create_practice_submission,
    delete_practice_submission,
    get_practice_submission_by_id,
    list_practice_submissions,
    remove_practice_video_file,
    resolve_practice_file_path,
    save_practice_poster_image,
    save_practice_video_file,
    update_practice_submission,
)
from app.storage.videos_store import get_video_by_id

logger = logging.getLogger(__name__)


def _safe_duration(raw: Any, default: float = 10.0) -> float:
    try:
        val = float(raw)
        return max(1.0, val) if math.isfinite(val) and val > 0 else default
    except (TypeError, ValueError):
        return default


async def get_practice_list(request: Request):
    try:
        raw_vid = request.query_params.get("videoId")
        parsed_vid = parse_safe_id(raw_vid) if raw_vid else None
        submissions = await list_practice_submissions(video_id=parsed_vid)
        return api_json({"submissions": [s.model_dump() for s in submissions]})
    except Exception as exc:
        logger.exception("Failed to list practice submissions: %s", exc)
        return api_error("Failed to load practice submissions", 500)


async def post_practice(request: Request):
    try:
        ok_form, form_or_err = await read_form_data(request)
        if not ok_form:
            return form_or_err
        form = form_or_err  # type: ignore[assignment]

        file = form.get("file")
        raw_video_id = str(form.get("videoId") or "").strip()
        video_id = parse_safe_id(raw_video_id)
        learner_name = str(form.get("learnerName") or "").strip() or "Child Learner"
        notes = str(form.get("notes") or "").strip()
        duration = _safe_duration(form.get("duration"), 10.0)
        poster_data_url = str(form.get("posterDataUrl") or "").strip() or None

        if not isinstance(file, UploadFile):
            return api_error("Please record or attach a practice video.", 400)

        file_bytes = await file.read()
        file_size = len(file_bytes)
        settings = get_settings()
        if file_size == 0 or file_size > settings.max_upload_bytes:
            return api_error("Practice video size is out of allowed limits.", 413)

        if not video_id:
            return api_error("Invalid therapy lesson identifier.", 400)

        lesson = await get_video_by_id(video_id)
        if not lesson:
            return api_error("Selected therapy lesson was not found.", 404)

        practice_samples = parse_scene_samples_json(form.get("sceneSamples"))
        sub_id = f"pr-{uuid.uuid4().hex[:10]}"
        file_name = file.filename or "practice.webm"
        mime_type = file.content_type or "video/webm"
        stored_file_name = await save_practice_video_file(
            sub_id, file_name, file_bytes, mime_type
        )

        try:
            comparison = compare_practice_with_lesson(
                lesson=lesson,
                practice_duration=duration,
                practice_samples=practice_samples,
            )
            resolved_poster = await save_practice_poster_image(sub_id, poster_data_url)
            now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
            submission = PracticeSubmission(
                id=sub_id,
                videoId=lesson.id,
                videoTitle=lesson.title,
                learnerName=learner_name,
                notes=notes,
                fileName=file_name,
                mimeType=mime_type,
                fileSize=file_size,
                duration=duration,
                storedFileName=stored_file_name,
                posterDataUrl=resolved_poster,
                overallRating=comparison["overallRating"],  # type: ignore[arg-type]
                overallScore=comparison["overallScore"],  # type: ignore[arg-type]
                chapterRatings=comparison["chapterRatings"],  # type: ignore[arg-type]
                reviewedByAdmin=False,
                createdAt=now_iso,
                updatedAt=now_iso,
            )
            await create_practice_submission(submission)
            return api_json({"submission": submission.model_dump()}, status_code=201)
        except Exception:
            await remove_practice_video_file(stored_file_name, sub_id)
            raise
    except Exception as exc:
        logger.exception("Practice upload/comparison failed: %s", exc)
        return handle_upload_error(exc, "Failed to save and compare practice video.")


async def get_practice_item(request: Request):
    try:
        sub_id = parse_safe_id(request.path_params.get("raw_id"))
        if not sub_id:
            return api_error("Invalid submission ID", 400)
        submission = await get_practice_submission_by_id(sub_id)
        if not submission:
            return api_error("Submission not found", 404)
        return api_json({"submission": submission.model_dump()})
    except Exception as exc:
        logger.exception("Failed to fetch practice submission: %s", exc)
        return api_error("Failed to load practice submission.", 500)


async def patch_practice_item(request: Request):
    try:
        sub_id = parse_safe_id(request.path_params.get("raw_id"))
        if not sub_id:
            return api_error("Invalid submission ID", 400)

        ok, body = await read_json_body(request)
        if not ok:
            return body
        try:
            data = PracticePatchRequest.model_validate(body)
        except ValidationError as exc:
            return api_error("Invalid rating update", 400, exc.errors())

        now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        overrides_by_id = {
            item.chapterId: item for item in (data.chapterRatings or [])
        }
        admin_note_set = "adminNote" in data.model_fields_set

        def _apply(curr: PracticeSubmission) -> PracticeSubmission:
            next_ratings = []
            for cr in curr.chapterRatings:
                override = overrides_by_id.get(cr.chapterId)
                if not override:
                    next_ratings.append(cr)
                else:
                    next_ratings.append(
                        cr.model_copy(
                            update={
                                "rating": override.rating,
                                "matchScore": TIER_TO_SCORE[override.rating],
                                "feedback": (
                                    override.feedback.strip()
                                    if override.feedback and override.feedback.strip()
                                    else cr.feedback
                                ),
                            }
                        )
                    )
            overall_score = (
                round(sum(r.matchScore for r in next_ratings) / len(next_ratings))
                if next_ratings
                else curr.overallScore
            )
            return curr.model_copy(
                update={
                    "chapterRatings": next_ratings,
                    "overallScore": overall_score,
                    "overallRating": score_to_rating_tier(overall_score),
                    "reviewedByAdmin": True,
                    "adminNote": data.adminNote if admin_note_set else curr.adminNote,
                    "updatedAt": now_iso,
                }
            )

        updated = await update_practice_submission(sub_id, _apply)
        if not updated:
            return api_error("Submission not found", 404)
        return api_json({"submission": updated.model_dump()})
    except Exception as exc:
        logger.exception("Failed to update practice submission: %s", exc)
        return api_error("Failed to update practice submission", 500)


async def delete_practice_item(request: Request):
    try:
        sub_id = parse_safe_id(request.path_params.get("raw_id"))
        if not sub_id:
            return api_error("Invalid submission ID", 400)
        deleted = await delete_practice_submission(sub_id)
        if not deleted:
            return api_error("Submission not found", 404)
        return api_json({"ok": True})
    except Exception as exc:
        logger.exception("Failed to delete practice submission: %s", exc)
        return api_error("Failed to delete practice submission.", 500)


async def stream_practice_item(request: Request):
    try:
        sub_id = parse_safe_id(request.path_params.get("raw_id"))
        if not sub_id:
            return api_error("Invalid submission ID", 400)

        submission = await get_practice_submission_by_id(sub_id)
        if not submission:
            return api_error("Practice video not found", 404)

        content_type = submission.mimeType or "video/webm"
        if is_supabase_configured():
            cloud_res = await stream_from_cloud_storage(
                request=request,
                bucket=PRACTICE_BUCKET,
                object_path=submission.storedFileName,
                fallback_content_type=content_type,
            )
            if cloud_res is not None:
                return cloud_res

        return await stream_media_file(
            request=request,
            file_path=resolve_practice_file_path(submission.storedFileName),
            content_type=content_type,
        )
    except Exception as exc:
        logger.exception("Practice stream error: %s", exc)
        return api_error("Failed to stream practice video", 500)


routes = [
    Route("/api/practice", get_practice_list, methods=["GET"]),
    Route("/api/practice", post_practice, methods=["POST"]),
    Route("/api/practice/{raw_id}", get_practice_item, methods=["GET"]),
    Route("/api/practice/{raw_id}", patch_practice_item, methods=["PATCH"]),
    Route("/api/practice/{raw_id}", delete_practice_item, methods=["DELETE"]),
    Route("/api/practice/{raw_id}/stream", stream_practice_item, methods=["GET"]),
]
