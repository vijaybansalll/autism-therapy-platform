"""Therapy videos CRUD, cloud upload URL preparation, analysis, and byte-range streaming."""

from __future__ import annotations

import logging
import math
import os
import uuid
from datetime import UTC, datetime
from typing import Any

from starlette.datastructures import UploadFile
from starlette.requests import Request
from starlette.routing import Route

from app.ai.rag_engine import index_video_for_rag, remove_video_from_rag
from app.ai.video_analyzer import FILES_API_VIDEO_MAX_BYTES, analyze_video_content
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
    ALLOWED_VIDEO_EXTENSIONS_RE,
    CloudVideoMetadataRequest,
    SceneSample,
    UploadUrlRequest,
    ValidationError,
    VideoPatchRequest,
    VideoRecord,
    normalize_subscription_tier,
    parse_safe_id,
    parse_scene_samples_json,
)
from app.storage.cloud_storage import (
    VIDEOS_BUCKET,
    create_signed_cloud_upload_url,
    download_cloud_object,
    stream_from_cloud_storage,
)
from app.storage.paths import sanitize_upload_extension
from app.storage.videos_store import (
    create_video_record,
    delete_video_record,
    get_video_by_id,
    list_videos,
    list_videos_for_ui,
    remove_uploaded_video_file,
    resolve_video_file_path,
    save_uploaded_video_file,
    save_video_poster_image,
    update_video_record,
)
from app.utils.formatters import title_from_file_name

logger = logging.getLogger(__name__)


def _safe_float(raw: Any, default: float) -> float:
    try:
        val = float(raw)
        return val if math.isfinite(val) and val > 0 else default
    except (TypeError, ValueError):
        return default


def _safe_int(raw: Any, default: int) -> int:
    try:
        val = float(raw)
        return max(0, int(val)) if math.isfinite(val) else default
    except (TypeError, ValueError):
        return default


async def _load_video_bytes_for_analysis(
    stored_file_name: str,
    file_size: int | None = None,
) -> bytes | None:
    if file_size is not None and file_size > FILES_API_VIDEO_MAX_BYTES:
        return None
    local_path = resolve_video_file_path(stored_file_name)
    try:
        if local_path.is_file() and local_path.stat().st_size <= FILES_API_VIDEO_MAX_BYTES:
            return local_path.read_bytes()
    except OSError:
        pass
    if is_supabase_configured():
        return await download_cloud_object(
            bucket=VIDEOS_BUCKET,
            object_path=stored_file_name,
            max_bytes=FILES_API_VIDEO_MAX_BYTES,
        )
    return None


async def _analyze_and_persist_video(
    *,
    video_id: str,
    stored_file_name: str,
    file_name: str,
    mime_type: str,
    file_size: int,
    raw_title: str | None = None,
    description: str | None = None,
    category: str | None = None,
    subscription_type: str | None = None,
    target_age: str | None = None,
    therapy_goal: str | None = None,
    duration: float | None = None,
    width: int | None = None,
    height: int | None = None,
    published: bool = False,
    poster_data_url: str | None = None,
    scene_samples: list[SceneSample] | None = None,
    video_bytes: bytes | None = None,
) -> VideoRecord:
    title = (raw_title or "").strip() or title_from_file_name(file_name) or "Uploaded Video"
    clean_description = (description or "").strip()
    clean_category = (category or "").strip() or "Therapy & Coaching"
    sub_tier = normalize_subscription_tier(subscription_type)
    clean_age = (target_age or "").strip() or None
    clean_goal = (therapy_goal or "").strip() or None
    safe_duration = max(1.0, float(duration or 30.0))
    safe_width = max(0, int(width if width is not None else 1280))
    safe_height = max(0, int(height if height is not None else 720))
    samples = scene_samples or []

    resolved_bytes = video_bytes
    if resolved_bytes is None:
        resolved_bytes = await _load_video_bytes_for_analysis(stored_file_name, file_size)

    analyzed = await analyze_video_content(
        title=title,
        description=clean_description,
        category=clean_category,
        subscription_type=sub_tier,
        target_age=clean_age,
        therapy_goal=clean_goal,
        file_name=file_name,
        duration=safe_duration,
        width=safe_width,
        height=safe_height,
        scene_samples=samples,
        video_bytes=resolved_bytes,
        video_mime_type=mime_type or "video/mp4",
    )

    chapters = analyzed["chapters"]
    first_thumb = chapters[0].thumbnailDataUrl if chapters else None
    resolved_poster = await save_video_poster_image(
        video_id, poster_data_url or first_thumb
    )

    now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
    record = VideoRecord(
        id=video_id,
        title=title,
        description=clean_description,
        category=clean_category,
        subscriptionType=sub_tier,
        targetAge=clean_age,
        therapyGoal=clean_goal,
        faqs=analyzed["faqs"],
        fileName=file_name,
        mimeType=mime_type or "video/mp4",
        fileSize=file_size,
        duration=safe_duration,
        width=safe_width,
        height=safe_height,
        storedFileName=stored_file_name,
        posterDataUrl=resolved_poster,
        status="ready",
        published=bool(published),
        createdAt=now_iso,
        updatedAt=now_iso,
        analysis=analyzed["analysis"],
        chapters=chapters,
        sceneSamples=samples,
    )

    created = await create_video_record(record)
    try:
        await index_video_for_rag(created)
    except Exception as exc:
        logger.warning("RAG indexing skipped on upload: %s", exc)
    return created


