"""Endpoint-level ASGI contract tests covering all migrated `/api/*` routes."""

from __future__ import annotations

from starlette.testclient import TestClient

from app.main import create_app


def _make_client() -> TestClient:
    return TestClient(create_app())


def test_health_and_admin_endpoints_contract(isolated_env):
    client = _make_client()

    health = client.get("/api/health")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "ok"
    assert body["storageReady"] is True
    assert body["supabaseConfigured"] is False

    # Plans GET & PATCH
    plans_res = client.get("/api/admin/plans")
    assert plans_res.status_code == 200
    assert len(plans_res.json()["plans"]) == 4

    patch_plan = client.patch(
        "/api/admin/plans",
        json={"id": "basic", "monthlyPrice": 22, "maxTherapies": None},
    )
    assert patch_plan.status_code == 200
    assert patch_plan.json()["plan"]["monthlyPrice"] == 22
    assert patch_plan.json()["plan"]["maxTherapies"] is None

    # Users CRUD
    users_res = client.get("/api/admin/users")
    assert users_res.status_code == 200
    assert len(users_res.json()["users"]) == 4

    create_user = client.post(
        "/api/admin/users",
        json={"name": "Neha Rao", "email": "neha@example.com", "childName": "Rohan"},
    )
    assert create_user.status_code == 201
    user_id = create_user.json()["user"]["id"]

    patch_user = client.patch(
        f"/api/admin/users/{user_id}",
        json={"status": "suspended", "subscriptionPlan": "advance"},
    )
    assert patch_user.status_code == 200
    assert patch_user.json()["user"]["status"] == "suspended"

    bad_user = client.patch("/api/admin/users/../bad", json={"name": "X"})
    assert bad_user.status_code in (400, 404)

    del_user = client.delete(f"/api/admin/users/{user_id}")
    assert del_user.status_code == 200
    assert del_user.json() == {"ok": True}


def test_videos_practice_ai_and_streaming_contract(isolated_env):
    client = _make_client()

    # upload-url local mode
    up_url = client.post(
        "/api/videos/upload-url",
        json={"fileName": "lesson.mp4", "contentType": "video/mp4", "fileSize": 1024},
    )
    assert up_url.status_code == 200
    assert up_url.json() == {"cloudUpload": False}

    bad_ext = client.post(
        "/api/videos/upload-url",
        json={"fileName": "notes.txt", "contentType": "text/plain", "fileSize": 100},
    )
    assert bad_ext.status_code == 400

    # Upload therapy video
    video_bytes = b"0123456789" * 20
    upload = client.post(
        "/api/videos",
        files={"file": ("joint-attention.mp4", video_bytes, "video/mp4")},
        data={
            "title": "Joint Attention Lesson",
            "category": "Social Interaction",
            "published": "true",
            "duration": "24",
        },
    )
    assert upload.status_code == 201
    video = upload.json()["video"]
    video_id = video["id"]
    assert video["published"] is True
    assert len(video["chapters"]) >= 3

    # List & get & patch & stream
    listed = client.get("/api/videos?published=true&ui=true")
    assert listed.status_code == 200
    assert len(listed.json()["videos"]) == 1

    fetched = client.get(f"/api/videos/{video_id}")
    assert fetched.status_code == 200
    assert fetched.json()["video"]["id"] == video_id

    patched = client.patch(
        f"/api/videos/{video_id}",
        json={"title": "Joint Attention Updated", "action": "reanalyze"},
    )
    assert patched.status_code == 200
    assert patched.json()["video"]["title"] == "Joint Attention Updated"

    stream_full = client.get(f"/api/videos/{video_id}/stream")
    assert stream_full.status_code == 200
    assert stream_full.content == video_bytes

    stream_range = client.get(
        f"/api/videos/{video_id}/stream",
        headers={"Range": "bytes=0-9"},
    )
    assert stream_range.status_code == 206
    assert stream_range.headers["content-range"] == f"bytes 0-9/{len(video_bytes)}"
    assert stream_range.content == b"0123456789"

    stream_bad = client.get(
        f"/api/videos/{video_id}/stream",
        headers={"Range": "bytes=9999-10050"},
    )
    assert stream_bad.status_code == 416

    # Practice upload, grade, stream
    pr_bytes = b"practice-video-bytes"
    pr_post = client.post(
        "/api/practice",
        files={"file": ("attempt.webm", pr_bytes, "video/webm")},
        data={"videoId": video_id, "learnerName": "Aarav", "duration": "20"},
    )
    assert pr_post.status_code == 201
    sub = pr_post.json()["submission"]
    sub_id = sub["id"]

    pr_patch = client.patch(
        f"/api/practice/{sub_id}",
        json={
            "adminNote": "Nice eye contact",
            "chapterRatings": [
                {"chapterId": sub["chapterRatings"][0]["chapterId"], "rating": "excellent"}
            ],
        },
    )
    assert pr_patch.status_code == 200
    assert pr_patch.json()["submission"]["reviewedByAdmin"] is True

    pr_stream = client.get(f"/api/practice/{sub_id}/stream")
    assert pr_stream.status_code == 200
    assert pr_stream.content == pr_bytes

    # AI Support, Transcribe, and Practice Session
    sup = client.post(
        "/api/ai/support",
        json={"videoId": video_id, "message": "Summarize all steps", "currentTime": 2},
    )
    assert sup.status_code == 200
    assert "reply" in sup.json() and "voiceSummary" in sup.json()

    tr_empty = client.post("/api/ai/transcribe")
    assert tr_empty.status_code in (400, 500)

    tr_ok = client.post(
        "/api/ai/transcribe",
        files={"audio": ("voice.webm", b"webm-audio-data", "audio/webm")},
    )
    assert tr_ok.status_code == 200
    assert tr_ok.json()["transcribed"] is False

    ps_res = client.post(
        "/api/ai/practice-session",
        json={
            "analysis": {
                "sessionId": "sess-1",
                "videoId": video_id,
                "videoTitle": "Joint Attention Updated",
                "completedAt": "2026-12-01T10:00:00Z",
                "sampleCount": 12,
                "overallScore": 70,
                "overallRating": "good",
                "summary": "Initial telemetry",
                "mismatches": [],
            }
        },
    )
    assert ps_res.status_code == 200
    assert ps_res.json()["analysis"]["sessionId"] == "sess-1"

    # Cleanup deletes
    assert client.delete(f"/api/practice/{sub_id}").status_code == 200
    assert client.delete(f"/api/videos/{video_id}").status_code == 200


