"""AI Support grounded strictly on active therapy video + optional webcam practice session."""

from __future__ import annotations

import json
import re
from typing import Any

from app.ai.gemini_client import (
    is_gemini_configured,
    parse_data_url_to_inline_image,
    request_gemini_json,
)
from app.ai.openai_client import request_openai_json
from app.ai.rag_engine import retrieve_relevant_knowledge
from app.models.domain import (
    Chapter,
    SupportCitation,
    SupportPracticeSession,
    VideoRecord,
)
from app.utils.formatters import format_timestamp

_STOP_WORDS = {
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
    "who",
    "how",
    "can",
    "could",
    "should",
    "would",
    "does",
    "did",
    "are",
    "was",
    "were",
    "will",
    "have",
    "has",
    "had",
    "about",
    "into",
    "your",
    "you",
    "their",
    "they",
    "our",
}


def _find_active_chapter(chapters: list[Chapter], time_sec: float) -> Chapter | None:
    if not chapters:
        return None
    for ch in chapters:
        if ch.startTime <= time_sec < ch.endTime:
            return ch
    return chapters[-1]


def _parse_timestamp_mention(text: str) -> int | None:
    match = re.search(r"\b(\d{1,2}):(\d{2})\b", text)
    if not match:
        return None
    return int(match.group(1)) * 60 + int(match.group(2))


