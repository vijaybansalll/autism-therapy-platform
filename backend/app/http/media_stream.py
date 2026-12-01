"""RFC 9110 byte-range parsing and async media file streaming."""

from __future__ import annotations

import re
from collections.abc import AsyncIterator
from dataclasses import dataclass
from pathlib import Path

from starlette.requests import Request
from starlette.responses import JSONResponse, Response, StreamingResponse

MAX_CHUNK_BYTES = 2 * 1024 * 1024  # 2 MB cap matching Next.js media-stream.ts
READ_BLOCK_BYTES = 64 * 1024
RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$", re.IGNORECASE)


@dataclass(frozen=True, slots=True)
class ParsedByteRange:
    valid: bool
    start: int = 0
    end: int = 0


def parse_byte_range_header(
    range_header: str,
    file_size: int,
    max_chunk_bytes: int = MAX_CHUNK_BYTES,
) -> ParsedByteRange:
    """Parses `Range: bytes=...` per RFC 9110 (bounded, open-ended, and suffix ranges)."""
    if file_size <= 0:
        return ParsedByteRange(valid=False)

    match = RANGE_RE.fullmatch(range_header.strip())
    if not match:
        return ParsedByteRange(valid=False)

    raw_start, raw_end = match.group(1), match.group(2)
    if not raw_start and not raw_end:
        return ParsedByteRange(valid=False)

    if not raw_start and raw_end:
        try:
            suffix_len = int(raw_end)
        except ValueError:
            return ParsedByteRange(valid=False)
        if suffix_len <= 0:
            return ParsedByteRange(valid=False)
        start = max(0, file_size - suffix_len)
        end = min(file_size - 1, start + max_chunk_bytes - 1)
        return ParsedByteRange(valid=True, start=start, end=end)

    try:
        start = int(raw_start)
    except ValueError:
        return ParsedByteRange(valid=False)
    if start < 0 or start >= file_size:
        return ParsedByteRange(valid=False)

    requested_end: int | None = None
    if raw_end:
        try:
            requested_end = int(raw_end)
        except ValueError:
            return ParsedByteRange(valid=False)
        if requested_end < start:
            return ParsedByteRange(valid=False)

    end = (
        min(file_size - 1, requested_end, start + max_chunk_bytes - 1)
        if requested_end is not None
        else min(file_size - 1, start + max_chunk_bytes - 1)
    )
    return (
        ParsedByteRange(valid=True, start=start, end=end)
        if start <= end
        else ParsedByteRange(valid=False)
    )


async def _iter_file_slice(path: Path, start: int, end: int) -> AsyncIterator[bytes]:
    remaining = end - start + 1
    with path.open("rb") as fh:
        if start > 0:
            fh.seek(start)
        while remaining > 0:
            chunk = fh.read(min(READ_BLOCK_BYTES, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


async def stream_media_file(
    request: Request,
    file_path: Path,
    content_type: str,
    cache_control: str | None = None,
) -> Response:
    """Streams a local video file with full 200, 206 Partial Content, or 416 handling."""
    if not file_path.is_file():
        return JSONResponse({"error": "Media file missing"}, status_code=404)

    file_size = file_path.stat().st_size
    range_header = request.headers.get("range")
    base_headers: dict[str, str] = {
        "Accept-Ranges": "bytes",
        "Content-Type": content_type,
    }
    if cache_control:
        base_headers["Cache-Control"] = cache_control

    if range_header:
        parsed = parse_byte_range_header(range_header, file_size)
        if not parsed.valid:
            return Response(
                content=None,
                status_code=416,
                headers={"Content-Range": f"bytes */{file_size}"},
            )
        chunk_size = parsed.end - parsed.start + 1
        return StreamingResponse(
            _iter_file_slice(file_path, parsed.start, parsed.end),
            status_code=206,
            media_type=content_type,
            headers={
                **base_headers,
                "Content-Range": f"bytes {parsed.start}-{parsed.end}/{file_size}",
                "Content-Length": str(chunk_size),
            },
        )

    if file_size == 0:
        return Response(
            content=None,
            status_code=200,
            headers={**base_headers, "Content-Length": "0"},
        )

    return StreamingResponse(
        _iter_file_slice(file_path, 0, file_size - 1),
        status_code=200,
        media_type=content_type,
        headers={**base_headers, "Content-Length": str(file_size)},
    )
