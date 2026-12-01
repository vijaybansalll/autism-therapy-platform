"""Environment and runtime configuration for the Python backend."""

from __future__ import annotations

import os
import tempfile
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

DEFAULT_MAX_UPLOAD_MB = 500
DEFAULT_MAX_AUDIO_MB = 25
DEFAULT_OPENAI_TIMEOUT_MS = 20_000
DEFAULT_GEMINI_TIMEOUT_MS = 30_000

_BACKEND_ROOT = Path(__file__).resolve().parents[1]
_PROJECT_ROOT = Path(__file__).resolve().parents[2]


def load_env_files() -> None:
    """Loads `.env` and `.env.local` from repo/backend root without overriding existing env vars."""
    for base_dir in (_BACKEND_ROOT, _PROJECT_ROOT):
        for filename in (".env", ".env.local"):
            candidate = base_dir / filename
            if candidate.is_file():
                load_dotenv(candidate, override=False)


def _parse_positive_int(raw: str | None, fallback: int) -> int:
    if not raw:
        return fallback
    try:
        parsed = int(raw.strip())
    except ValueError:
        return fallback
    return parsed if parsed > 0 else fallback


def _clean_env(name: str) -> str | None:
    val = os.environ.get(name)
    if val is None:
        return None
    stripped = val.strip()
    return stripped or None


@dataclass(frozen=True, slots=True)
class Settings:
    google_api_key: str | None
    gemini_model: str
    gemini_embedding_model: str
    gemini_transcribe_model: str
    gemini_timeout_ms: int
    openai_api_key: str | None
    openai_model: str
    openai_timeout_ms: int
    supabase_url: str | None
    supabase_publishable_key: str | None
    supabase_service_role_key: str | None
    storage_dir: Path
    max_upload_bytes: int
    max_audio_bytes: int
    cors_origins: list[str]
    port: int


def get_settings() -> Settings:
    """Reads runtime configuration dynamically from environment variables."""
    storage_override = _clean_env("STORAGE_DIR")
    if storage_override:
        storage_dir = Path(storage_override).resolve()
    elif os.environ.get("VERCEL"):
        storage_dir = (Path(tempfile.gettempdir()) / "autism-therapy-storage").resolve()
    else:
        storage_dir = (_PROJECT_ROOT / "storage").resolve()

    max_upload_mb = _parse_positive_int(os.environ.get("MAX_UPLOAD_MB"), DEFAULT_MAX_UPLOAD_MB)

    supabase_url = _clean_env("NEXT_PUBLIC_SUPABASE_URL") or _clean_env("SUPABASE_URL")
    supabase_publishable_key = _clean_env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") or _clean_env(
        "NEXT_PUBLIC_SUPABASE_ANON_KEY"
    )
    supabase_service_role_key = _clean_env("SUPABASE_SERVICE_ROLE_KEY")
    google_api_key = _clean_env("GOOGLE_API_KEY") or _clean_env("GEMINI_API_KEY")

    raw_origins = _clean_env("CORS_ORIGINS") or "http://localhost:3000,http://127.0.0.1:3000"
    cors_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

    return Settings(
        google_api_key=google_api_key,
        gemini_model=_clean_env("GEMINI_MODEL") or "gemini-3.5-flash-lite",
        gemini_embedding_model=_clean_env("GEMINI_EMBEDDING_MODEL") or "gemini-embedding-2",
        gemini_transcribe_model=_clean_env("GEMINI_TRANSCRIBE_MODEL") or "gemini-3.5-transcribe",
        gemini_timeout_ms=_parse_positive_int(
            os.environ.get("GEMINI_TIMEOUT_MS"), DEFAULT_GEMINI_TIMEOUT_MS
        ),
        openai_api_key=google_env("OPENAI_API_KEY"),
        openai_model=_clean_env("OPENAI_MODEL") or "gpt-4o-mini",
        openai_timeout_ms=_parse_positive_int(
            os.environ.get("OPENAI_TIMEOUT_MS"), DEFAULT_OPENAI_TIMEOUT_MS
        ),
        supabase_url=supabase_url,
        supabase_publishable_key=supabase_publishable_key,
        supabase_service_role_key=supabase_service_role_key,
        storage_dir=storage_dir,
        max_upload_bytes=max_upload_mb * 1024 * 1024,
        max_audio_bytes=DEFAULT_MAX_AUDIO_MB * 1024 * 1024,
        cors_origins=cors_origins,
        port=_parse_positive_int(os.environ.get("PYTHON_PORT") or os.environ.get("PORT"), 8000),
    )


def google_env(name: str) -> str | None:
    return _clean_env(name)
