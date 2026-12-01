"""Supabase Storage REST helpers for buckets, signed URLs, uploads, and streaming."""

from __future__ import annotations

import base64
import logging
import re
from collections.abc import AsyncIterator
from urllib.parse import quote

import httpx
from starlette.requests import Request
from starlette.responses import Response, StreamingResponse

from app.db.supabase_client import get_supabase_credentials, supabase_headers

logger = logging.getLogger(__name__)

VIDEOS_BUCKET = "videos"
PRACTICE_BUCKET = "practice-uploads"

_verified_buckets: set[str] = set()
_IMAGE_DATA_URL_RE = re.compile(r"^data:(image/[a-zA-Z0-9+.-]+);base64,(.+)$")


def reset_cloud_storage_cache() -> None:
    _verified_buckets.clear()


def _normalize_storage_url(base_url: str, raw_url: str) -> str:
    if raw_url.startswith("http://") or raw_url.startswith("https://"):
        return raw_url
    cleaned = raw_url if raw_url.startswith("/") else f"/{raw_url}"
    if not cleaned.startswith("/storage/v1"):
        cleaned = f"/storage/v1{cleaned}"
    return f"{base_url}{cleaned}"


async def ensure_storage_bucket(bucket: str) -> None:
    if bucket in _verified_buckets:
        return

    base_url, _ = get_supabase_credentials()
    headers = supabase_headers(content_type=None)
    async with httpx.AsyncClient(timeout=20.0) as client:
        res = await client.get(f"{base_url}/storage/v1/bucket/{bucket}", headers=headers)
        if res.status_code == 200:
            _verified_buckets.add(bucket)
            return

        create_res = await client.post(
            f"{base_url}/storage/v1/bucket",
            headers=supabase_headers(),
            json={"id": bucket, "name": bucket, "public": True},
        )
        if create_res.status_code >= 400:
            body_text = create_res.text.lower()
            if "already exists" not in body_text and "duplicate" not in body_text:
                raise RuntimeError(
                    f'Failed to prepare Supabase Storage bucket "{bucket}": {create_res.text}'
                )
    _verified_buckets.add(bucket)


async def upload_binary_to_cloud(
    *,
    bucket: str,
    object_path: str,
    data: bytes,
    content_type: str,
) -> str:
    await ensure_storage_bucket(bucket)
    base_url, _ = get_supabase_credentials()
    headers = {
        **supabase_headers(content_type=content_type),
        "x-upsert": "true",
    }
    encoded_path = quote(object_path, safe="/")
    async with httpx.AsyncClient(timeout=120.0) as client:
        res = await client.post(
            f"{base_url}/storage/v1/object/{bucket}/{encoded_path}",
            headers=headers,
            content=data,
        )
    if res.status_code >= 400:
        msg = res.text or f"HTTP {res.status_code}"
        lower = msg.lower()
        if "maximum allowed size" in lower or "payload too large" in lower:
            raise RuntimeError(
                f"Video exceeds Supabase Storage's file size limit ({msg}). "
                "Compress the file under 50 MB or raise the limit in Supabase Storage Settings."
            )
        raise RuntimeError(f"Supabase Storage upload failed ({bucket}/{object_path}): {msg}")
    return object_path


async def create_signed_cloud_upload_url(
    *,
    bucket: str,
    object_path: str,
) -> dict[str, str]:
    await ensure_storage_bucket(bucket)
    base_url, _ = get_supabase_credentials()
    headers = {**supabase_headers(content_type=None), "x-upsert": "true"}
    encoded_path = quote(object_path, safe="/")
    async with httpx.AsyncClient(timeout=20.0) as client:
        res = await client.post(
            f"{base_url}/storage/v1/object/upload/sign/{bucket}/{encoded_path}",
            headers=headers,
        )
    if res.status_code >= 400:
        raise RuntimeError(
            f"Failed to create signed upload URL ({bucket}/{object_path}): {res.text}"
        )
    payload = res.json()
    raw_url = payload.get("url") or payload.get("signedUrl") or ""
    token = payload.get("token") or ""
    if not raw_url:
        raise RuntimeError(
            f"Failed to create signed upload URL ({bucket}/{object_path}): Missing signed URL"
        )
    signed_url = _normalize_storage_url(base_url, raw_url)
    if not token and "token=" in signed_url:
        token = signed_url.split("token=", 1)[1].split("&", 1)[0]
    return {
        "signedUrl": signed_url,
        "token": token,
        "path": object_path,
    }


def _extension_for_image_mime(mime_type: str) -> str:
    lower = mime_type.lower()
    if "png" in lower:
        return ".png"
    if "webp" in lower:
        return ".webp"
    return ".jpg"


