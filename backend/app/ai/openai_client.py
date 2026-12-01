"""OpenAI REST client for structured JSON chat completions and Whisper transcription."""

from __future__ import annotations

import json
import logging
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)


async def request_openai_json(
    *,
    messages: list[dict[str, Any]],
    temperature: float = 0.3,
    model: str | None = None,
) -> dict[str, Any] | None:
    settings = get_settings()
    if not settings.openai_api_key:
        return None

    timeout_sec = settings.openai_timeout_ms / 1000.0
    try:
        async with httpx.AsyncClient(timeout=timeout_sec) as client:
            res = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {settings.openai_api_key}",
                },
                json={
                    "model": model or settings.openai_model,
                    "temperature": temperature,
                    "response_format": {"type": "json_object"},
                    "messages": messages,
                },
            )
        if res.status_code >= 400:
            return None
        data = res.json()
        choices = data.get("choices") or []
        content = (choices[0].get("message") or {}).get("content") if choices else None
        if not isinstance(content, str) or not content.strip():
            return None
        parsed = json.loads(content)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


async def transcribe_audio_with_openai(
    audio_bytes: bytes, file_name: str, mime_type: str | None
) -> dict[str, Any]:
    settings = get_settings()
    if not settings.openai_api_key:
        return {"transcript": "", "transcribed": False, "reason": "no-api-key"}

    timeout_sec = settings.openai_timeout_ms / 1000.0
    clean_name = file_name or "voice-input.webm"
    clean_mime = mime_type or "audio/webm"
    try:
        async with httpx.AsyncClient(timeout=timeout_sec) as client:
            res = await client.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                files={"file": (clean_name, audio_bytes, clean_mime)},
                data={"model": "whisper-1"},
            )
        if res.status_code >= 400:
            return {"transcript": "", "transcribed": False, "reason": "upstream-failed"}
        data = res.json()
        transcript = str(data.get("text") or "").strip()
        if transcript:
            return {"transcript": transcript, "transcribed": True}
        return {"transcript": "", "transcribed": False, "reason": "upstream-failed"}
    except Exception as exc:
        logger.warning("OpenAI audio transcription failed: %s", exc)
        return {"transcript": "", "transcribed": False, "reason": "upstream-failed"}
