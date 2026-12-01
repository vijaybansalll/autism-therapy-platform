"""Practice submissions store supporting Supabase Postgres and local JSON fallback."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any

from app.db.mappers import from_practice_row, to_practice_row
from app.db.supabase_client import (
    is_supabase_configured,
    postgrest_request,
    raise_for_postgrest,
)
from app.models.domain import PracticeSubmission
from app.storage.cloud_storage import PRACTICE_BUCKET
from app.storage.json_store import JsonFileStore
from app.storage.media_storage import (
    remove_media_asset,
    save_media_asset,
    save_poster_asset,
)
from app.storage.paths import (
    get_index_file_path,
    get_practice_uploads_dir,
    resolve_safe_media_path,
)


def _normalize_practice_index(raw: Any) -> dict[str, Any]:
    subs = raw.get("submissions") if isinstance(raw, dict) else []
    return {"submissions": subs if isinstance(subs, list) else []}


_practice_store: JsonFileStore[dict[str, Any]] = JsonFileStore(
    get_file_path=lambda: get_index_file_path("practice.json"),
    create_default=lambda: {"submissions": []},
    normalize=_normalize_practice_index,
)


async def list_practice_submissions(
    *, video_id: str | None = None
) -> list[PracticeSubmission]:
    if is_supabase_configured():
        params: dict[str, str] = {"select": "*", "order": "created_at.desc"}
        if video_id:
            params["video_id"] = f"eq.{video_id}"
        res = await postgrest_request("GET", "practice_submissions", params=params)
        raise_for_postgrest(res, "Supabase listPracticeSubmissions failed")
        rows = res.json()
        return [from_practice_row(r) for r in (rows if isinstance(rows, list) else [])]

    state = await _practice_store.read()
    subs = [PracticeSubmission.model_validate(s) for s in state["submissions"]]
    if video_id:
        subs = [s for s in subs if s.videoId == video_id]
    return sorted(subs, key=lambda s: s.createdAt, reverse=True)


async def get_practice_submission_by_id(
    submission_id: str,
) -> PracticeSubmission | None:
    if is_supabase_configured():
        res = await postgrest_request(
            "GET",
            "practice_submissions",
            params={"select": "*", "id": f"eq.{submission_id}", "limit": "1"},
        )
        raise_for_postgrest(res, "Supabase getPracticeSubmissionById failed")
        rows = res.json()
        return from_practice_row(rows[0]) if rows else None

    state = await _practice_store.read()
    for raw in state["submissions"]:
        if raw.get("id") == submission_id:
            return PracticeSubmission.model_validate(raw)
    return None


async def save_practice_video_file(
    submission_id: str,
    original_name: str,
    data: bytes,
    content_type: str = "video/webm",
) -> str:
    return await save_media_asset(
        record_id=submission_id,
        original_name=original_name,
        data=data,
        content_type=content_type,
        fallback_ext=".webm",
        bucket=PRACTICE_BUCKET,
        local_dir=get_practice_uploads_dir(),
    )


async def save_practice_poster_image(
    submission_id: str, poster_data_url: str | None
) -> str | None:
    return await save_poster_asset(
        record_id=submission_id,
        poster_data_url=poster_data_url,
        bucket=PRACTICE_BUCKET,
    )


async def remove_practice_video_file(
    stored_file_name: str, submission_id: str | None = None
) -> None:
    await remove_media_asset(
        stored_file_name=stored_file_name,
        record_id=submission_id,
        bucket=PRACTICE_BUCKET,
        local_dir=get_practice_uploads_dir(),
    )


def resolve_practice_file_path(stored_file_name: str) -> Path:
    return resolve_safe_media_path(get_practice_uploads_dir(), stored_file_name)


async def create_practice_submission(
    submission: PracticeSubmission,
) -> PracticeSubmission:
    if is_supabase_configured():
        res = await postgrest_request(
            "POST",
            "practice_submissions",
            json_body=to_practice_row(submission),
            prefer="return=representation",
        )
        raise_for_postgrest(res, "Supabase createPracticeSubmission failed")
        rows = res.json()
        return from_practice_row(rows[0]) if rows else submission

    await _practice_store.update(
        lambda s: {"submissions": [submission.model_dump(), *s["submissions"]]}
    )
    return submission


async def update_practice_submission(
    submission_id: str, updater: Callable[[PracticeSubmission], PracticeSubmission]
) -> PracticeSubmission | None:
    if is_supabase_configured():
        existing = await get_practice_submission_by_id(submission_id)
        if not existing:
            return None
        next_sub = updater(existing)
        res = await postgrest_request(
            "PATCH",
            "practice_submissions",
            params={"id": f"eq.{submission_id}"},
            json_body=to_practice_row(next_sub),
            prefer="return=representation",
        )
        raise_for_postgrest(res, "Supabase updatePracticeSubmission failed")
        rows = res.json()
        return from_practice_row(rows[0]) if rows else None

    updated_record: PracticeSubmission | None = None

    def _apply(state: dict[str, Any]) -> dict[str, Any]:
        nonlocal updated_record
        subs = list(state["submissions"])
        for idx, raw in enumerate(subs):
            if raw.get("id") == submission_id:
                updated_record = updater(PracticeSubmission.model_validate(raw))
                subs[idx] = updated_record.model_dump()
                return {"submissions": subs}
        return state

    await _practice_store.update(_apply)
    return updated_record


async def delete_practice_submission(submission_id: str) -> bool:
    target_file: str | None = None

    if is_supabase_configured():
        res = await postgrest_request(
            "DELETE",
            "practice_submissions",
            params={"id": f"eq.{submission_id}", "select": "stored_file_name"},
            prefer="return=representation",
        )
        raise_for_postgrest(res, "Supabase deletePracticeSubmission failed")
        rows = res.json()
        if rows:
            target_file = rows[0].get("stored_file_name")
    else:

        def _apply(state: dict[str, Any]) -> dict[str, Any]:
            nonlocal target_file
            for raw in state["submissions"]:
                if raw.get("id") == submission_id:
                    target_file = raw.get("storedFileName")
                    break
            if not target_file:
                return state
            return {
                "submissions": [
                    s for s in state["submissions"] if s.get("id") != submission_id
                ]
            }

        await _practice_store.update(_apply)

    if not target_file:
        return False
    await remove_practice_video_file(target_file, submission_id)
    return True


def reset_practice_store_cache() -> None:
    _practice_store.invalidate_cache()