def test_practice_session_unrelated_webcam_returns_zero_with_proof_screenshots(
    isolated_env, monkeypatch
):
    from app.routes import ai as ai_routes

    client = _make_client()
    upload = client.post(
        "/api/videos",
        files={"file": ("blocks.mp4", b"fake-mp4-video", "video/mp4")},
        data={"title": "Block Tower Imitation", "category": "Imitation", "duration": "24"},
    )
    assert upload.status_code == 201
    video_id = upload.json()["video"]["id"]

    sample_cam = "data:image/jpeg;base64,ZmFrZWNhbQ=="
    sample_vid = "data:image/jpeg;base64,ZmFrZXZpZA=="

    async def fake_gemini_json(**_kwargs):
        return {
            "summary": "Your webcam showed an unrelated scene without stacking blocks or imitating the therapist's hand cue.",
            "overallImprovementPoints": [
                "Place wooden stacking blocks on the table before pressing Play",
                "Hold one block up when prompted at the checkpoint",
            ],
            "items": [
                {
                    "index": 1,
                    "isSameActivity": False,
                    "visualMatchPercentage": 8,
                    "webcamVisualSummary": "Person sitting away from table looking at screen.",
                    "videoVisualSummary": "Therapist stacking two red blocks on desk.",
                    "matchedElements": [],
                    "missingElements": ["Red wooden blocks", "Hand reaching gesture"],
                    "issue": "No blocks visible and hand remained resting instead of stacking.",
                    "suggestion": "Pick up a block when Step 1 begins.",
                    "improvementPoints": ["Bring blocks into camera view"],
                },
                {
                    "index": 2,
                    "isSameActivity": False,
                    "visualMatchPercentage": 0,
                    "webcamVisualSummary": "Empty desk with no stacking action.",
                    "videoVisualSummary": "Child placing blue block on tower.",
                    "matchedElements": [],
                    "missingElements": ["Blue block", "Stacking movement"],
                    "issue": "Skipped the stacking imitation step completely.",
                    "suggestion": "Place the second block onto the tower.",
                    "improvementPoints": ["Model placing the blue block slowly"],
                },
            ],
        }

    monkeypatch.setattr(ai_routes, "is_gemini_configured", lambda: True)
    monkeypatch.setattr(ai_routes, "request_gemini_json", fake_gemini_json)

    res = client.post(
        "/api/ai/practice-session",
        json={
            "analysis": {
                "sessionId": "sess-unrelated",
                "videoId": video_id,
                "videoTitle": "Block Tower Imitation",
                "completedAt": "2026-12-01T10:15:00Z",
                "sampleCount": 10,
                "overallScore": 78,
                "overallRating": "good",
                "summary": "Initial telemetry",
                "mismatches": [
                    {
                        "id": "mm-1",
                        "timestamp": 4.0,
                        "chapterIndex": 1,
                        "chapterTitle": "Setup",
                        "alignmentScore": 78,
                        "issue": "Initial delta",
                        "suggestion": "Continue",
                        "webcamSnapshot": sample_cam,
                        "videoSnapshot": sample_vid,
                    },
                    {
                        "id": "mm-2",
                        "timestamp": 12.0,
                        "chapterIndex": 2,
                        "chapterTitle": "Stacking",
                        "alignmentScore": 74,
                        "issue": "Initial delta 2",
                        "suggestion": "Continue",
                        "webcamSnapshot": sample_cam,
                        "videoSnapshot": sample_vid,
                    },
                ],
            }
        },
    )
    assert res.status_code == 200
    body = res.json()["analysis"]
    assert body["overallScore"] == 0
    assert body["overallRating"] == "poor"
    assert len(body["mismatches"]) == 2
    assert body["mismatches"][0]["alignmentScore"] == 0
    assert body["mismatches"][0]["webcamSnapshot"] == sample_cam
    assert body["mismatches"][0]["videoSnapshot"] == sample_vid
    assert "No blocks visible" in body["mismatches"][0]["issue"]

    assert client.delete(f"/api/videos/{video_id}").status_code == 200


