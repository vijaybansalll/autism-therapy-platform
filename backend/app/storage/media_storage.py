"""Shared media asset persistence across Supabase Storage and local disk."""

from __future__ import annotations

from pathlib import Path

from app.db.supabase_client import is_supabase_configured
from app.storage.cloud_storage import (
    delete_cloud_objects,
    upload_binary_to_cloud,
    upload_poster_data_url_to_cloud,
)
from app.storage.paths import resolve_safe_media_path, sanitize_upload_extension


async def save_media_asset(
    *,
    record_id: str,
    original_name: str,
    data: bytes,
    content_type: str,
    fallback_ext: str,
    bucket: str,
    local_dir: Path,
) -> str:
    ext = sanitize_upload_extension(original_name, fallback_ext)
    stored_file_name = f"{record_id}{ext}"

    if is_supabase_configured():
        return await upload_binary_to_cloud(
            bucket=bucket,
            object_path=stored_file_name,
            data=data,
            content_type=content_type,
        )

    local_dir.mkdir(parents=True, exist_ok=True)
    full_path = resolve_safe_media_path(local_dir, stored_file_name)
    full_path.write_bytes(data)
    return stored_file_name


async def save_poster_asset(
    *,
    record_id: str,
    poster_data_url: str | None,
    bucket: str,
) -> str | None:
    if not poster_data_url or not is_supabase_configured():
        return poster_data_url
    return await upload_poster_data_url_to_cloud(
        bucket=bucket,
        record_id=record_id,
        data_url=poster_data_url,
    )


async def remove_media_asset(
    *,
    stored_file_name: str,
    record_id: str | None,
    bucket: str,
    local_dir: Path,
) -> None:
    if is_supabase_configured():
        paths = [stored_file_name]
        if record_id:
            paths.extend(
                [
                    f"posters/{record_id}.jpg",
                    f"posters/{record_id}.png",
                    f"posters/{record_id}.webp",
                ]
            )
        await delete_cloud_objects(bucket=bucket, object_paths=paths)

    try:
        file_path = resolve_safe_media_path(local_dir, stored_file_name)
        file_path.unlink(missing_ok=True)
    except OSError:
        return
