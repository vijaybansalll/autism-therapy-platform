"""Standardized JSON/error HTTP response helpers matching Next.js API contracts."""

from __future__ import annotations

import json
from typing import Any

from starlette.datastructures import FormData
from starlette.requests import Request
from starlette.responses import JSONResponse


def api_error(message: str, status_code: int, details: Any = None) -> JSONResponse:
    """Returns a non-cacheable JSON error response `{ error, details? }`."""
    payload: dict[str, Any] = {"error": message}
    if details is not None:
        payload["details"] = details
    return JSONResponse(
        content=payload,
        status_code=status_code,
        headers={"Cache-Control": "no-store"},
    )


def api_json(data: Any, status_code: int = 200) -> JSONResponse:
    return JSONResponse(
        content=data,
        status_code=status_code,
        headers={"Cache-Control": "no-store"},
    )


async def read_json_body(request: Request) -> tuple[bool, Any]:
    """Parses a JSON request body safely, returning a 400 api_error response if malformed."""
    try:
        raw = await request.body()
        data = json.loads(raw.decode("utf-8"))
        return True, data
    except Exception:
        return False, api_error("Malformed JSON request body.", 400)


async def read_form_data(request: Request) -> tuple[bool, FormData | JSONResponse]:
    """Parses multipart form data safely, returning a 400 api_error response if malformed."""
    try:
        form = await request.form()
        return True, form
    except Exception:
        return False, api_error("Malformed multipart form data.", 400)


def handle_upload_error(exc: Exception, fallback_message: str) -> JSONResponse:
    msg = str(exc)
    is_size_limit = "file size limit" in msg.lower()
    return api_error(
        msg if is_size_limit else fallback_message,
        413 if is_size_limit else 500,
    )