async def get_videos(request: Request):
    try:
        published_only = request.query_params.get("published") == "true"
        ui_mode = request.query_params.get("ui") == "true"
        if ui_mode:
            videos = await list_videos_for_ui(published_only=published_only)
        else:
            videos = await list_videos(published_only=published_only)
        return api_json({"videos": [v.model_dump() for v in videos]})
    except Exception as exc:
        logger.exception("Failed to list videos: %s", exc)
        return api_error("Failed to load videos", 500)


async def post_video_upload_url(request: Request):
    try:
        ok, body = await read_json_body(request)
        if not ok:
            return body
        try:
            parsed = UploadUrlRequest.model_validate(body)
        except ValidationError as exc:
            return api_error("Invalid upload metadata.", 400, exc.errors())

        is_video_mime = bool(parsed.contentType and parsed.contentType.startswith("video/"))
        if not is_video_mime and not ALLOWED_VIDEO_EXTENSIONS_RE.search(parsed.fileName):
            return api_error("Unsupported video format.", 400)

        settings = get_settings()
        if parsed.fileSize > settings.max_upload_bytes:
            max_mb = round(settings.max_upload_bytes / (1024 * 1024))
            return api_error(
                f"Video file must be between 1 byte and {max_mb} MB.",
                413,
            )

        if not is_supabase_configured():
            return api_json({"cloudUpload": False})

        video_id = uuid.uuid4().hex[:12]
        ext = sanitize_upload_extension(parsed.fileName, ".mp4")
        stored_file_name = f"{video_id}{ext}"
        signed = await create_signed_cloud_upload_url(
            bucket=VIDEOS_BUCKET,
            object_path=stored_file_name,
        )
        return api_json(
            {
                "cloudUpload": True,
                "id": video_id,
                "storedFileName": stored_file_name,
                "signedUrl": signed["signedUrl"],
                "token": signed["token"],
            }
        )
    except Exception as exc:
        logger.exception("Failed to create video upload URL: %s", exc)
        return api_error("Failed to prepare cloud video upload.", 500)