def test_video_analyzer_uses_video_bytes_and_two_stage_rag_faqs(isolated_env, monkeypatch):
    import asyncio

    from app.ai import video_analyzer

    seen_calls: list[list[dict[str, str]] | str] = []

    async def fake_request_gemini_json(**kwargs):
        seen_calls.append(kwargs["input_content"])
        if len(seen_calls) == 1:
            return {
                "overview": "Shows therapist demonstrating turn-taking with a yellow sensory ball at a small table.",
                "pacing": "Steady",
                "detectedTopics": ["Turn-taking", "Sensory ball roll"],
                "chapters": [
                    {
                        "index": 1,
                        "title": "Rolling the Yellow Ball",
                        "summary": "Therapist rolls the yellow textured ball across the table saying 'My turn'.",
                        "startTime": 0.0,
                        "endTime": 12.0,
                        "keyPoints": ["Hold yellow ball at eye level", "Wait 4 seconds before rolling"],
                        "breakpoints": [
                            {"timestamp": 3.5, "label": "Eye-level ball cue", "note": "Pause until gaze shifts to the ball."}
                        ],
                    }
                ],
                "captions": [
                    {"startTime": 0.0, "endTime": 4.0, "text": "Look at the yellow ball—my turn!"},
                    {"startTime": 4.0, "endTime": 10.0, "text": "Wait gently while the child reaches forward."},
                ],
                "faqs": [
                    {"question": "Stage 1 FAQ?", "answer": "Stage 1 answer."}
                ],
            }
        return {
            "faqs": [
                {
                    "question": "Why does the therapist hold the yellow ball at eye level at 0:03?",
                    "answer": "Holding the yellow textured ball near eye level draws joint attention before saying 'My turn'.",
                },
                {
                    "question": "How long should I pause after rolling the ball back at 0:04?",
                    "answer": "Count silently to 4 seconds with open hands so your child initiates the roll independently.",
                },
            ]
        }

    monkeypatch.setattr(video_analyzer, "is_gemini_configured", lambda: True)
    monkeypatch.setattr(video_analyzer, "request_gemini_json", fake_request_gemini_json)

    result = asyncio.run(
        video_analyzer.analyze_video_content(
            title="Sensory Ball Turn-Taking",
            description="Practicing rolling turn-taking at the table",
            category="Joint Attention",
            file_name="ball-turns.mp4",
            duration=12.0,
            width=1280,
            height=720,
            scene_samples=[],
            video_bytes=b"fake-video-payload",
            video_mime_type="video/mp4",
        )
    )

    assert len(seen_calls) == 2
    assert isinstance(seen_calls[0], list)
    assert any(part.get("type") == "video" and part.get("mime_type") == "video/mp4" for part in seen_calls[0])
    assert isinstance(seen_calls[1], list)
    stage2_prompt = seen_calls[1][0]["text"].lower()
    assert "what this therapy exercise teaches" in stage2_prompt
    assert "what lessons the targeted child will get" in stage2_prompt
    assert len(result["faqs"]) == 2
    assert "0:03" in result["faqs"][0].question
    assert all("subscription plan" not in faq.question.lower() for faq in result["faqs"])


