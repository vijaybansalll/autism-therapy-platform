"""Unit tests for storage stores, Supabase mappers, RAG engine, analyzer, comparator, and support."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.ai.rag_engine import (
    build_rag_chunks_for_video,
    cosine_similarity,
    index_video_for_rag,
    remove_video_from_rag,
    retrieve_relevant_knowledge,
)
from app.ai.support_engine import build_deterministic_support_reply
from app.ai.video_analyzer import (
    build_deterministic_video_analysis,
    normalize_ai_chapters,
)
from app.db.mappers import (
    from_plan_row,
    from_platform_user_row,
    from_practice_row,
    from_video_row,
    to_plan_row,
    to_platform_user_row,
    to_practice_row,
    to_video_row,
)
from app.db.supabase_client import check_supabase_connection, is_supabase_configured
from app.models.domain import (
    SUBSCRIPTION_PLANS,
    PlatformUser,
    PracticeSubmission,
    SceneSample,
    VideoRecord,
)
from app.services.practice_comparator import compare_practice_with_lesson
from app.storage.cloud_storage import (
    VIDEOS_BUCKET,
    create_signed_cloud_upload_url,
    upload_poster_data_url_to_cloud,
)
from app.storage.json_store import JsonFileStore
from app.storage.plans_store import (
    list_subscription_plans,
    update_subscription_plan_pricing,
)
from app.storage.practice_store import (
    create_practice_submission,
    delete_practice_submission,
    get_practice_submission_by_id,
    list_practice_submissions,
    resolve_practice_file_path,
    save_practice_video_file,
    update_practice_submission,
)
from app.storage.users_store import (
    create_platform_user,
    delete_platform_user,
    list_platform_users,
    update_platform_user,
)
from app.storage.videos_store import (
    create_video_record,
    delete_video_record,
    get_video_by_id,
    list_videos,
    list_videos_for_ui,
    resolve_video_file_path,
    save_uploaded_video_file,
    update_video_record,
)


@pytest.mark.anyio
async def test_json_file_store_atomic_updates(tmp_path):
    target = tmp_path / "sample.json"
    store = JsonFileStore(
        get_file_path=lambda: target,
        create_default=lambda: {"count": 0},
    )
    assert await store.read() == {"count": 0}
    updated = await store.update(lambda curr: {"count": curr["count"] + 5})
    assert updated == {"count": 5}
    store.invalidate_cache()
    assert await store.read() == {"count": 5}


@pytest.mark.anyio
async def test_videos_users_practice_plans_stores(isolated_env):
    stored = await save_uploaded_video_file("vid-u1", "demo.mp4", b"\x00\x00\x00\x18")
    assert stored == "vid-u1.mp4"
    assert resolve_video_file_path(stored).exists()

    past_iso = (datetime.now(UTC) - timedelta(minutes=2)).isoformat().replace("+00:00", "Z")
    analyzed = build_deterministic_video_analysis(
        title="Joint Attention",
        description="Look together calmly",
        category="Social Interaction",
        file_name="demo.mp4",
        duration=20,
        width=1280,
        height=720,
        scene_samples=[SceneSample(timestamp=0, deltaScore=0.2, thumbnailDataUrl="data:image/jpeg;base64,BBB")],
    )
    record = VideoRecord(
        id="vid-u1",
        title="Joint Attention",
        description="Look together calmly",
        category="Social Interaction",
        subscriptionType="basic",
        fileName="demo.mp4",
        mimeType="video/mp4",
        fileSize=4,
        duration=20,
        width=1280,
        height=720,
        storedFileName=stored,
        published=False,
        scheduledPublishAt=past_iso,
        createdAt=past_iso,
        updatedAt=past_iso,
        analysis=analyzed["analysis"],
        chapters=analyzed["chapters"],
        sceneSamples=[SceneSample(timestamp=0, deltaScore=0.2, thumbnailDataUrl="data:image/jpeg;base64,BBB")],
    )
    await create_video_record(record)
    assert (await get_video_by_id("vid-u1")) is not None

    published_ui = await list_videos_for_ui(published_only=True)
    assert len(published_ui) == 1
    assert published_ui[0].published is True
    assert published_ui[0].sceneSamples == []
    assert published_ui[0].chapters[0].thumbnailDataUrl is None

    updated_vid = await update_video_record(
        "vid-u1", lambda curr: curr.model_copy(update={"title": "Joint Attention v2"})
    )
    assert updated_vid is not None and updated_vid.title == "Joint Attention v2"
    assert (await list_videos())[0].title == "Joint Attention v2"

    # Users store
    users_initial = await list_platform_users()
    assert len(users_initial) >= 4
    created_user = await create_platform_user(name="Sam", email="sam@example.com")
    patched_user = await update_platform_user(
        created_user.id, lambda u: u.model_copy(update={"status": "suspended"})
    )
    assert patched_user is not None and patched_user.status == "suspended"
    assert await delete_platform_user(created_user.id) is True

    # Practice store
    pr_file = await save_practice_video_file("pr-1", "clip.webm", b"webm")
    assert resolve_practice_file_path(pr_file).exists()
    comparison = compare_practice_with_lesson(
        lesson=updated_vid,
        practice_duration=18,
        practice_samples=[SceneSample(timestamp=2, deltaScore=0.3)],
    )
    submission = PracticeSubmission(
        id="pr-1",
        videoId="vid-u1",
        videoTitle=updated_vid.title,
        learnerName="Aarav",
        fileName="clip.webm",
        mimeType="video/webm",
        fileSize=4,
        duration=18,
        storedFileName=pr_file,
        overallRating=comparison["overallRating"],  # type: ignore[arg-type]
        overallScore=comparison["overallScore"],  # type: ignore[arg-type]
        chapterRatings=comparison["chapterRatings"],  # type: ignore[arg-type]
        createdAt=past_iso,
        updatedAt=past_iso,
    )
    await create_practice_submission(submission)
    assert len(await list_practice_submissions(video_id="vid-u1")) == 1
    assert (await get_practice_submission_by_id("pr-1")) is not None
    reviewed = await update_practice_submission(
        "pr-1", lambda s: s.model_copy(update={"reviewedByAdmin": True})
    )
    assert reviewed is not None and reviewed.reviewedByAdmin is True
    assert await delete_practice_submission("pr-1") is True
    assert not resolve_practice_file_path(pr_file).exists()

    # Plans store
    plans = await list_subscription_plans()
    assert len(plans) == 4
    plan_res = await update_subscription_plan_pricing("basic", {"monthlyPrice": 25})
    assert plan_res is not None and plan_res["updated"].monthlyPrice == 25

    assert await delete_video_record("vid-u1") is True
    assert not resolve_video_file_path(stored).exists()


@pytest.mark.anyio
async def test_supabase_mappers_and_unconfigured_health(isolated_env):
    assert is_supabase_configured() is False
    assert await check_supabase_connection() == {"configured": False, "ready": False}

    analyzed = build_deterministic_video_analysis(
        title="Turn Taking",
        description="Guided turn taking",
        category="Social Skills",
        file_name="lesson.mp4",
        duration=60,
        width=1280,
        height=720,
        scene_samples=[],
    )
    vid = VideoRecord(
        id="vid-01",
        title="Turn Taking",
        description="Guided turn taking",
        category="Social Skills",
        subscriptionType="intermediate",
        faqs=analyzed["faqs"],
        fileName="lesson.mp4",
        mimeType="video/mp4",
        fileSize=2048,
        duration=60,
        width=1280,
        height=720,
        storedFileName="vid-01.mp4",
        published=True,
        createdAt="2026-11-27T00:00:00.000Z",
        updatedAt="2026-11-27T00:00:00.000Z",
        analysis=analyzed["analysis"],
        chapters=analyzed["chapters"],
        sceneSamples=[],
    )
    assert from_video_row(to_video_row(vid)) == vid

    user = PlatformUser(
        id="usr-01",
        name="Alex",
        email="alex@example.com",
        avatarUrl="data:image/svg+xml;utf8,<svg></svg>",
        role="Parent",
        childName="Sam",
        childAge="6 years",
        subscriptionPlan="advance",
        status="active",
        sessionsCompleted=5,
        joinedAt="2026-11-27T00:00:00.000Z",
    )
    assert from_platform_user_row(to_platform_user_row(user)) == user

    sub = PracticeSubmission(
        id="pr-01",
        videoId="vid-01",
        videoTitle="Turn Taking",
        learnerName="Sam",
        notes="Good focus",
        fileName="practice.webm",
        mimeType="video/webm",
        fileSize=1024,
        duration=30,
        storedFileName="pr-01.webm",
        overallRating="good",
        overallScore=82,
        chapterRatings=[],
        reviewedByAdmin=False,
        createdAt="2026-11-27T00:00:00.000Z",
        updatedAt="2026-11-27T00:00:00.000Z",
    )
    assert from_practice_row(to_practice_row(sub)) == sub
    assert from_plan_row(to_plan_row(SUBSCRIPTION_PLANS[1])) == SUBSCRIPTION_PLANS[1]

    url = "https://example.supabase.co/storage/v1/object/public/videos/posters/vid-01.jpg"
    assert (
        await upload_poster_data_url_to_cloud(bucket=VIDEOS_BUCKET, record_id="vid-01", data_url=url)
        == url
    )


@pytest.mark.anyio
async def test_rag_and_support_and_normalizer(isolated_env):
    assert cosine_similarity([1.0, 0.0], [1.0, 0.0]) == 1.0
    assert cosine_similarity([1.0, 0.0], [0.0, 1.0]) == 0.0

    analyzed = build_deterministic_video_analysis(
        title="Eye Contact Practice",
        description="Build calm eye contact",
        category="Social Interaction",
        file_name="eye.mp4",
        duration=40,
        width=1280,
        height=720,
        scene_samples=[],
    )
    vid = VideoRecord(
        id="vid-rag1",
        title="Eye Contact Practice",
        description="Build calm eye contact",
        category="Social Interaction",
        fileName="eye.mp4",
        mimeType="video/mp4",
        fileSize=100,
        duration=40,
        width=1280,
        height=720,
        storedFileName="vid-rag1.mp4",
        published=True,
        createdAt="2026-11-27T00:00:00.000Z",
        updatedAt="2026-11-27T00:00:00.000Z",
        analysis=analyzed["analysis"],
        chapters=analyzed["chapters"],
        faqs=analyzed["faqs"],
        sceneSamples=[],
    )

    chunks = build_rag_chunks_for_video(vid)
    assert any(c["sourceType"] == "overview" for c in chunks)
    assert any(c["sourceType"] == "chapter" for c in chunks)
    assert any(c["sourceType"] == "faq" for c in chunks)

    await index_video_for_rag(vid)
    matches = await retrieve_relevant_knowledge(query="wait time calm prompt", active_video=vid, top_k=3)
    assert len(matches) == 3

    teach_reply = build_deterministic_support_reply(
        video=vid, message="What does this therapy exercise teach?"
    )
    assert "teach" in teach_reply["reply"].lower()

    lesson_reply = build_deterministic_support_reply(
        video=vid, message="What lessons will the targeted child get?"
    )
    assert "targeted child" in lesson_reply["reply"].lower() or "learn" in lesson_reply["reply"].lower()

    reply = build_deterministic_support_reply(video=vid, message="Explain Step 1")
    assert "Step 1" in reply["reply"]

    off_topic = build_deterministic_support_reply(video=vid, message="What is the capital of France?")
    assert "strictly grounded" in off_topic["reply"].lower()

    norm_chapters = normalize_ai_chapters(
        ai_chapters=[{"index": 1, "title": "Step 1: Warmup", "startTime": 5, "endTime": 20}],
        duration=40,
        scene_samples=[],
        fallback_chapters=analyzed["chapters"],
    )
    assert norm_chapters[0].startTime == 0.0
    assert norm_chapters[-1].endTime == 40.0

    await remove_video_from_rag(vid.id)


@pytest.mark.anyio
async def test_create_signed_cloud_upload_url_omits_empty_json_content_type(
    isolated_env, monkeypatch
):
    monkeypatch.setenv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "srv-test-key")

    captured_headers: list[dict[str, str]] = []

    class FakeResponse:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload
            self.text = ""

        def json(self):
            return self._payload

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, headers=None):
            return FakeResponse(200, {"id": VIDEOS_BUCKET})

        async def post(self, url, headers=None, **kwargs):
            captured_headers.append(dict(headers or {}))
            return FakeResponse(
                200,
                {
                    "url": "/object/upload/sign/videos/abc123.mp4?token=tok-1",
                    "token": "tok-1",
                },
            )

    monkeypatch.setattr("app.storage.cloud_storage.httpx.AsyncClient", FakeAsyncClient)
    signed = await create_signed_cloud_upload_url(
        bucket=VIDEOS_BUCKET, object_path="abc123.mp4"
    )
    assert signed["token"] == "tok-1"
    assert (
        signed["signedUrl"]
        == "https://example.supabase.co/storage/v1/object/upload/sign/videos/abc123.mp4?token=tok-1"
    )
    assert len(captured_headers) == 1
    assert "Content-Type" not in captured_headers[0]
    assert captured_headers[0].get("x-upsert") == "true"


@pytest.mark.anyio
async def test_rag_upgrades_lexical_chunks_when_gemini_becomes_available(
    isolated_env, monkeypatch
):
    analyzed = build_deterministic_video_analysis(
        title="Color Sorting",
        description="Sort red and blue cups calmly.",
        category="Daily Routines",
        file_name="sorting.mp4",
        duration=20,
        width=1280,
        height=720,
        scene_samples=[],
    )
    vid = VideoRecord(
        id="vid-upgrade",
        title="Color Sorting",
        description="Sort red and blue cups calmly.",
        category="Daily Routines",
        fileName="sorting.mp4",
        mimeType="video/mp4",
        fileSize=100,
        duration=20,
        width=1280,
        height=720,
        storedFileName="vid-upgrade.mp4",
        published=True,
        createdAt="2026-12-01T00:00:00.000Z",
        updatedAt="2026-12-01T00:00:00.000Z",
        analysis=analyzed["analysis"],
        chapters=analyzed["chapters"],
        faqs=analyzed["faqs"],
        sceneSamples=[],
    )

    lexical_chunks = await index_video_for_rag(vid)
    assert all(c["embeddingModel"] == "lexical" for c in lexical_chunks)

    monkeypatch.setenv("GOOGLE_API_KEY", "fake-gemini-key")

    async def fake_embed(text: str, *, mode: str, title: str | None = None, dimensions: int = 768):
        return [0.25, 0.5, 0.75]

    monkeypatch.setattr("app.ai.rag_engine.embed_text_with_gemini", fake_embed)
    matches = await retrieve_relevant_knowledge(query="red and blue cups", active_video=vid, top_k=3)
    assert len(matches) == 3
    assert all(m.chunk["embeddingModel"] != "lexical" for m in matches)
    assert all(len(m.chunk["embedding"]) == 3 for m in matches)


def test_deterministic_faqs_focus_on_exercise_teaching_and_child_lessons():
    analyzed = build_deterministic_video_analysis(
        title="Turn-Taking With Sensory Rings",
        description="Teaches calm turn-taking and shared visual attention using textured rings.",
        category="Joint Attention",
        target_age="4–7 years",
        therapy_goal="waiting calmly for a turn and making eye contact",
        file_name="rings.mp4",
        duration=36,
        width=1280,
        height=720,
        scene_samples=[],
    )
    faqs = analyzed["faqs"]
    assert len(faqs) == 6
    combined_questions = " ".join(f.question.lower() for f in faqs)
    combined_answers = " ".join(f.answer.lower() for f in faqs)
    assert "teach" in combined_questions
    assert "lessons" in combined_questions
    assert "4–7 years" in combined_questions
    assert "waiting calmly for a turn" in combined_answers
    assert all("subscription plan" not in f.question.lower() for f in faqs)
    assert all("webcam practice comparison" not in f.question.lower() for f in faqs)