def build_deterministic_support_reply(
    *,
    video: VideoRecord,
    message: str,
    images: list[str] | None = None,
    current_time: float = 0.0,
    practice_session: SupportPracticeSession | None = None,
) -> dict[str, Any]:
    imgs = images or []
    q = message.lower().strip()
    chapters = video.chapters
    active_chapter = _find_active_chapter(chapters, current_time)

    if imgs and not q:
        ref = active_chapter or (chapters[0] if chapters else None)
        citations = (
            [
                SupportCitation(
                    timestamp=ref.startTime,
                    label=f"Step {ref.index}: {ref.title}",
                    chapterId=ref.id,
                ).model_dump()
            ]
            if ref
            else []
        )
        noun = "image" if len(imgs) == 1 else "images"
        focus = (ref.keyPoints[0] if ref.keyPoints else ref.summary) if ref else ""
        return {
            "reply": (
                f"Received {len(imgs)} {noun} for **Step {ref.index}: {ref.title}** ({format_timestamp(ref.startTime)}–{format_timestamp(ref.endTime)}). Focus on: {focus}"
                if ref
                else f'Received {len(imgs)} {noun} for "{video.title}". Ask what you want checked.'
            ),
            "voiceSummary": (
                f"Image received for Step {ref.index}, {ref.title}. {focus}"
                if ref
                else f"Image received for {video.title}."
            ),
            "citations": citations,
            "followUps": ["Explain current step", "Summarize steps"],
        }

    mentioned_time = _parse_timestamp_mention(q)
    if mentioned_time is not None:
        ch = _find_active_chapter(chapters, mentioned_time)
        if ch:
            citations = [
                SupportCitation(
                    timestamp=ch.startTime,
                    label=f"Step {ch.index}: {ch.title}",
                    chapterId=ch.id,
                ).model_dump(),
                *[
                    SupportCitation(
                        timestamp=bp.timestamp, label=bp.label, chapterId=ch.id
                    ).model_dump()
                    for bp in ch.breakpoints[:2]
                ],
            ]
            lead = ch.keyPoints[0] if ch.keyPoints else ch.summary
            return {
                "reply": f"At {format_timestamp(mentioned_time)}: **Step {ch.index}: {ch.title}** ({format_timestamp(ch.startTime)}–{format_timestamp(ch.endTime)}). {lead}",
                "voiceSummary": f"At {format_timestamp(mentioned_time)}, Step {ch.index}, {ch.title}. {lead}",
                "citations": citations,
                "followUps": [f"Breakpoints in Step {ch.index}", "Summarize all steps"],
            }

    step_match = re.search(r"(?:step|chapter|part|breakpoint)\s*#?\s*(\d+)", q, flags=re.IGNORECASE)
    if step_match:
        step_num = int(step_match.group(1))
        ch = next((c for c in chapters if c.index == step_num), None)
        if ch:
            citations = [
                SupportCitation(
                    timestamp=bp.timestamp, label=bp.label, chapterId=ch.id
                ).model_dump()
                for bp in ch.breakpoints
            ]
            kp_lines = "\n".join(f"• {kp}" for kp in ch.keyPoints[:2])
            return {
                "reply": f"**Step {ch.index}: {ch.title}** ({format_timestamp(ch.startTime)}–{format_timestamp(ch.endTime)}): {ch.summary}\n{kp_lines}",
                "voiceSummary": f"Step {ch.index}: {ch.title}. {ch.summary}",
                "citations": citations,
                "followUps": [
                    f"Explain Step {step_num + 1}" if step_num < len(chapters) else "Summarize all steps",
                    f"Breakpoints in Step {ch.index}",
                ],
            }

    if any(k in q for k in ("breakpoint", "timestamp", "jump")):
        citations = [
            SupportCitation(
                timestamp=c.startTime, label=f"Step {c.index}: {c.title}", chapterId=c.id
            ).model_dump()
            for c in chapters
        ]
        list_text = "\n".join(
            f"• **Step {c.index}** ({format_timestamp(c.startTime)}): {c.title}"
            for c in chapters
        )
        return {
            "reply": f"**{video.analysis.totalBreakpoints} Breakpoints:**\n{list_text}",
            "voiceSummary": f"{len(chapters)} steps and {video.analysis.totalBreakpoints} breakpoints.",
            "citations": citations,
            "followUps": ["Explain Step 1", "Current step"],
        }

    if any(k in q for k in ("summary", "summarize", "overview", "all steps")):
        citations = [
            SupportCitation(
                timestamp=c.startTime, label=f"Step {c.index}: {c.title}", chapterId=c.id
            ).model_dump()
            for c in chapters
        ]
        step_digest = "\n".join(
            f"• **{c.index}. {c.title}** ({format_timestamp(c.startTime)})"
            for c in chapters
        )
        return {
            "reply": f"**{video.title}** ({format_timestamp(video.duration)}):\n{video.analysis.overview}\n{step_digest}",
            "voiceSummary": f"{video.title}, {len(chapters)} steps. {video.analysis.overview}",
            "citations": citations,
            "followUps": ["List breakpoints", "Explain current step"],
        }

    if any(k in q for k in ("current", "now", "here", "this part", "watching")) and active_chapter:
        citations = [
            SupportCitation(
                timestamp=active_chapter.startTime,
                label=f"Start of Step {active_chapter.index}",
                chapterId=active_chapter.id,
            ).model_dump(),
            *[
                SupportCitation(
                    timestamp=bp.timestamp,
                    label=bp.label,
                    chapterId=active_chapter.id,
                ).model_dump()
                for bp in active_chapter.breakpoints
            ],
        ]
        lead = active_chapter.keyPoints[0] if active_chapter.keyPoints else active_chapter.summary
        return {
            "reply": f"At {format_timestamp(current_time)} (**Step {active_chapter.index}: {active_chapter.title}**): {lead}",
            "voiceSummary": f"At {format_timestamp(current_time)}, Step {active_chapter.index}: {lead}",
            "citations": citations,
            "followUps": [
                f"Explain Step {active_chapter.index + 1}"
                if active_chapter.index < len(chapters)
                else "Summarize all steps",
                "List breakpoints",
            ],
        }

    if any(k in q for k in ("lighting", "light", "dark", "bright")):
        return {
            "reply": "Face a steady front light source and avoid bright windows behind you so facial cues and therapy materials stay clear.",
            "voiceSummary": "Face a front light source and avoid backlight so faces and therapy objects stay clearly visible.",
            "citations": [],
            "followUps": [f'Summarize "{video.title}" steps', "How do I position the camera?"],
        }

    if any(k in q for k in ("angle", "position", "frame", "framing", "center")):
        return {
            "reply": "Place the webcam at eye level centered on the learner and therapy table so both face and hands remain inside the frame.",
            "voiceSummary": "Place the webcam at eye level centered on the learner and workspace.",
            "citations": [],
            "followUps": [f'Summarize "{video.title}" steps', "How do I improve lighting?"],
        }

    if any(k in q for k in ("permission", "denied", "rejected", "camera access", "mic access", "microphone")):
        return {
            "reply": "Click the camera icon in your browser address bar, allow Camera and Microphone permissions, then press Play to start live checks.",
            "voiceSummary": "Allow camera and microphone permissions in your browser address bar and press Play.",
            "citations": [],
            "followUps": [f'Summarize "{video.title}" steps', "Show all breakpoints"],
        }

    if practice_session and any(
        k in q for k in ("webcam", "practice", "score", "match", "element", "missing", "improve")
    ):
        ps_citations: list[dict[str, Any]] = []
        for cp in practice_session.checkpoints[:3]:
            ch = next((c for c in chapters if c.index == cp.chapterIndex), None)
            ps_citations.append(
                SupportCitation(
                    timestamp=cp.timestamp,
                    label=cp.breakpointLabel or cp.chapterTitle,
                    chapterId=ch.id if ch else (chapters[0].id if chapters else "ch-1"),
                ).model_dump()
            )
        imp_line = practice_session.improvementPoints[0] if practice_session.improvementPoints else ""
        return {
            "reply": f"**Overall Practice Match: {round(practice_session.overallScore)}%** — {practice_session.summary}"
            + (f"\nTip: {imp_line}" if imp_line else ""),
            "voiceSummary": f"Overall practice match is {round(practice_session.overallScore)} percent. {practice_session.summary}",
            "citations": ps_citations,
            "followUps": (
                [
                    f"Explain Step {practice_session.checkpoints[0].chapterIndex}",
                    "Show all video breakpoints",
                ]
                if practice_session.checkpoints
                else ["Summarize steps", "Show all breakpoints"]
            ),
        }

    words = [
        w
        for w in re.sub(r"[^a-z0-9\s]", " ", q).split()
        if len(w) >= 3 and w not in _STOP_WORDS
    ]
    faqs = video.faqs or []
    teaching_intent = any(
        k in q for k in ("teach", "teaches", "taught", "lesson", "lessons", "learn", "skill", "skills", "takeaway")
    )
    if faqs and words:
        scored_faqs: list[tuple[Any, int, int]] = []
        for faq in faqs:
            fq = faq.question.lower()
            fa = faq.answer.lower()
            exact = fq == q or fq in q or q in fq
            q_score = sum(2 for w in words if w in fq)
            a_score = sum(1 for w in words if w in fa)
            scored_faqs.append((faq, (20 if exact else 0) + q_score + a_score, q_score))
        scored_faqs.sort(key=lambda item: item[1], reverse=True)
        top_faq, top_score, top_q_score = scored_faqs[0]
        if top_score >= 4 or (teaching_intent and top_q_score >= 2 and top_score >= 3):
            ref = active_chapter or (chapters[0] if chapters else None)
            faq_citations = (
                [
                    SupportCitation(
                        timestamp=ref.startTime,
                        label=f"Step {ref.index}: {ref.title}",
                        chapterId=ref.id,
                    ).model_dump()
                ]
                if ref
                else []
            )
            follow_ups = [
                "What lessons will the child get?",
                "Summarize this video's steps",
                "What happens at the current step?",
                *(["Review my webcam practice results"] if practice_session else []),
            ][:3]
            return {
                "reply": f"{top_faq.question}\n\n{top_faq.answer}",
                "voiceSummary": top_faq.answer,
                "citations": faq_citations,
                "followUps": follow_ups,
            }

    if teaching_intent:
        ref = active_chapter or (chapters[0] if chapters else None)
        goal_text = video.therapyGoal or video.description or video.analysis.overview
        age_text = video.targetAge or "the targeted child"
        topics_text = ", ".join(video.analysis.detectedTopics[:3]) or video.category
        reply_text = (
            f'**"{video.title}"** teaches {topics_text.lower()} ({goal_text}). '
            f"For {age_text}, the child learns calm attention, guided imitation, and independent responses across {len(chapters)} steps."
        )
        citations = (
            [
                SupportCitation(
                    timestamp=ref.startTime,
                    label=f"Step {ref.index}: {ref.title}",
                    chapterId=ref.id,
                ).model_dump()
            ]
            if ref
            else []
        )
        return {
            "reply": reply_text,
            "voiceSummary": f"{video.title} teaches {topics_text}. For {age_text}, the child builds {goal_text}.",
            "citations": citations,
            "followUps": ["Summarize all steps", "Explain Step 1"],
        }

    scored_chapters: list[tuple[Chapter, int]] = []
    captions = video.analysis.captions or []
    for ch in chapters:
        cap_text = " ".join(
            cap.text for cap in captions if ch.startTime <= cap.startTime < ch.endTime
        )
        haystack = " ".join(
            [
                video.title,
                video.description,
                video.therapyGoal or "",
                ch.title,
                ch.summary,
                " ".join(ch.keyPoints),
                " ".join(f"{b.label} {b.note}" for b in ch.breakpoints),
                cap_text,
            ]
        ).lower()
        score = sum(1 for w in words if w in haystack)
        scored_chapters.append((ch, score))
    scored_chapters.sort(key=lambda pair: pair[1], reverse=True)

    if not scored_chapters or scored_chapters[0][1] == 0:
        return {
            "reply": (
                f'I can only answer questions strictly grounded in **"{video.title}"** ({len(chapters)} steps)'
                f"{' and your completed webcam practice session' if practice_session else ''}. "
                "Please ask about a specific step, breakpoint, caption cue, or your webcam practice comparison rather than general topics."
            ),
            "voiceSummary": (
                f"I can only answer questions about {video.title} and your webcam practice session. "
                "Ask about a specific video step, breakpoint, or your practice results."
            ),
            "citations": [],
            "followUps": [
                "Summarize this video's steps",
                "Explain Step 1",
                "Review my webcam practice results" if practice_session else "Show all video breakpoints",
            ],
        }

    best = scored_chapters[0][0]
    citations = [
        SupportCitation(
            timestamp=best.startTime,
            label=f"Step {best.index}: {best.title}",
            chapterId=best.id,
        ).model_dump(),
        *[
            SupportCitation(
                timestamp=bp.timestamp, label=bp.label, chapterId=best.id
            ).model_dump()
            for bp in best.breakpoints[:1]
        ],
    ]
    kp_block = "\n• ".join(best.keyPoints)
    return {
        "reply": (
            f'Based on **"{video.title}"** ({format_timestamp(best.startTime)} – {format_timestamp(best.endTime)}), '
            f"**Step {best.index}: {best.title}** covers:\n\n{best.summary}\n\n• {kp_block}"
        ),
        "voiceSummary": (
            f"In {video.title}, Step {best.index} is {best.title}, from {format_timestamp(best.startTime)} to {format_timestamp(best.endTime)}. {best.summary}"
        ),
        "citations": citations,
        "followUps": [
            "Summarize all steps",
            "What happens at my current timestamp?",
            "Review my webcam practice results" if practice_session else "Show every breakpoint",
        ],
    }


