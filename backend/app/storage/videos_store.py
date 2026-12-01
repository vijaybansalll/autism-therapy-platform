"""Videos store with scheduled-publishing promotion, UI stripping, and cloud/local storage."""

from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.db.mappers import from_video_row, to_video_row
from app.db.supabase_client import (
    is_supabase_configured,
    postgrest_request,
    raise_for_postgrest,
)
from app.models.domain import Chapter, VideoRecord
from app.storage.cloud_storage import VIDEOS_BUCKET
from app.storage.json_store import JsonFileStore
from app.storage.media_storage import (
    remove_media_asset,
    save_media_asset,
    save_poster_asset,
)
from app.storage.paths import (
    get_index_file_path,
    get_uploads_dir,
    resolve_safe_media_path,
)


def _normalize_videos_index(raw: Any) -> dict[str, Any]:
    videos = raw.get("videos") if isinstance(raw, dict) else []
    return {"videos": videos if isinstance(videos, list) else []}


_videos_store: JsonFileStore[dict[str, Any]] = JsonFileStore(
    get_file_path=lambda: get_index_file_path("videos.json"),
    create_default=lambda: {"videos": []},
    normalize=_normalize_videos_index,
)


def _is_due_scheduled(video: VideoRecord, now_ts: float) -> bool:
    if video.published or not video.scheduledPublishAt:
        return False
    try:
        scheduled_dt = datetime.fromisoformat(video.scheduledPublishAt.replace("Z", "+00:00"))
        return scheduled_dt.timestamp() <= now_ts
    except ValueError:
        return False


async def _list_videos_from_supabase(*, published_only: bool = False) -> list[VideoRecord]:
    res = await postgrest_request(
        "GET",
        "videos",
        params={"select": "*", "order": "created_at.desc"},
    )
    raise_for_postgrest(res, "Supabase listVideos failed")
    rows = res.json()
    videos = [from_video_row(row) for row in (rows if isinstance(rows, list) else [])]

    now_dt = datetime.now(UTC)
    now_ts = now_dt.timestamp()
    due_ids = [v.id for v in videos if _is_due_scheduled(v, now_ts)]

    if due_ids:
        now_iso = now_dt.isoformat().replace("+00:00", "Z")
        in_clause = f"in.({','.join(due_ids)})"
        upd = await postgrest_request(
            "PATCH",
            "videos",
            params={"id": in_clause},
            json_body={
                "published": True,
                "scheduled_publish_at": None,
                "updated_at": now_iso,
            },
        )
        raise_for_postgrest(upd, "Supabase scheduled publish update failed")
        due_set = set(due_ids)
        videos = [
            v.model_copy(
                update={
                    "published": True,
                    "scheduledPublishAt": None,
                    "updatedAt": now_iso,
                }
            )
            if v.id in due_set
            else v
            for v in videos
        ]

    return [v for v in videos if v.published] if published_only else videos


async def list_videos(*, published_only: bool = False) -> list[VideoRecord]:
    if is_supabase_configured():
        return await _list_videos_from_supabase(published_only=published_only)

    state = await _videos_store.read()
    videos = [VideoRecord.model_validate(v) for v in state["videos"]]
    now_dt = datetime.now(UTC)
    now_ts = now_dt.timestamp()

    if any(_is_due_scheduled(v, now_ts) for v in videos):
        now_iso = now_dt.isoformat().replace("+00:00", "Z")

        def _promote(curr: dict[str, Any]) -> dict[str, Any]:
            ts = datetime.now(UTC).timestamp()
            next_list: list[dict[str, Any]] = []
            for raw in curr["videos"]:
                vid = VideoRecord.model_validate(raw)
                if _is_due_scheduled(vid, ts):
                    vid = vid.model_copy(
                        update={
                            "published": True,
                            "scheduledPublishAt": None,
                            "updatedAt": now_iso,
                        }
                    )
                next_list.append(vid.model_dump())
            return {"videos": next_list}

        updated_state = await _videos_store.update(_promote)
        videos = [VideoRecord.model_validate(v) for v in updated_state["videos"]]

    filtered = [v for v in videos if v.published] if published_only else videos
    return sorted(filtered, key=lambda v: v.createdAt, reverse=True)


