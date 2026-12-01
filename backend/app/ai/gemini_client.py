"""Google Gemini v1beta REST client for embeddings, Interactions JSON, and transcription."""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import re
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
GEMINI_UPLOAD_BASE = "https://generativelanguage.googleapis.com/upload/v1beta"
_INLINE_IMAGE_RE = re.compile(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$")


def is_gemini_configured() -> bool:
    return bool(get_settings().google_api_key)


def parse_data_url_to_inline_image(data_url: str) -> dict[str, str] | None:
    match = _INLINE_IMAGE_RE.fullmatch(data_url)
    if not match:
        return None
    return {
        "type": "image",
        "mime_type": match.group(1),
        "data": match.group(2),
    }


def _extract_texts_from_items(items: Any) -> str:
    if not isinstance(items, list):
        return ""
    parts: list[str] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        if item.get("type") == "thought":
            continue
        if isinstance(item.get("text"), str) and item["text"].strip():
            parts.append(item["text"])
        content = item.get("content")
        if isinstance(content, list):
            for sub in content:
                if isinstance(sub, dict) and isinstance(sub.get("text"), str):
                    parts.append(sub["text"])
        elif isinstance(content, str) and content.strip():
            parts.append(content)
    return "\n".join(parts).strip()


def _extract_interaction_text(payload: dict[str, Any]) -> str:
    direct = payload.get("output_text")
    if isinstance(direct, str) and direct.strip():
        return direct.strip()
    from_outputs = _extract_texts_from_items(payload.get("outputs"))
    if from_outputs:
        return from_outputs
    return _extract_texts_from_items(payload.get("steps"))


def _strip_json_fences(raw_text: str) -> str:
    cleaned = re.sub(r"^```json\s*", "", raw_text, flags=re.IGNORECASE)
    cleaned = re.sub(r"^```\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip()


async def embed_text_with_gemini(
    text: str,
    *,
    mode: str,
    title: str | None = None,
    dimensions: int = 768,
) -> list[float] | None:
    settings = get_settings()
    if not settings.google_api_key:
        return None

    clean_text = text.strip()
    if not clean_text:
        return None

    formatted = (
        f"task: question answering | query: {clean_text}"
        if mode == "query"
        else f"title: {(title or '').strip() or 'none'} | text: {clean_text}"
    )

    url = f"{GEMINI_API_BASE}/models/{settings.gemini_embedding_model}:embedContent"
    timeout_sec = settings.gemini_timeout_ms / 1000.0
    try:
        async with httpx.AsyncClient(timeout=timeout_sec) as client:
            res = await client.post(
                url,
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": settings.google_api_key,
                },
                json={
                    "content": {"parts": [{"text": formatted}]},
                    "outputDimensionality": dimensions,
                },
            )
        if res.status_code >= 400:
            logger.warning(
                "Gemini embedContent returned HTTP %s: %s",
                res.status_code,
                res.text[:240],
            )
            return None
        data = res.json()
        values = (data.get("embedding") or {}).get("values")
        if not isinstance(values, list) or not values:
            return None
        return [float(v) for v in values]
    except Exception as exc:
        logger.warning("Gemini embedContent fallback triggered: %s", exc)
        return None


async def upload_video_to_gemini(
    video_bytes: bytes,
    mime_type: str | None,
    display_name: str = "therapy-video",
) -> tuple[str, str] | None:
    """Upload video bytes via Gemini resumable Files API and wait until ACTIVE.

    Returns `(file_name, file_uri)` or `None` if unavailable/failed.
    """
    settings = get_settings()
    if not settings.google_api_key or not video_bytes:
        return None

    clean_mime = (mime_type or "").split(";")[0].strip() or "video/mp4"
    num_bytes = len(video_bytes)
    headers = {"x-goog-api-key": settings.google_api_key}

    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            start_res = await client.post(
                f"{GEMINI_UPLOAD_BASE}/files",
                headers={
                    **headers,
                    "X-Goog-Upload-Protocol": "resumable",
                    "X-Goog-Upload-Command": "start",
                    "X-Goog-Upload-Header-Content-Length": str(num_bytes),
                    "X-Goog-Upload-Header-Content-Type": clean_mime,
                    "Content-Type": "application/json",
                },
                json={"file": {"display_name": display_name[:80]}},
            )
            if start_res.status_code >= 400:
                return None

            upload_url = start_res.headers.get("x-goog-upload-url")
            if not upload_url:
                return None

            fin_res = await client.post(
                upload_url,
                headers={
                    "Content-Length": str(num_bytes),
                    "X-Goog-Upload-Offset": "0",
                    "X-Goog-Upload-Command": "upload, finalize",
                },
                content=video_bytes,
            )
            if fin_res.status_code >= 400:
                return None

            file_info = (fin_res.json() or {}).get("file") or {}
            file_name = str(file_info.get("name") or "").strip()
            file_uri = str(file_info.get("uri") or "").strip()
            state = str(file_info.get("state") or "").upper()
            if not file_name or not file_uri:
                return None

            # Wait up to ~60s for video processing to become ACTIVE
            for _ in range(30):
                if state == "ACTIVE":
                    return (file_name, file_uri)
                if state == "FAILED":
                    await delete_gemini_file(file_name)
                    return None
                await asyncio.sleep(2.0)
                poll_res = await client.get(f"{GEMINI_API_BASE}/{file_name}", headers=headers)
                if poll_res.status_code >= 400:
                    break
                poll_data = poll_res.json() or {}
                file_obj = poll_data.get("file") if isinstance(poll_data.get("file"), dict) else poll_data
                state = str(file_obj.get("state") or "").upper()
                file_uri = str(file_obj.get("uri") or file_uri).strip()

            await delete_gemini_file(file_name)
            return None
    except Exception as exc:
        logger.warning("Gemini Files API video upload failed: %s", exc)
        return None


async def delete_gemini_file(file_name: str | None) -> None:
    """Best-effort cleanup of a temporary Gemini Files API asset."""
    settings = get_settings()
    if not settings.google_api_key or not file_name:
        return
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.delete(
                f"{GEMINI_API_BASE}/{file_name}",
                headers={"x-goog-api-key": settings.google_api_key},
            )
    except Exception:
        return


async def request_gemini_json(
    *,
    system_instruction: str,
    input_content: str | list[dict[str, str]],
    schema: dict[str, Any],
    model: str | None = None,
    temperature: float = 0.3,
    timeout_ms: int | None = None,
) -> dict[str, Any] | None:
    settings = get_settings()
    if not settings.google_api_key:
        return None

    url = f"{GEMINI_API_BASE}/interactions"
    timeout_sec = max(10.0, (timeout_ms or settings.gemini_timeout_ms) / 1000.0)
    try:
        async with httpx.AsyncClient(timeout=timeout_sec) as client:
            res = await client.post(
                url,
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": settings.google_api_key,
                },
                json={
                    "model": model or settings.gemini_model,
                    "system_instruction": system_instruction,
                    "input": input_content,
                    "store": False,
                    "generation_config": {"temperature": temperature},
                    "response_format": {
                        "type": "text",
                        "mime_type": "application/json",
                        "schema": schema,
                    },
                },
            )
        if res.status_code >= 400:
            logger.warning(
                "Gemini interactions JSON returned HTTP %s: %s",
                res.status_code,
                res.text[:240],
            )
            return None
        raw_text = _extract_interaction_text(res.json())
        if not raw_text:
            return None
        parsed = json.loads(_strip_json_fences(raw_text))
        return parsed if isinstance(parsed, dict) else None
    except Exception as exc:
        logger.warning("Gemini interactions JSON request fallback triggered: %s", exc)
        return None