async def generate_ai_support_reply(
    *,
    video: VideoRecord,
    message: str,
    images: list[str] | None = None,
    current_time: float = 0.0,
    history: list[dict[str, str]] | None = None,
    practice_session: SupportPracticeSession | None = None,
) -> dict[str, Any]:
    imgs = images or []
    hist = history or []
    fallback = build_deterministic_support_reply(
        video=video,
        message=message,
        images=imgs,
        current_time=current_time,
        practice_session=practice_session,
    )

    query_for_rag = (
        message.strip() or f"Step at {format_timestamp(current_time)} in {video.title}"
    )
    try:
        raw_matches = await retrieve_relevant_knowledge(
            query=query_for_rag, active_video=video, top_k=8
        )
    except Exception:
        raw_matches = []

    rag_matches = [m for m in raw_matches if m.chunk.get("videoId") == video.id][:6]
    retrieved_context = [
        {
            "lesson": m.chunk.get("videoTitle"),
            "sourceType": m.chunk.get("sourceType"),
            "timestamp": format_timestamp(float(m.chunk.get("timestamp") or 0)),
            "title": m.chunk.get("title"),
            "content": m.chunk.get("content"),
            "relevanceScore": m.score,
        }
        for m in rag_matches
    ]

    context_payload = {
        "title": video.title,
        "description": video.description,
        "category": video.category,
        "subscriptionType": video.subscriptionType or "basic",
        "targetAge": video.targetAge or "",
        "therapyGoal": video.therapyGoal or "",
        "duration": format_timestamp(video.duration),
        "analysisMethod": video.analysis.analysisMethod,
        "overview": video.analysis.overview,
        "detectedTopics": video.analysis.detectedTopics,
        "pacing": video.analysis.pacing,
        "currentPlaybackTime": format_timestamp(current_time),
        "retrievedKnowledge": retrieved_context,
        "faqs": [
            {"question": f.question, "answer": f.answer}
            for f in (video.faqs or [])[:10]
        ],
        "captions": [
            {
                "start": format_timestamp(c.startTime),
                "end": format_timestamp(c.endTime),
                "text": c.text,
            }
            for c in (video.analysis.captions or [])[:24]
        ],
        "chapters": [
            {
                "index": c.index,
                "title": c.title,
                "start": format_timestamp(c.startTime),
                "end": format_timestamp(c.endTime),
                "summary": c.summary,
                "keyPoints": c.keyPoints,
                "breakpoints": [
                    {
                        "time": format_timestamp(b.timestamp),
                        "label": b.label,
                        "note": b.note,
                    }
                    for b in c.breakpoints
                ],
            }
            for c in video.chapters
        ],
        "practiceSession": practice_session.model_dump() if practice_session else None,
    }

    if is_gemini_configured():
        history_block = ""
        if hist:
            turns = "\n".join(
                f"{'Caregiver' if h.get('role') == 'user' else 'Assistant'}: {h.get('content', '')}"
                for h in hist[-6:]
            )
            history_block = f"\n\nRecent Conversation:\n{turns}"

        question_text = (
            message
            or "Please review the attached image(s) strictly in the context of this therapy step."
        )
        prompt_text = (
            f"Strict Therapy Video & Webcam Practice Context:\n{json.dumps(context_payload)}"
            f"{history_block}\n\nUser Question: {question_text}"
        )

        inline_images = [
            parsed
            for img in imgs
            if (parsed := parse_data_url_to_inline_image(img)) is not None
        ]
        gemini_input: str | list[dict[str, str]] = (
            [{"type": "text", "text": prompt_text}, *inline_images]
            if inline_images
            else prompt_text
        )

        gemini_parsed = await request_gemini_json(
            system_instruction=(
                "Use simple, warm, everyday words any parent can easily understand—never use technical jargon "
                "(like telemetry, RAG, vectors, alignment, or clinical labels). Keep every reply SHORT and direct "
                "(1–2 crisp sentences, max ~45 words). No greetings or filler. Use the video's faqs (what this exercise "
                "teaches and what lessons the targeted child gets), chapters, captions, retrievedKnowledge, and webcam "
                "practiceSession together to give specific answers strictly grounded in this active therapy video. "
                "Refuse off-topic general questions in 1 simple sentence. "
                "Cite step numbers in citedChapterIndices and give 2 short followUps."
            ),
            input_content=gemini_input,
            temperature=0.15,
            schema={
                "type": "object",
                "properties": {
                    "reply": {"type": "string"},
                    "voiceSummary": {"type": "string"},
                    "followUps": {"type": "array", "items": {"type": "string"}},
                    "citedChapterIndices": {"type": "array", "items": {"type": "integer"}},
                },
                "required": ["reply", "voiceSummary", "followUps"],
            },
        )

        if gemini_parsed and isinstance(gemini_parsed.get("reply"), str) and gemini_parsed["reply"].strip():
            rag_citations: list[dict[str, Any]] = []
            cited_indices = gemini_parsed.get("citedChapterIndices")
            if isinstance(cited_indices, list):
                for idx in cited_indices[:3]:
                    ch = next((c for c in video.chapters if c.index == idx), None)
                    if ch:
                        rag_citations.append(
                            SupportCitation(
                                timestamp=ch.startTime,
                                label=f"Step {ch.index}: {ch.title}",
                                chapterId=ch.id,
                            ).model_dump()
                        )
            if not rag_citations:
                for m in rag_matches:
                    ch_id = m.chunk.get("chapterId")
                    if (
                        m.chunk.get("videoId") == video.id
                        and ch_id
                        and not any(c["chapterId"] == ch_id for c in rag_citations)
                    ):
                        rag_citations.append(
                            SupportCitation(
                                timestamp=float(m.chunk.get("timestamp") or 0),
                                label=str(m.chunk.get("title") or "Step"),
                                chapterId=str(ch_id),
                            ).model_dump()
                        )
                    if len(rag_citations) >= 2:
                        break

            raw_follow = gemini_parsed.get("followUps")
            follow_ups = (
                [str(f) for f in raw_follow[:3] if str(f).strip()]
                if isinstance(raw_follow, list) and raw_follow
                else fallback["followUps"]
            )
            reply_text = gemini_parsed["reply"].strip()
            return {
                "reply": reply_text,
                "voiceSummary": str(gemini_parsed.get("voiceSummary") or "").strip() or reply_text,
                "citations": rag_citations or fallback["citations"],
                "followUps": follow_ups or fallback["followUps"],
            }

    user_content: Any
    if imgs:
        user_content = [
            {
                "type": "text",
                "text": (
                    f"Video & Practice Context:\n{json.dumps(context_payload)}\n\n"
                    f"User Question: {message or 'Please review the attached image(s) strictly in the context of this therapy step.'}"
                ),
            },
            *[{"type": "image_url", "image_url": {"url": url}} for url in imgs],
        ]
    else:
        user_content = f"Video & Practice Context:\n{json.dumps(context_payload)}\n\nUser Question: {message}"

    openai_parsed = await request_openai_json(
        temperature=0.15,
        messages=[
            {
                "role": "system",
                "content": (
                    "Use simple, everyday words any parent can understand—no technical jargon. Keep every answer SHORT "
                    "and direct (1–2 sentences, max ~45 words, no filler). Use the video's faqs (what the exercise teaches "
                    "and what lessons the targeted child gets), chapters, captions, retrievedKnowledge, and webcam "
                    "practiceSession together to give specific answers strictly grounded in this therapy video. "
                    "Refuse off-topic general questions in 1 simple sentence. "
                    "Return JSON: { reply: string, voiceSummary: string, followUps: string[] }."
                ),
            },
            *[{"role": h["role"], "content": h["content"]} for h in hist[-6:]],
            {"role": "user", "content": user_content},
        ],
    )
    if not openai_parsed:
        return fallback

    reply_text = str(openai_parsed.get("reply") or "").strip() or fallback["reply"]
    raw_follow = openai_parsed.get("followUps")
    follow_ups = (
        [str(f) for f in raw_follow[:3] if str(f).strip()]
        if isinstance(raw_follow, list) and raw_follow
        else fallback["followUps"]
    )
    return {
        "reply": reply_text,
        "voiceSummary": str(openai_parsed.get("voiceSummary") or "").strip() or reply_text,
        "citations": fallback["citations"],
        "followUps": follow_ups or fallback["followUps"],
    }
