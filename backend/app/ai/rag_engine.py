"""Local hybrid vector + lexical RAG engine mirroring `src/server/ai/rag-engine.ts`."""

from __future__ import annotations

import asyncio
import hashlib
import math
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.ai.gemini_client import embed_text_with_gemini, is_gemini_configured
from app.config import get_settings
from app.models.domain import VideoCaptionCue, VideoRecord
from app.storage.json_store import JsonFileStore
from app.storage.paths import get_index_file_path
from app.utils.formatters import format_timestamp

STOP_WORDS = {
    "the",
    "and",
    "for",
    "with",
    "that",
    "this",
    "from",
    "what",
    "when",
    "where",
    "which",
    "how",
    "can",
    "does",
    "into",
    "about",
    "your",
    "their",
    "they",
    "are",
    "was",
    "were",
    "will",
    "have",
    "has",
}


def _normalize_rag_index(raw: Any) -> dict[str, Any]:
    chunks = raw.get("chunks") if isinstance(raw, dict) else []
    return {"chunks": chunks if isinstance(chunks, list) else []}


_rag_store: JsonFileStore[dict[str, Any]] = JsonFileStore(
    get_file_path=lambda: get_index_file_path("rag-index.json"),
    create_default=lambda: {"chunks": []},
    normalize=_normalize_rag_index,
)


@dataclass(slots=True)
class RagChunkMatch:
    chunk: dict[str, Any]
    score: float