async def transcribe_audio_with_gemini(
    audio_bytes: bytes, mime_type: str | None
) -> dict[str, Any]:
    settings = get_settings()
    if not settings.google_api_key:
        return {"transcript": "", "transcribed": False, "reason": "no-api-key"}

    clean_mime = (mime_type or "").split(";")[0].strip() or "audio/webm"
    b64_audio = base64.b64encode(audio_bytes).decode("ascii")
    timeout_sec = settings.gemini_timeout_ms / 1000.0

    try:
        async with httpx.AsyncClient(timeout=timeout_sec) as client:
            res = await client.post(
                f"{GEMINI_API_BASE}/interactions",
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": settings.google_api_key,
                },
                json={
                    "model": settings.gemini_transcribe_model,
                    "store": False,
                    "input": [
                        {
                            "type": "audio",
                            "data": b64_audio,
                            "mime_type": clean_mime,
                        }
                    ],
                },
            )
        if res.status_code >= 400:
            return {"transcript": "", "transcribed": False, "reason": "upstream-failed"}
        transcript = _extract_interaction_text(res.json()).strip()
        if transcript:
            return {"transcript": transcript, "transcribed": True}
        return {"transcript": "", "transcribed": False, "reason": "upstream-failed"}
    except Exception as exc:
        logger.warning("Gemini audio transcription failed: %s", exc)
        return {"transcript": "", "transcribed": False, "reason": "upstream-failed"}
