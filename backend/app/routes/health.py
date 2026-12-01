"""Health and readiness check endpoint (`GET /api/health`)."""

from __future__ import annotations

from datetime import UTC, datetime

from starlette.requests import Request
from starlette.routing import Route

from app.ai.rag_engine import get_rag_stats
from app.config import get_settings
from app.db.supabase_client import check_supabase_connection
from app.http.responses import api_json
from app.storage.paths import get_storage_root


async def get_health(_request: Request):
    settings = get_settings()
    storage_root = get_storage_root()
    storage_ready = False

    try:
        storage_root.mkdir(parents=True, exist_ok=True)
        storage_ready = storage_root.exists() and storage_root.is_dir()
    except OSError:
        storage_ready = False

    supabase = await check_supabase_connection()
    try:
        rag_stats = await get_rag_stats()
    except Exception:
        rag_stats = {"indexedChunks": 0, "indexedVideos": 0}

    healthy = storage_ready and (not supabase["configured"] or supabase["ready"])
    payload = {
        "status": "ok" if healthy else "degraded",
        "timestamp": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "storageReady": storage_ready,
        "supabaseConfigured": supabase["configured"],
        "supabaseReady": supabase["ready"],
        **({"supabaseError": supabase["error"]} if supabase.get("error") else {}),
        "geminiConfigured": bool(settings.google_api_key),
        "ragEnabled": bool(settings.google_api_key),
        "ragIndexedChunks": rag_stats["indexedChunks"],
        "ragIndexedVideos": rag_stats["indexedVideos"],
        "aiConfigured": bool(settings.google_api_key or settings.openai_api_key),
    }
    return api_json(payload, status_code=200 if healthy else 503)


routes = [
    Route("/", get_health, methods=["GET"]),
    Route("/api/health", get_health, methods=["GET"]),
]