def _hash_content(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def _tokenize(text: str) -> list[str]:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", text.lower())
    return [w for w in cleaned.split() if len(w) >= 2 and w not in STOP_WORDS]


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    mag_a = math.sqrt(sum(x * x for x in a))
    mag_b = math.sqrt(sum(y * y for y in b))
    denom = mag_a * mag_b
    return dot / denom if denom > 0 else 0.0


def _lexical_score(query_tokens: list[str], doc_text: str) -> float:
    if not query_tokens:
        return 0.0
    haystack = doc_text.lower()
    hits = sum(1 for token in query_tokens if token in haystack)
    return hits / len(query_tokens)


def build_rag_chunks_for_video(video: VideoRecord) -> list[dict[str, Any]]:
    chunks: list[dict[str, Any]] = []

    overview_parts = [
        f"Lesson: {video.title}",
        f"Category: {video.category}",
        f"Target Age: {video.targetAge}" if video.targetAge else "",
        f"Therapy Goal: {video.therapyGoal}" if video.therapyGoal else "",
        f"Description: {video.description}" if video.description else "",
        f"Overview: {video.analysis.overview}" if video.analysis.overview else "",
        (
            f"Topics: {', '.join(video.analysis.detectedTopics)}"
            if video.analysis.detectedTopics
            else ""
        ),
    ]
    overview_text = " | ".join(p for p in overview_parts if p)
    chunks.append(
        {
            "id": f"{video.id}::overview",
            "videoId": video.id,
            "videoTitle": video.title,
            "category": video.category,
            "sourceType": "overview",
            "timestamp": 0,
            "title": f"{video.title} — Overview",
            "content": overview_text,
            "contentHash": _hash_content(overview_text),
        }
    )

    for ch in video.chapters:
        bp_text = "; ".join(
            f"[{format_timestamp(b.timestamp)}] {b.label}"
            + (f" ({b.note})" if b.note else "")
            for b in ch.breakpoints
        )
        ch_parts = [
            f"Step {ch.index}: {ch.title} ({format_timestamp(ch.startTime)}–{format_timestamp(ch.endTime)})",
            ch.summary,
            f"Key cues: {'; '.join(ch.keyPoints)}" if ch.keyPoints else "",
            f"Breakpoints: {bp_text}" if bp_text else "",
        ]
        content = " | ".join(p for p in ch_parts if p)
        chunks.append(
            {
                "id": f"{video.id}::chapter::{ch.id}",
                "videoId": video.id,
                "videoTitle": video.title,
                "category": video.category,
                "sourceType": "chapter",
                "chapterId": ch.id,
                "chapterIndex": ch.index,
                "timestamp": ch.startTime,
                "title": f"Step {ch.index}: {ch.title}",
                "content": content,
                "contentHash": _hash_content(content),
            }
        )

    for faq in video.faqs or []:
        content = f"Q: {faq.question} | A: {faq.answer}"
        chunks.append(
            {
                "id": f"{video.id}::faq::{faq.id}",
                "videoId": video.id,
                "videoTitle": video.title,
                "category": video.category,
                "sourceType": "faq",
                "timestamp": 0,
                "title": faq.question,
                "content": content,
                "contentHash": _hash_content(content),
            }
        )

    captions = video.analysis.captions or []
    if captions:
        window_sec = 15.0
        bucket: list[VideoCaptionCue] = []
        bucket_index = 1

        def _flush() -> None:
            nonlocal bucket, bucket_index
            if not bucket:
                return
            start = bucket[0].startTime
            end = bucket[-1].endTime
            matching_ch = next(
                (c for c in video.chapters if c.startTime <= start < c.endTime),
                video.chapters[0] if video.chapters else None,
            )
            transcript_text = " ".join(
                f"[{format_timestamp(c.startTime)}] {c.text}" for c in bucket
            )
            content = (
                f"Video Captions ({format_timestamp(start)}–{format_timestamp(end)}): "
                f"{transcript_text}"
            )
            chunks.append(
                {
                    "id": f"{video.id}::caption::{bucket_index}",
                    "videoId": video.id,
                    "videoTitle": video.title,
                    "category": video.category,
                    "sourceType": "caption",
                    "chapterId": matching_ch.id if matching_ch else None,
                    "chapterIndex": matching_ch.index if matching_ch else None,
                    "timestamp": start,
                    "title": f"Captions {format_timestamp(start)}–{format_timestamp(end)}",
                    "content": content,
                    "contentHash": _hash_content(content),
                }
            )
            bucket_index += 1
            bucket = []

        for cue in captions:
            if bucket and cue.startTime - bucket[0].startTime >= window_sec:
                _flush()
            bucket.append(cue)
        _flush()

    return chunks


async def index_video_for_rag(video: VideoRecord) -> list[dict[str, Any]]:
    drafts = build_rag_chunks_for_video(video)
    settings = get_settings()
    use_gemini = is_gemini_configured()
    target_model = settings.gemini_embedding_model if use_gemini else "lexical"

    existing_state = await _rag_store.read()
    existing_by_id = {
        c.get("id"): c for c in existing_state["chunks"] if isinstance(c, dict)
    }

    now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")

    async def _build_chunk(draft: dict[str, Any]) -> dict[str, Any]:
        existing = existing_by_id.get(draft["id"])
        same_content = (
            existing is not None
            and existing.get("contentHash") == draft["contentHash"]
            and existing.get("embeddingModel") == target_model
            and (not use_gemini or bool(existing.get("embedding")))
        )
        if same_content and existing is not None:
            return existing

        embedding: list[float] = []
        if use_gemini:
            emb = await embed_text_with_gemini(
                draft["content"],
                mode="document",
                title=f"{video.title} — {draft['title']}",
            )
            if emb:
                embedding = emb

        return {
            **draft,
            "embeddingModel": settings.gemini_embedding_model if embedding else "lexical",
            "embedding": embedding,
            "updatedAt": now_iso,
        }

    next_chunks = list(await asyncio.gather(*(_build_chunk(d) for d in drafts)))

    await _rag_store.update(
        lambda state: {
            "chunks": [
                *[c for c in state["chunks"] if c.get("videoId") != video.id],
                *next_chunks,
            ]
        }
    )
    return next_chunks


async def remove_video_from_rag(video_id: str) -> None:
    await _rag_store.update(
        lambda state: {
            "chunks": [c for c in state["chunks"] if c.get("videoId") != video_id]
        }
    )


async def retrieve_relevant_knowledge(
    *,
    query: str,
    active_video: VideoRecord | None = None,
    all_videos: list[VideoRecord] | None = None,
    top_k: int = 5,
) -> list[RagChunkMatch]:
    query_text = query.strip()
    query_tokens = _tokenize(query_text)

    stored_chunks = (await _rag_store.read())["chunks"]
    indexed_ids = {c.get("videoId") for c in stored_chunks if isinstance(c, dict)}
    gemini_ready = is_gemini_configured()

    if active_video:
        active_chunks = [
            c for c in stored_chunks if isinstance(c, dict) and c.get("videoId") == active_video.id
        ]
        needs_upgrade = gemini_ready and any(not c.get("embedding") for c in active_chunks)
        if active_video.id not in indexed_ids or needs_upgrade:
            await index_video_for_rag(active_video)
            indexed_ids.add(active_video.id)
    if all_videos:
        for vid in all_videos[:12]:
            if vid.id not in indexed_ids:
                await index_video_for_rag(vid)
                indexed_ids.add(vid.id)

    chunks = (await _rag_store.read())["chunks"]
    if not chunks:
        return []

    query_embedding = (
        await embed_text_with_gemini(query_text, mode="query")
        if query_text and is_gemini_configured()
        else None
    )

    scored: list[RagChunkMatch] = []
    for chunk in chunks:
        emb = chunk.get("embedding") or []
        vec_score = (
            max(0.0, cosine_similarity(query_embedding, emb))
            if query_embedding and len(emb) == len(query_embedding)
            else 0.0
        )
        lex = _lexical_score(
            query_tokens,
            f"{chunk.get('videoTitle', '')} {chunk.get('title', '')} {chunk.get('content', '')}",
        )
        active_boost = (
            0.12 if active_video and chunk.get("videoId") == active_video.id else 0.0
        )
        combined = (
            vec_score * 0.72 + lex * 0.28 + active_boost
            if query_embedding and len(emb) == len(query_embedding)
            else lex + active_boost
        )
        scored.append(RagChunkMatch(chunk=chunk, score=round(combined, 4)))

    scored.sort(key=lambda item: item.score, reverse=True)
    return scored[:top_k]


async def score_rag_visual_similarity(
    *,
    video: VideoRecord,
    webcam_summary: str,
    video_summary: str,
    chapter_index: int | None = None,
) -> int:
    cam_text = webcam_summary.strip()
    vid_text = video_summary.strip()
    if not cam_text:
        return 50

    chunks = (await _rag_store.read())["chunks"]
    if not any(c.get("videoId") == video.id for c in chunks):
        await index_video_for_rag(video)
        chunks = (await _rag_store.read())["chunks"]

    video_chunks = [c for c in chunks if c.get("videoId") == video.id]
    relevant_chunks = [
        c
        for c in video_chunks
        if c.get("sourceType") in ("overview", "caption", "faq")
        or (chapter_index is not None and c.get("chapterIndex") == chapter_index)
    ]
    target_chunks = relevant_chunks or video_chunks
    combined_rag_text = f"{vid_text} {' '.join(str(c.get('content', '')) for c in target_chunks)}"
    lex = _lexical_score(_tokenize(cam_text), combined_rag_text)

    if is_gemini_configured():
        cam_emb = await embed_text_with_gemini(cam_text, mode="query")
        vid_emb = (
            await embed_text_with_gemini(vid_text, mode="document") if vid_text else None
        )
        if cam_emb:
            direct_cos = (
                max(0.0, cosine_similarity(cam_emb, vid_emb))
                if vid_emb and len(vid_emb) == len(cam_emb)
                else 0.0
            )
            best_chunk_cos = 0.0
            for chunk in target_chunks:
                emb = chunk.get("embedding") or []
                if len(emb) == len(cam_emb):
                    sim = max(0.0, cosine_similarity(cam_emb, emb))
                    if sim > best_chunk_cos:
                        best_chunk_cos = sim

            raw_vec = (
                direct_cos * 0.65 + best_chunk_cos * 0.35
                if direct_cos > 0 and best_chunk_cos > 0
                else max(direct_cos, best_chunk_cos)
            )
            calibrated_vec = max(0.0, min(1.0, (raw_vec - 0.38) / 0.5))
            score = (calibrated_vec * 0.82 + lex * 0.18) * 100
            return round(max(0.0, min(100.0, score)))

    return round(max(0.0, min(100.0, lex * 100)))


async def score_rag_overall_meaning_similarity(
    *,
    video: VideoRecord,
    webcam_meaning_summary: str,
) -> int:
    """Scores semantic similarity between the webcam session's overall meaning and the therapy video's meaning."""
    faq_text = " ".join(f"{f.question} {f.answer}" for f in (video.faqs or [])[:6])
    overall_video_meaning = " ".join(
        part
        for part in [
            video.title,
            video.category,
            video.therapyGoal or "",
            video.description,
            video.analysis.overview,
            faq_text,
        ]
        if part
    )
    return await score_rag_visual_similarity(
        video=video,
        webcam_summary=webcam_meaning_summary,
        video_summary=overall_video_meaning,
        chapter_index=None,
    )


async def get_rag_stats() -> dict[str, int]:
    chunks = (await _rag_store.read())["chunks"]
    video_ids = {c.get("videoId") for c in chunks if isinstance(c, dict) and c.get("videoId")}
    return {
        "indexedChunks": len(chunks),
        "indexedVideos": len(video_ids),
    }


def reset_rag_store_cache() -> None:
    _rag_store.invalidate_cache()
