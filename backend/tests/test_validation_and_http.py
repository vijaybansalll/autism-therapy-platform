"""Unit tests for typed schema validation, HTTP hardening, range parsing, and OpenAI fallback."""

from __future__ import annotations

import json

import pytest

from app.ai.gemini_client import _extract_interaction_text, request_gemini_json
from app.ai.openai_client import transcribe_audio_with_openai
from app.http.media_stream import parse_byte_range_header
from app.http.responses import api_error, handle_upload_error
from app.models.domain import (
    SupportRequest,
    ValidationError,
    parse_safe_id,
    parse_scene_samples_json,
)


def test_parse_byte_range_header_rfc9110():
    bounded = parse_byte_range_header("bytes=0-99", 1000)
    assert bounded.valid is True
    assert (bounded.start, bounded.end) == (0, 99)

    open_ended = parse_byte_range_header("bytes=100-", 1000, max_chunk_bytes=250)
    assert open_ended.valid is True
    assert (open_ended.start, open_ended.end) == (100, 349)

    suffix = parse_byte_range_header("bytes=-120", 1000)
    assert suffix.valid is True
    assert (suffix.start, suffix.end) == (880, 999)


def test_parse_byte_range_header_rejects_invalid_and_empty():
    assert parse_byte_range_header("bytes=abc-def", 1000).valid is False
    assert parse_byte_range_header("bytes=-", 1000).valid is False
    assert parse_byte_range_header("bytes=500-100", 1000).valid is False
    assert parse_byte_range_header("bytes=1000-1050", 1000).valid is False
    assert parse_byte_range_header("bytes=0-10", 0).valid is False


def test_safe_id_and_scene_samples_and_support_schema():
    assert parse_safe_id("vid-123_abc") == "vid-123_abc"
    assert parse_safe_id("../etc/passwd") is None
    assert parse_safe_id("id/with/slash") is None

    samples = parse_scene_samples_json(
        json.dumps([{"timestamp": 1.5, "deltaScore": 0.42}, {"timestamp": "bad"}])
    )
    assert len(samples) == 1
    assert samples[0].timestamp == 1.5
    assert parse_scene_samples_json("not-json") == []

    with pytest.raises(ValidationError):
        SupportRequest.model_validate({"videoId": "vid-1", "message": "   "})

    valid = SupportRequest.model_validate({"videoId": "vid-1", "message": "Help"})
    assert valid.videoId == "vid-1"


def test_api_error_and_upload_error_mapping():
    res = api_error("Bad request", 400)
    assert res.status_code == 400
    assert res.headers["cache-control"] == "no-store"

    too_large = handle_upload_error(
        RuntimeError("Exceeds file size limit of 100 MB"),
        "Upload failed",
    )
    assert too_large.status_code == 413

    generic = handle_upload_error(RuntimeError("Disk full"), "Upload failed")
    assert generic.status_code == 500


@pytest.mark.anyio
async def test_openai_transcription_handles_network_error(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-invalid")

    class FailingAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            raise RuntimeError("Network unreachable")

    monkeypatch.setattr("app.ai.openai_client.httpx.AsyncClient", FailingAsyncClient)
    result = await transcribe_audio_with_openai(b"audio", "clip.webm", "audio/webm")
    assert result == {
        "transcript": "",
        "transcribed": False,
        "reason": "upstream-failed",
    }


@pytest.mark.anyio
async def test_gemini_extracts_steps_model_output_and_ignores_thought(monkeypatch):
    sample_payload = {
        "status": "completed",
        "steps": [
            {"type": "thought", "signature": "sig-ignored"},
            {
                "type": "model_output",
                "content": [{"type": "text", "text": '```json\n{"reply": "Focus on blocks"}\n```'}],
            },
        ],
    }
    assert "Focus on blocks" in _extract_interaction_text(sample_payload)
    assert "sig-ignored" not in _extract_interaction_text(sample_payload)

    monkeypatch.setenv("GOOGLE_API_KEY", "test-gemini-key")

    class FakeResponse:
        status_code = 200
        text = ""

        def json(self):
            return sample_payload

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            return FakeResponse()

    monkeypatch.setattr("app.ai.gemini_client.httpx.AsyncClient", FakeAsyncClient)
    parsed = await request_gemini_json(
        system_instruction="Return JSON.",
        input_content="Hello",
        schema={"type": "object"},
    )
    assert parsed == {"reply": "Focus on blocks"}