async def upload_poster_data_url_to_cloud(
    *,
    bucket: str,
    record_id: str,
    data_url: str | None,
) -> str | None:
    if not data_url:
        return None
    match = _IMAGE_DATA_URL_RE.fullmatch(data_url.strip())
    if not match:
        return data_url

    mime_type, b64_body = match.group(1), match.group(2)
    object_path = f"posters/{record_id}{_extension_for_image_mime(mime_type)}"
    try:
        raw_bytes = base64.b64decode(b64_body)
        await upload_binary_to_cloud(
            bucket=bucket,
            object_path=object_path,
            data=raw_bytes,
            content_type=mime_type,
        )
        base_url, _ = get_supabase_credentials()
        return f"{base_url}/storage/v1/object/public/{bucket}/{quote(object_path, safe='/')}"
    except Exception as exc:
        logger.warning("Poster cloud upload failed, keeping inline data URL: %s", exc)
        return data_url


async def delete_cloud_objects(*, bucket: str, object_paths: list[str]) -> None:
    paths = [p for p in object_paths if p]
    if not paths:
        return
    base_url, _ = get_supabase_credentials()
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            await client.request(
                "DELETE",
                f"{base_url}/storage/v1/object/{bucket}",
                headers=supabase_headers(),
                json={"prefixes": paths},
            )
    except Exception:
        return


async def stream_from_cloud_storage(
    *,
    request: Request,
    bucket: str,
    object_path: str,
    fallback_content_type: str,
    cache_control: str | None = None,
) -> Response | None:
    base_url, _ = get_supabase_credentials()
    encoded_path = quote(object_path, safe="/")
    async with httpx.AsyncClient(timeout=20.0) as client:
        sign_res = await client.post(
            f"{base_url}/storage/v1/object/sign/{bucket}/{encoded_path}",
            headers=supabase_headers(),
            json={"expiresIn": 3600},
        )
    if sign_res.status_code >= 400:
        return None
    sign_data = sign_res.json()
    raw_signed = sign_data.get("signedURL") or sign_data.get("signedUrl")
    if not raw_signed:
        return None

    signed_url = _normalize_storage_url(base_url, raw_signed)
    range_header = request.headers.get("range")
    req_headers = {"Range": range_header} if range_header else None

    upstream_client = httpx.AsyncClient(timeout=60.0)
    try:
        upstream_req = upstream_client.build_request("GET", signed_url, headers=req_headers)
        upstream = await upstream_client.send(upstream_req, stream=True)
    except Exception:
        await upstream_client.aclose()
        return None

    if upstream.status_code in (400, 404):
        await upstream.aclose()
        await upstream_client.aclose()
        return None

    if upstream.status_code == 416:
        cr = upstream.headers.get("content-range")
        await upstream.aclose()
        await upstream_client.aclose()
        return Response(
            content=None,
            status_code=416,
            headers={"Content-Range": cr} if cr else None,
        )

    if upstream.status_code not in (200, 206):
        await upstream.aclose()
        await upstream_client.aclose()
        return None

    resp_headers: dict[str, str] = {
        "Content-Type": upstream.headers.get("content-type") or fallback_content_type,
        "Accept-Ranges": "bytes",
    }
    if content_length := upstream.headers.get("content-length"):
        resp_headers["Content-Length"] = content_length
    if content_range := upstream.headers.get("content-range"):
        resp_headers["Content-Range"] = content_range
    if cache_control:
        resp_headers["Cache-Control"] = cache_control

    async def _stream_body() -> AsyncIterator[bytes]:
        try:
            async for chunk in upstream.aiter_bytes():
                yield chunk
        finally:
            await upstream.aclose()
            await upstream_client.aclose()

    return StreamingResponse(
        _stream_body(),
        status_code=upstream.status_code,
        headers=resp_headers,
    )


async def download_cloud_object(
    *,
    bucket: str,
    object_path: str,
    max_bytes: int = 75 * 1024 * 1024,
) -> bytes | None:
    """Download a Supabase Storage object up to `max_bytes` for server-side analysis."""
    base_url, _ = get_supabase_credentials()
    encoded_path = quote(object_path, safe="/")
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            sign_res = await client.post(
                f"{base_url}/storage/v1/object/sign/{bucket}/{encoded_path}",
                headers=supabase_headers(),
                json={"expiresIn": 300},
            )
        if sign_res.status_code >= 400:
            return None
        sign_data = sign_res.json()
        raw_signed = sign_data.get("signedURL") or sign_data.get("signedUrl")
        if not raw_signed:
            return None

        signed_url = _normalize_storage_url(base_url, raw_signed)
        async with httpx.AsyncClient(timeout=90.0) as client:
            async with client.stream("GET", signed_url) as res:
                if res.status_code >= 400:
                    return None
                raw_len = res.headers.get("content-length")
                if raw_len and raw_len.isdigit() and int(raw_len) > max_bytes:
                    return None
                chunks: list[bytes] = []
                total = 0
                async for chunk in res.aiter_bytes():
                    total += len(chunk)
                    if total > max_bytes:
                        return None
                    chunks.append(chunk)
                return b"".join(chunks) if chunks else None
    except Exception as exc:
        logger.warning("Failed to download cloud object (%s/%s): %s", bucket, object_path, exc)
        return None
