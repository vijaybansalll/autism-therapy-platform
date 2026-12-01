"""Shared pytest fixtures for isolated storage and clean environment state."""

from __future__ import annotations

import pytest

from app.ai.rag_engine import reset_rag_store_cache
from app.storage.cloud_storage import reset_cloud_storage_cache
from app.storage.plans_store import reset_plans_store_cache
from app.storage.practice_store import reset_practice_store_cache
from app.storage.users_store import reset_users_store_cache
from app.storage.videos_store import reset_videos_store_cache


def reset_all_caches() -> None:
    reset_cloud_storage_cache()
    reset_videos_store_cache()
    reset_users_store_cache()
    reset_practice_store_cache()
    reset_plans_store_cache()
    reset_rag_store_cache()


@pytest.fixture
def isolated_env(tmp_path, monkeypatch):
    """Isolates local filesystem storage and clears cloud/AI keys for deterministic tests."""
    monkeypatch.setenv("STORAGE_DIR", str(tmp_path))
    for key in (
        "NEXT_PUBLIC_SUPABASE_URL",
        "SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
        "GOOGLE_API_KEY",
        "GEMINI_API_KEY",
        "OPENAI_API_KEY",
    ):
        monkeypatch.delenv(key, raising=False)

    reset_all_caches()
    yield tmp_path
    reset_all_caches()