async def post_video(request: Request):
    try:
        content_type = request.headers.get("content-type") or ""
        settings = get_settings()
        max_mb = round(settings.max_upload_bytes / (1024 * 1024))

        if "application/json" in content_type:
            if not is_supabase_configured():
                return api_error(
                    "Direct cloud upload completion requires Supabase configuration.",
                    400,
                )
            ok, body = await read_json_body(request)
            if not ok:
                return body
            try:
                data = CloudVideoMetadataRequest.model_validate(body)
            except ValidationError as exc:
                return api_error("Invalid video metadata.", 400, exc.errors())

            video_id = parse_safe_id(data.id)
            safe_stored_name = os.path.basename(data.storedFileName)
            if (
                not video_id
                or safe_stored_name != data.storedFileName
                or not safe_stored_name.startswith(f"{video_id}.")
            ):
                return api_error("Invalid uploaded video reference.", 400)

            if data.fileSize > settings.max_upload_bytes:
                return api_error(
                    f"Video file must be between 1 byte and {max_mb} MB.",
                    413,
                )

            try:
                record = await _analyze_and_persist_video(
                    video_id=video_id,
                    stored_file_name=safe_stored_name,
                    file_name=data.fileName,
                    mime_type=data.mimeType or "video/mp4",
                    file_size=int(data.fileSize),
                    raw_title=data.title,
                    description=data.description,
                    category=data.category,
                    subscription_type=data.subscriptionType,
                    target_age=data.targetAge,
                    therapy_goal=data.therapyGoal,
                    duration=data.duration,
                    width=int(data.width) if data.width is not None else None,
                    height=int(data.height) if data.height is not None else None,
                    published=bool(data.published),
                    poster_data_url=data.posterDataUrl,
                    scene_samples=data.sceneSamples or [],
                )
                return api_json({"video": record.model_dump()}, status_code=201)
            except Exception:
                await remove_uploaded_video_file(safe_stored_name, video_id)
                raise

        ok_form, form_or_err = await read_form_data(request)
        if not ok_form:
            return form_or_err
        form = form_or_err  # type: ignore[assignment]
        file = form.get("file")

        if not isinstance(file, UploadFile):
            return api_error("Please attach a valid video file.", 400)

        file_name = file.filename or "video.mp4"
        file_mime = file.content_type or ""
        if not file_mime.startswith("video/") and not ALLOWED_VIDEO_EXTENSIONS_RE.search(file_name):
            return api_error("Unsupported video format.", 400)

        file_bytes = await file.read()
        file_size = len(file_bytes)
        if file_size == 0 or file_size > settings.max_upload_bytes:
            return api_error(
                f"Video file must be between 1 byte and {max_mb} MB.",
                413,
            )

        video_id = uuid.uuid4().hex[:12]
        mime_type = file_mime or "video/mp4"
        stored_file_name = await save_uploaded_video_file(
            video_id, file_name, file_bytes, mime_type
        )

        try:
            poster_raw = str(form.get("posterDataUrl") or "").strip() or None
            record = await _analyze_and_persist_video(
                video_id=video_id,
                stored_file_name=stored_file_name,
                file_name=file_name,
                mime_type=mime_type,
                file_size=file_size,
                raw_title=str(form.get("title") or ""),
                description=str(form.get("description") or ""),
                category=str(form.get("category") or ""),
                subscription_type=str(form.get("subscriptionType") or ""),
                target_age=str(form.get("targetAge") or ""),
                therapy_goal=str(form.get("therapyGoal") or ""),
                duration=_safe_float(form.get("duration"), 30.0),
                width=_safe_int(form.get("width"), 1280),
                height=_safe_int(form.get("height"), 720),
                published=str(form.get("published") or "false") == "true",
                poster_data_url=poster_raw,
                scene_samples=parse_scene_samples_json(form.get("sceneSamples")),
                video_bytes=file_bytes,
            )
            return api_json({"video": record.model_dump()}, status_code=201)
        except Exception:
            await remove_uploaded_video_file(stored_file_name, video_id)
            raise
    except Exception as exc:
        logger.exception("Video upload/analysis error: %s", exc)
        return handle_upload_error(exc, "Failed to upload and analyze video.")


async def get_video(request: Request):
    try:
        video_id = parse_safe_id(request.path_params.get("raw_id"))
        if not video_id:
            return api_error("Invalid video ID", 400)
        video = await get_video_by_id(video_id)
        if not video:
            return api_error("Video not found", 404)
        return api_json({"video": video.model_dump()})
    except Exception as exc:
        logger.exception("Failed to fetch video: %s", exc)
        return api_error("Failed to load video.", 500)


