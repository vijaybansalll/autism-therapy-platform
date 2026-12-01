"""Async Supabase PostgREST & Storage REST helper using HTTPX."""

from __future__ import annotations

from typing import Any

import httpx

from app.config import get_settings


def is_supabase_configured() -> bool:
    settings = get_settings()
    return bool(
        settings.supabase_url
        and (settings.supabase_service_role_key or settings.supabase_publishable_key)
    )


def get_supabase_credentials() -> tuple[str, str]:
    settings = get_settings()
    api_key = settings.supabase_service_role_key or settings.supabase_publishable_key
    if not settings.supabase_url or not api_key:
        raise RuntimeError(
            "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
        )
    return settings.supabase_url.rstrip("/"), api_key


def supabase_headers(
    *,
    prefer: str | None = None,
    content_type: str | None = "application/json",
) -> dict[str, str]:
    _, api_key = get_supabase_credentials()
    headers: dict[str, str] = {
        "apikey": api_key,
        "Authorization": f"Bearer {api_key}",
    }
    if content_type:
        headers["Content-Type"] = content_type
    if prefer:
        headers["Prefer"] = prefer
    return headers


def _extract_error_message(res: httpx.Response) -> str:
    try:
        payload = res.json()
        if isinstance(payload, dict):
            msg = payload.get("message") or payload.get("error") or payload.get("msg")
            if msg:
                return str(msg)
    except Exception:
        pass
    return res.text or f"HTTP {res.status_code}"


async def postgrest_request(
    method: str,
    table: str,
    *,
    params: dict[str, Any] | None = None,
    json_body: Any = None,
    prefer: str | None = None,
) -> httpx.Response:
    base_url, _ = get_supabase_credentials()
    url = f"{base_url}/rest/v1/{table}"
    content_type = "application/json" if json_body is not None else None
    async with httpx.AsyncClient(timeout=20.0) as client:
        return await client.request(
            method,
            url,
            params=params,
            json=json_body,
            headers=supabase_headers(prefer=prefer, content_type=content_type),
        )


def raise_for_postgrest(res: httpx.Response, context: str) -> None:
    if res.status_code >= 400:
        raise RuntimeError(f"{context}: {_extract_error_message(res)}")


async def check_supabase_connection() -> dict[str, Any]:
    if not is_supabase_configured():
        return {"configured": False, "ready": False}
    try:
        res = await postgrest_request(
            "GET",
            "subscription_plans",
            params={"select": "id", "limit": "1"},
        )
        if res.status_code >= 400:
            return {
                "configured": True,
                "ready": False,
                "error": _extract_error_message(res),
            }
        return {"configured": True, "ready": True}
    except Exception as exc:
        return {"configured": True, "ready": False, "error": str(exc)}
