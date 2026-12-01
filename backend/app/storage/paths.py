"""Safe filesystem path helpers for local storage and uploads."""

from __future__ import annotations

import os
import re
from pathlib import Path

from app.config import get_settings


def get_storage_root() -> Path:
    return get_settings().storage_dir


def get_uploads_dir() -> Path:
    return get_storage_root() / "uploads"


def get_practice_uploads_dir() -> Path:
    return get_storage_root() / "practice-uploads"


def get_index_file_path(file_name: str) -> Path:
    return get_storage_root() / Path(file_name).name


def resolve_safe_media_path(base_dir: Path, stored_file_name: str) -> Path:
    """Resolves a stored file inside `base_dir`, preventing path traversal."""
    safe_name = os.path.basename(stored_file_name)
    resolved_base = base_dir.resolve()
    resolved_target = (resolved_base / safe_name).resolve()
    if resolved_target != resolved_base and resolved_base not in resolved_target.parents:
        raise ValueError("Invalid media file path")
    return resolved_target


def sanitize_upload_extension(original_name: str, fallback_ext: str = ".mp4") -> str:
    ext = Path(original_name).suffix
    cleaned = re.sub(r"[^a-zA-Z0-9.]", "", ext)
    return (cleaned or fallback_ext).lower()