def test_ai_support_feeds_video_faqs_for_specific_answers(isolated_env, monkeypatch):
    from app.ai import support_engine

    client = _make_client()
    upload = client.post(
        "/api/videos",
        files={"file": ("ring-turns.mp4", b"fake-video-bytes", "video/mp4")},
        data={
            "title": "Sensory Ring Turn-Taking",
            "description": "Builds joint attention and calm turn-taking.",
            "category": "Joint Attention",
            "targetAge": "4–7 years",
            "therapyGoal": "making eye contact and waiting calmly for a turn",
            "published": "true",
            "duration": "30",
        },
    )
    assert upload.status_code == 201
    video_id = upload.json()["video"]["id"]

    captured_prompts: list[str] = []

    async def fake_support_gemini_json(**kwargs):
        captured_prompts.append(str(kwargs["input_content"]))
        assert "faqs" in kwargs["system_instruction"].lower()
        return {
            "reply": "This exercise teaches calm turn-taking, and the child learns to make eye contact before reaching for the ring.",
            "voiceSummary": "This exercise teaches calm turn-taking and eye contact.",
            "followUps": ["What happens in Step 1?"],
            "citedChapterIndices": [1],
        }

    monkeypatch.setattr(support_engine, "is_gemini_configured", lambda: True)
    monkeypatch.setattr(support_engine, "request_gemini_json", fake_support_gemini_json)

    res = client.post(
        "/api/ai/support",
        json={
            "videoId": video_id,
            "message": "What does this therapy exercise teach and what lessons will my child get?",
            "currentTime": 2,
        },
    )
    assert res.status_code == 200
    assert "turn-taking" in res.json()["reply"].lower()
    assert len(captured_prompts) == 1
    assert "what lessons will the targeted child" in captured_prompts[0].lower()
    assert "making eye contact and waiting calmly for a turn" in captured_prompts[0].lower()

    assert client.delete(f"/api/videos/{video_id}").status_code == 200


def test_practice_session_calculates_percentage_from_overall_meaning_similarity(
    isolated_env, monkeypatch
):
    from app.routes import ai as ai_routes

    client = _make_client()
    upload = client.post(
        "/api/videos",
        files={"file": ("blocks.mp4", b"fake-mp4-video", "video/mp4")},
        data={
            "title": "Block Tower Imitation",
            "description": "Teaches calm turn-taking and stacking colored blocks together.",
            "category": "Imitation",
            "therapyGoal": "stacking colored blocks with joint attention",
            "duration": "24",
        },
    )
    assert upload.status_code == 201
    video_id = upload.json()["video"]["id"]

    sample_cam = "data:image/jpeg;base64,ZmFrZWNhbQ=="
    sample_vid = "data:image/jpeg;base64,ZmFrZXZpZA=="

    async def fake_gemini_similar(**kwargs):
        prompt_text = str(kwargs["input_content"])
        assert "overall meaning" in prompt_text.lower()
        assert "stacking colored blocks with joint attention" in prompt_text.lower()
        return {
            "isOverallMeaningSimilar": True,
            "overallMeaningSimilarity": 90,
            "overallWebcamMeaning": "Child and parent are stacking colored blocks together calmly on a table with joint attention.",
            "summary": "Your webcam practice matched the therapy video's overall block-stacking meaning very closely.",
            "overallImprovementPoints": ["Keep pausing 3 seconds after each block placement"],
            "items": [
                {
                    "index": 1,
                    "isSameActivity": True,
                    "visualMatchPercentage": 82,
                    "webcamVisualSummary": "Child placing a block on the table while looking at parent.",
                    "videoVisualSummary": "Therapist stacking colored blocks on desk.",
                    "matchedElements": ["Colored blocks", "Table stacking"],
                    "missingElements": [],
                    "issue": "Slightly faster pacing than the video cue.",
                    "suggestion": "Pause 3 seconds before placing the next block.",
                    "improvementPoints": ["Hold 3 seconds before next block"],
                }
            ],
        }

    monkeypatch.setattr(ai_routes, "is_gemini_configured", lambda: True)
    monkeypatch.setattr(ai_routes, "request_gemini_json", fake_gemini_similar)

    res = client.post(
        "/api/ai/practice-session",
        json={
            "analysis": {
                "sessionId": "sess-meaning-match",
                "videoId": video_id,
                "videoTitle": "Block Tower Imitation",
                "completedAt": "2026-12-02T10:15:00Z",
                "sampleCount": 8,
                "overallScore": 45,
                "overallRating": "average",
                "summary": "Initial telemetry",
                "mismatches": [
                    {
                        "id": "mm-1",
                        "timestamp": 4.0,
                        "chapterIndex": 1,
                        "chapterTitle": "Setup",
                        "alignmentScore": 45,
                        "issue": "Motion timing differed",
                        "suggestion": "Continue",
                        "webcamSnapshot": sample_cam,
                        "videoSnapshot": sample_vid,
                    }
                ],
            }
        },
    )
    assert res.status_code == 200
    body = res.json()["analysis"]
    assert body["overallScore"] >= 65
    assert body["overallRating"] in ("good", "excellent")

    assert client.delete(f"/api/videos/{video_id}").status_code == 200