async def patch_video(request: Request):
    try:
        video_id = parse_safe_id(request.path_params.get("raw_id"))
        if not video_id:
            return api_error("Invalid video ID", 400)

        ok, body = await read_json_body(request)
        if not ok:
            return body
        try:
            data = VideoPatchRequest.model_validate(body)
        except ValidationError as exc:
            return api_error("Invalid update payload", 400, exc.errors())

        existing = await get_video_by_id(video_id)
        if not existing:
            return api_error("Video not found", 404)

        next_chapters = data.chapters if data.chapters is not None else existing.chapters
        next_analysis = existing.analysis
        next_faqs = data.faqs if data.faqs is not None else existing.faqs

        if data.action == "reanalyze":
            reanalyze_bytes = await _load_video_bytes_for_analysis(
                existing.storedFileName, existing.fileSize
            )
            reanalyzed = await analyze_video_content(
                title=data.title if data.title is not None else existing.title,
                description=(
                    data.description if data.description is not None else existing.description
                ),
                category=data.category if data.category is not None else existing.category,
                subscription_type=(
                    data.subscriptionType
                    if data.subscriptionType is not None
                    else existing.subscriptionType
                ),
                target_age=(
                    data.targetAge if data.targetAge is not None else existing.targetAge
                ),
                therapy_goal=(
                    data.therapyGoal if data.therapyGoal is not None else existing.therapyGoal
                ),
                file_name=existing.fileName,
                duration=existing.duration,
                width=existing.width,
                height=existing.height,
                scene_samples=existing.sceneSamples,
                video_bytes=reanalyze_bytes,
                video_mime_type=existing.mimeType,
            )
            next_chapters = reanalyzed["chapters"]
            next_analysis = reanalyzed["analysis"]
            next_faqs = reanalyzed["faqs"]
        elif data.chapters is not None:
            total_bp = sum(len(c.breakpoints) for c in data.chapters)
            next_analysis = existing.analysis.model_copy(
                update={"totalBreakpoints": total_bp}
            )

        now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        scheduled_in_set = "scheduledPublishAt" in data.model_fields_set

        def _apply(curr: VideoRecord) -> VideoRecord:
            next_published = data.published if data.published is not None else curr.published
            if scheduled_in_set:
                next_scheduled = data.scheduledPublishAt
            elif data.published is True:
                next_scheduled = None
            else:
                next_scheduled = curr.scheduledPublishAt

            return curr.model_copy(
                update={
                    "title": data.title if data.title is not None else curr.title,
                    "description": (
                        data.description if data.description is not None else curr.description
                    ),
                    "category": (
                        data.category if data.category is not None else curr.category
                    ),
                    "subscriptionType": (
                        data.subscriptionType
                        if data.subscriptionType is not None
                        else curr.subscriptionType
                    ),
                    "targetAge": (
                        data.targetAge if data.targetAge is not None else curr.targetAge
                    ),
                    "therapyGoal": (
                        data.therapyGoal
                        if data.therapyGoal is not None
                        else curr.therapyGoal
                    ),
                    "faqs": next_faqs,
                    "published": next_published,
                    "scheduledPublishAt": next_scheduled,
                    "chapters": next_chapters,
                    "analysis": next_analysis,
                    "updatedAt": now_iso,
                }
            )

        updated = await update_video_record(video_id, _apply)
        if updated:
            try:
                await index_video_for_rag(updated)
            except Exception as exc:
                logger.warning("RAG indexing skipped on update: %s", exc)

        return api_json({"video": updated.model_dump() if updated else None})
    except Exception as exc:
        logger.exception("Failed to update video: %s", exc)
        return api_error("Failed to update video", 500)


async def delete_video(request: Request):
    try:
        video_id = parse_safe_id(request.path_params.get("raw_id"))
        if not video_id:
            return api_error("Invalid video ID", 400)

        deleted = await delete_video_record(video_id)
        if not deleted:
            return api_error("Video not found", 404)

        try:
            await remove_video_from_rag(video_id)
        except Exception as exc:
            logger.warning("RAG cleanup skipped on delete: %s", exc)

        return api_json({"ok": True})
    except Exception as exc:
        logger.exception("Failed to delete video: %s", exc)
        return api_error("Failed to delete video.", 500)


async def stream_video(request: Request):
    try:
        video_id = parse_safe_id(request.path_params.get("raw_id"))
        if not video_id:
            return api_error("Invalid video ID", 400)

        video = await get_video_by_id(video_id)
        if not video:
            return api_error("Video not found", 404)

        content_type = video.mimeType or "video/mp4"
        cache_control = "private, max-age=3600"

        if is_supabase_configured():
            cloud_res = await stream_from_cloud_storage(
                request=request,
                bucket=VIDEOS_BUCKET,
                object_path=video.storedFileName,
                fallback_content_type=content_type,
                cache_control=cache_control,
            )
            if cloud_res is not None:
                return cloud_res

        return await stream_media_file(
            request=request,
            file_path=resolve_video_file_path(video.storedFileName),
            content_type=content_type,
            cache_control=cache_control,
        )
    except Exception as exc:
        logger.exception("Streaming error: %s", exc)
        return api_error("Failed to stream video", 500)


routes = [
    Route("/api/videos", get_videos, methods=["GET"]),
    Route("/api/videos", post_video, methods=["POST"]),
    Route("/api/videos/upload-url", post_video_upload_url, methods=["POST"]),
    Route("/api/videos/{raw_id}", get_video, methods=["GET"]),
    Route("/api/videos/{raw_id}", patch_video, methods=["PATCH"]),
    Route("/api/videos/{raw_id}", delete_video, methods=["DELETE"]),
    Route("/api/videos/{raw_id}/stream", stream_video, methods=["GET"]),
]