async def list_videos_for_ui(*, published_only: bool = False) -> list[VideoRecord]:
    """Strips heavy frame-telemetry base64 payloads not needed for SSR UI rendering."""
    videos = await list_videos(published_only=published_only)
    stripped: list[VideoRecord] = []
    for video in videos:
        clean_chapters = [
            Chapter.model_validate({**ch.model_dump(), "thumbnailDataUrl": None})
            for ch in video.chapters
        ]
        stripped.append(
            video.model_copy(update={"sceneSamples": [], "chapters": clean_chapters})
        )
    return stripped


async def get_video_by_id(video_id: str) -> VideoRecord | None:
    if is_supabase_configured():
        res = await postgrest_request(
            "GET",
            "videos",
            params={"select": "*", "id": f"eq.{video_id}", "limit": "1"},
        )
        raise_for_postgrest(res, "Supabase getVideoById failed")
        rows = res.json()
        return from_video_row(rows[0]) if rows else None

    state = await _videos_store.read()
    for raw in state["videos"]:
        if raw.get("id") == video_id:
            return VideoRecord.model_validate(raw)
    return None


async def save_uploaded_video_file(
    video_id: str,
    original_name: str,
    data: bytes,
    content_type: str = "video/mp4",
) -> str:
    return await save_media_asset(
        record_id=video_id,
        original_name=original_name,
        data=data,
        content_type=content_type,
        fallback_ext=".mp4",
        bucket=VIDEOS_BUCKET,
        local_dir=get_uploads_dir(),
    )


async def save_video_poster_image(
    video_id: str, poster_data_url: str | None
) -> str | None:
    return await save_poster_asset(
        record_id=video_id,
        poster_data_url=poster_data_url,
        bucket=VIDEOS_BUCKET,
    )


async def remove_uploaded_video_file(
    stored_file_name: str, video_id: str | None = None
) -> None:
    await remove_media_asset(
        stored_file_name=stored_file_name,
        record_id=video_id,
        bucket=VIDEOS_BUCKET,
        local_dir=get_uploads_dir(),
    )


def resolve_video_file_path(stored_file_name: str) -> Path:
    return resolve_safe_media_path(get_uploads_dir(), stored_file_name)


async def create_video_record(record: VideoRecord) -> VideoRecord:
    if is_supabase_configured():
        res = await postgrest_request(
            "POST",
            "videos",
            json_body=to_video_row(record),
            prefer="return=representation",
        )
        raise_for_postgrest(res, "Supabase createVideoRecord failed")
        rows = res.json()
        return from_video_row(rows[0]) if rows else record

    await _videos_store.update(lambda s: {"videos": [record.model_dump(), *s["videos"]]})
    return record


async def update_video_record(
    video_id: str, updater: Callable[[VideoRecord], VideoRecord]
) -> VideoRecord | None:
    if is_supabase_configured():
        existing = await get_video_by_id(video_id)
        if not existing:
            return None
        next_record = updater(existing)
        res = await postgrest_request(
            "PATCH",
            "videos",
            params={"id": f"eq.{video_id}"},
            json_body=to_video_row(next_record),
            prefer="return=representation",
        )
        raise_for_postgrest(res, "Supabase updateVideoRecord failed")
        rows = res.json()
        return from_video_row(rows[0]) if rows else None

    updated_record: VideoRecord | None = None

    def _apply(state: dict[str, Any]) -> dict[str, Any]:
        nonlocal updated_record
        videos = list(state["videos"])
        for idx, raw in enumerate(videos):
            if raw.get("id") == video_id:
                updated_record = updater(VideoRecord.model_validate(raw))
                videos[idx] = updated_record.model_dump()
                return {"videos": videos}
        return state

    await _videos_store.update(_apply)
    return updated_record


async def delete_video_record(video_id: str) -> bool:
    target_file: str | None = None

    if is_supabase_configured():
        res = await postgrest_request(
            "DELETE",
            "videos",
            params={"id": f"eq.{video_id}", "select": "stored_file_name"},
            prefer="return=representation",
        )
        raise_for_postgrest(res, "Supabase deleteVideoRecord failed")
        rows = res.json()
        if rows:
            target_file = rows[0].get("stored_file_name")
    else:

        def _apply(state: dict[str, Any]) -> dict[str, Any]:
            nonlocal target_file
            for raw in state["videos"]:
                if raw.get("id") == video_id:
                    target_file = raw.get("storedFileName")
                    break
            if not target_file:
                return state
            return {"videos": [v for v in state["videos"] if v.get("id") != video_id]}

        await _videos_store.update(_apply)

    if not target_file:
        return False
    await remove_uploaded_video_file(target_file, video_id)
    return True


def reset_videos_store_cache() -> None:
    _videos_store.invalidate_cache()
