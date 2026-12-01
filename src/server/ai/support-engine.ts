import type { Chapter, SupportCitation, VideoRecord } from "@/shared/types/domain";
import { formatTimestamp } from "@/shared/utils/format";
import {
  isGeminiConfigured,
  parseDataUrlToInlineImage,
  requestGeminiJson,
  type GeminiInlineContent,
} from "@/server/ai/gemini-client";
import {
  requestOpenAiJson,
  type OpenAiContentPart,
} from "@/server/ai/openai-client";
import { retrieveRelevantKnowledge } from "@/server/ai/rag-engine";

export interface SupportPracticeCheckpoint {
  timestamp: number;
  chapterIndex: number;
  chapterTitle: string;
  breakpointLabel?: string;
  alignmentScore: number;
  visualMatchScore?: number;
  ragSimilarityScore?: number;
  videoMovement?: number;
  webcamMovement?: number;
  matchedElements?: string[];
  missingElements?: string[];
  issue: string;
  improvementPoints?: string[];
}

export interface SupportPracticeSession {
  overallScore: number;
  overallRating: string;
  summary: string;
  improvementPoints?: string[];
  checkpoints: SupportPracticeCheckpoint[];
}

interface AiSupportInput {
  video: VideoRecord;
  allVideos?: VideoRecord[];
  message: string;
  images?: string[];
  currentTime: number;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  practiceSession?: SupportPracticeSession;
}

export interface AiSupportResult {
  reply: string;
  voiceSummary: string;
  citations: SupportCitation[];
  followUps: string[];
}

function findActiveChapter(chapters: Chapter[], timeSec: number): Chapter | undefined {
  return (
    chapters.find((c) => timeSec >= c.startTime && timeSec < c.endTime) ??
    chapters[chapters.length - 1]
  );
}

function parseTimestampMention(text: string): number | null {
  const match = text.match(/\b(\d{1,2}):(\d{2})\b/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function buildDeterministicSupportReply(
  input: AiSupportInput
): AiSupportResult {
  const { video, message, images = [], currentTime } = input;
  const q = message.toLowerCase().trim();
  const chapters = video.chapters;
  const activeChapter = findActiveChapter(chapters, currentTime);

  if (images.length > 0 && !q) {
    const refChapter = activeChapter ?? chapters[0];
    const citations: SupportCitation[] = refChapter
      ? [
          {
            timestamp: refChapter.startTime,
            label: `Step ${refChapter.index}: ${refChapter.title}`,
            chapterId: refChapter.id,
          },
        ]
      : [];
    return {
      reply: refChapter
        ? `Received ${images.length} ${images.length === 1 ? "image" : "images"} for **Step ${refChapter.index}: ${refChapter.title}** (${formatTimestamp(refChapter.startTime)}–${formatTimestamp(refChapter.endTime)}). Focus on: ${refChapter.keyPoints[0] ?? refChapter.summary}`
        : `Received ${images.length} ${images.length === 1 ? "image" : "images"} for "${video.title}". Ask what you want checked.`,
      voiceSummary: refChapter
        ? `Image received for Step ${refChapter.index}, ${refChapter.title}. ${refChapter.keyPoints[0] ?? refChapter.summary}`
        : `Image received for ${video.title}.`,
      citations,
      followUps: [
        "Explain current step",
        "Summarize steps",
      ],
    };
  }

  const stepMatch = q.match(/(?:step|chapter|part|breakpoint)\s*#?\s*(\d+)/i);
  const mentionedTime = parseTimestampMention(q);

  if (mentionedTime !== null) {
    const ch = findActiveChapter(chapters, mentionedTime);
    if (ch) {
      const citations: SupportCitation[] = [
        {
          timestamp: ch.startTime,
          label: `Step ${ch.index}: ${ch.title}`,
          chapterId: ch.id,
        },
        ...ch.breakpoints.slice(0, 2).map((bp) => ({
          timestamp: bp.timestamp,
          label: bp.label,
          chapterId: ch.id,
        })),
      ];
      const reply = `At ${formatTimestamp(mentionedTime)}: **Step ${ch.index}: ${ch.title}** (${formatTimestamp(ch.startTime)}–${formatTimestamp(ch.endTime)}). ${ch.keyPoints[0] ?? ch.summary}`;
      return {
        reply,
        voiceSummary: `At ${formatTimestamp(mentionedTime)}, Step ${ch.index}, ${ch.title}. ${ch.keyPoints[0] ?? ch.summary}`,
        citations,
        followUps: [
          `Breakpoints in Step ${ch.index}`,
          "Summarize all steps",
        ],
      };
    }
  }

  if (stepMatch) {
    const stepNum = Number(stepMatch[1]);
    const ch = chapters.find((c) => c.index === stepNum);
    if (ch) {
      const citations: SupportCitation[] = ch.breakpoints.map((bp) => ({
        timestamp: bp.timestamp,
        label: bp.label,
        chapterId: ch.id,
      }));
      const reply = `**Step ${ch.index}: ${ch.title}** (${formatTimestamp(ch.startTime)}–${formatTimestamp(ch.endTime)}): ${ch.summary}\n${ch.keyPoints.slice(0, 2).map((kp) => `• ${kp}`).join("\n")}`;
      return {
        reply,
        voiceSummary: `Step ${ch.index}: ${ch.title}. ${ch.summary}`,
        citations,
        followUps: [
          stepNum < chapters.length
            ? `Explain Step ${stepNum + 1}`
            : "Summarize all steps",
          `Breakpoints in Step ${ch.index}`,
        ],
      };
    }
  }

  if (q.includes("breakpoint") || q.includes("timestamp") || q.includes("jump")) {
    const allCitations: SupportCitation[] = chapters.map((c) => ({
      timestamp: c.startTime,
      label: `Step ${c.index}: ${c.title}`,
      chapterId: c.id,
    }));
    const listText = chapters
      .map(
        (c) =>
          `• **Step ${c.index}** (${formatTimestamp(c.startTime)}): ${c.title}`
      )
      .join("\n");
    return {
      reply: `**${video.analysis.totalBreakpoints} Breakpoints:**\n${listText}`,
      voiceSummary: `${chapters.length} steps and ${video.analysis.totalBreakpoints} breakpoints.`,
      citations: allCitations,
      followUps: ["Explain Step 1", "Current step"],
    };
  }

  if (
    q.includes("summary") ||
    q.includes("summarize") ||
    q.includes("overview") ||
    q.includes("about") ||
    q.includes("all steps")
  ) {
    const citations: SupportCitation[] = chapters.map((c) => ({
      timestamp: c.startTime,
      label: `Step ${c.index}: ${c.title}`,
      chapterId: c.id,
    }));
    const stepDigest = chapters
      .map((c) => `• **${c.index}. ${c.title}** (${formatTimestamp(c.startTime)})`)
      .join("\n");
    return {
      reply: `**${video.title}** (${formatTimestamp(video.duration)}):\n${video.analysis.overview}\n${stepDigest}`,
      voiceSummary: `${video.title}, ${chapters.length} steps. ${video.analysis.overview}`,
      citations,
      followUps: ["List breakpoints", "Explain current step"],
    };
  }

  if (
    q.includes("current") ||
    q.includes("now") ||
    q.includes("here") ||
    q.includes("this part") ||
    q.includes("watching")
  ) {
    if (activeChapter) {
      const citations: SupportCitation[] = [
        {
          timestamp: activeChapter.startTime,
          label: `Start of Step ${activeChapter.index}`,
          chapterId: activeChapter.id,
        },
        ...activeChapter.breakpoints.map((bp) => ({
          timestamp: bp.timestamp,
          label: bp.label,
          chapterId: activeChapter.id,
        })),
      ];
      return {
        reply: `At ${formatTimestamp(currentTime)} (**Step ${activeChapter.index}: ${activeChapter.title}**): ${activeChapter.keyPoints[0] ?? activeChapter.summary}`,
        voiceSummary: `At ${formatTimestamp(currentTime)}, Step ${activeChapter.index}: ${activeChapter.keyPoints[0] ?? activeChapter.summary}`,
        citations,
        followUps: [
          activeChapter.index < chapters.length
            ? `Explain Step ${activeChapter.index + 1}`
            : "Summarize all steps",
          "List breakpoints",
        ],
      };
    }
  }

  if (
    q.includes("lighting") ||
    q.includes("light") ||
    q.includes("dark") ||
    q.includes("bright")
  ) {
    return {
      reply:
        "Face a steady front light source and avoid bright windows behind you so facial cues and therapy materials stay clear.",
      voiceSummary:
        "Face a front light source and avoid backlight so faces and therapy objects stay clearly visible.",
      citations: [],
      followUps: [`Summarize "${video.title}" steps`, "How do I position the camera?"],
    };
  }

  if (
    q.includes("angle") ||
    q.includes("position") ||
    q.includes("frame") ||
    q.includes("framing") ||
    q.includes("center")
  ) {
    return {
      reply:
        "Place the webcam at eye level centered on the learner and therapy table so both face and hands remain inside the frame.",
      voiceSummary:
        "Place the webcam at eye level centered on the learner and workspace.",
      citations: [],
      followUps: [`Summarize "${video.title}" steps`, "How do I improve lighting?"],
    };
  }

  if (
    q.includes("permission") ||
    q.includes("denied") ||
    q.includes("rejected") ||
    q.includes("camera access") ||
    q.includes("mic access") ||
    q.includes("microphone")
  ) {
    return {
      reply:
        "Click the camera icon in your browser address bar, allow Camera and Microphone permissions, then press Play to start live checks.",
      voiceSummary:
        "Allow camera and microphone permissions in your browser address bar and press Play.",
      citations: [],
      followUps: [`Summarize "${video.title}" steps`, "Show all breakpoints"],
    };
  }

  if (
    q.includes("webcam") ||
    q.includes("practice") ||
    q.includes("score") ||
    q.includes("match") ||
    q.includes("element") ||
    q.includes("missing") ||
    q.includes("improve")
  ) {
    if (input.practiceSession) {
      const ps = input.practiceSession;
      const psCitations: SupportCitation[] = ps.checkpoints
        .slice(0, 3)
        .map((cp) => {
          const ch = chapters.find((c) => c.index === cp.chapterIndex);
          return {
            timestamp: cp.timestamp,
            label: cp.breakpointLabel ?? cp.chapterTitle,
            chapterId: ch?.id ?? chapters[0]?.id ?? "ch-1",
          };
        });
      const impLine = (ps.improvementPoints ?? [])[0];

      return {
        reply: `**Overall Practice Match: ${ps.overallScore}%** — ${ps.summary}${impLine ? `\nTip: ${impLine}` : ""}`,
        voiceSummary: `Overall practice match is ${ps.overallScore} percent. ${ps.summary}`,
        citations: psCitations,
        followUps:
          ps.checkpoints.length > 0
            ? [
                `Explain Step ${ps.checkpoints[0].chapterIndex}`,
                "Show all video breakpoints",
              ]
            : ["Summarize steps", "Show all breakpoints"],
      };
    }
  }

  const STOP_WORDS = new Set([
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
  ]);
  const faqs = video.faqs ?? [];
  const words = q
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  if (faqs.length > 0 && words.length > 0) {
    const scoredFaqs = faqs
      .map((faq) => {
        const fq = faq.question.toLowerCase();
        const fa = faq.answer.toLowerCase();
        const exactMatch = fq === q || fq.includes(q) || q.includes(fq);
        const qScore = words.reduce((acc, w) => (fq.includes(w) ? acc + 2 : acc), 0);
        const aScore = words.reduce((acc, w) => (fa.includes(w) ? acc + 1 : acc), 0);
        return { faq, score: (exactMatch ? 20 : 0) + qScore + aScore };
      })
      .sort((a, b) => b.score - a.score);

    const topFaq = scoredFaqs[0];
    if (topFaq && topFaq.score >= 4) {
      const refChapter = activeChapter ?? chapters[0];
      const faqCitations: SupportCitation[] = refChapter
        ? [
            {
              timestamp: refChapter.startTime,
              label: `Step ${refChapter.index}: ${refChapter.title}`,
              chapterId: refChapter.id,
            },
          ]
        : [];
      return {
        reply: `${topFaq.faq.question}\n\n${topFaq.faq.answer}`,
        voiceSummary: topFaq.faq.answer,
        citations: faqCitations,
        followUps: [
          "Summarize this video's steps",
          "What happens at the current step?",
          ...(input.practiceSession ? ["Review my webcam practice results"] : []),
        ].slice(0, 3),
      };
    }
  }

  const scoredChapters = chapters
    .map((ch) => {
      const captionMatchText = (video.analysis?.captions ?? [])
        .filter((cap) => cap.startTime >= ch.startTime && cap.startTime < ch.endTime)
        .map((cap) => cap.text)
        .join(" ");
      const haystack = `${video.title} ${video.description} ${video.therapyGoal ?? ""} ${ch.title} ${ch.summary} ${ch.keyPoints.join(" ")} ${ch.breakpoints.map((b) => `${b.label} ${b.note}`).join(" ")} ${captionMatchText}`.toLowerCase();
      const score = words.reduce((acc, w) => (haystack.includes(w) ? acc + 1 : acc), 0);
      return { ch, score };
    })
    .sort((a, b) => b.score - a.score);

  const topChapterMatch = scoredChapters[0];
  if (!topChapterMatch || topChapterMatch.score === 0) {
    return {
      reply: `I can only answer questions strictly grounded in **"${video.title}"** (${chapters.length} steps)${input.practiceSession ? " and your completed webcam practice session" : ""}. Please ask about a specific step, breakpoint, caption cue, or your webcam practice comparison rather than general topics.`,
      voiceSummary: `I can only answer questions about ${video.title} and your webcam practice session. Ask about a specific video step, breakpoint, or your practice results.`,
      citations: [],
      followUps: [
        "Summarize this video's steps",
        "Explain Step 1",
        ...(input.practiceSession
          ? ["Review my webcam practice results"]
          : ["Show all video breakpoints"]),
      ],
    };
  }

  const best = topChapterMatch.ch;
  const citations: SupportCitation[] = [
    {
      timestamp: best.startTime,
      label: `Step ${best.index}: ${best.title}`,
      chapterId: best.id,
    },
    ...best.breakpoints.slice(0, 1).map((bp) => ({
      timestamp: bp.timestamp,
      label: bp.label,
      chapterId: best.id,
    })),
  ];

  return {
    reply: `Based on **"${video.title}"** (${formatTimestamp(best.startTime)} – ${formatTimestamp(best.endTime)}), **Step ${best.index}: ${best.title}** covers:\n\n${best.summary}\n\n• ${best.keyPoints.join("\n• ")}`,
    voiceSummary: `In ${video.title}, Step ${best.index} is ${best.title}, from ${formatTimestamp(best.startTime)} to ${formatTimestamp(best.endTime)}. ${best.summary}`,
    citations,
    followUps: [
      "Summarize all steps",
      "What happens at my current timestamp?",
      ...(input.practiceSession
        ? ["Review my webcam practice results"]
        : ["Show every breakpoint"]),
    ],
  };
}

export async function generateAiSupportReply(
  input: AiSupportInput
): Promise<AiSupportResult> {
  const fallback = buildDeterministicSupportReply(input);

  const queryForRag =
    input.message.trim() ||
    `Step at ${formatTimestamp(input.currentTime)} in ${input.video.title}`;

  const rawRagMatches = await retrieveRelevantKnowledge({
    query: queryForRag,
    activeVideo: input.video,
    topK: 8,
  }).catch(() => []);

  // Strictly scope RAG retrieval to ONLY the active therapy video
  const ragMatches = rawRagMatches
    .filter((m) => m.chunk.videoId === input.video.id)
    .slice(0, 6);

  const retrievedContext = ragMatches.map((m) => ({
    lesson: m.chunk.videoTitle,
    sourceType: m.chunk.sourceType,
    timestamp: formatTimestamp(m.chunk.timestamp),
    title: m.chunk.title,
    content: m.chunk.content,
    relevanceScore: m.score,
  }));

  const contextPayload = {
    title: input.video.title,
    description: input.video.description,
    category: input.video.category,
    subscriptionType: input.video.subscriptionType ?? "basic",
    targetAge: input.video.targetAge ?? "",
    therapyGoal: input.video.therapyGoal ?? "",
    duration: formatTimestamp(input.video.duration),
    overview: input.video.analysis.overview,
    currentPlaybackTime: formatTimestamp(input.currentTime),
    retrievedKnowledge: retrievedContext,
    captions: (input.video.analysis.captions ?? []).slice(0, 24).map((c) => ({
      start: formatTimestamp(c.startTime),
      end: formatTimestamp(c.endTime),
      text: c.text,
    })),
    chapters: input.video.chapters.map((c) => ({
      index: c.index,
      title: c.title,
      start: formatTimestamp(c.startTime),
      end: formatTimestamp(c.endTime),
      summary: c.summary,
      keyPoints: c.keyPoints,
      breakpoints: c.breakpoints.map((b) => ({
        time: formatTimestamp(b.timestamp),
        label: b.label,
        note: b.note,
      })),
    })),
    practiceSession: input.practiceSession ?? null,
  };

  if (isGeminiConfigured()) {
    const historyBlock =
      input.history.length > 0
        ? `\n\nRecent Conversation:\n${input.history
            .slice(-6)
            .map((h) => `${h.role === "user" ? "Caregiver" : "Assistant"}: ${h.content}`)
            .join("\n")}`
        : "";

    const promptText = `Strict Therapy Video & Webcam Practice Context:\n${JSON.stringify(contextPayload)}${historyBlock}\n\nUser Question: ${
      input.message ||
      "Please review the attached image(s) strictly in the context of this therapy step."
    }`;

    const inlineImages = (input.images ?? [])
      .map(parseDataUrlToInlineImage)
      .filter((img): img is NonNullable<typeof img> => img !== null);

    const geminiInput: string | GeminiInlineContent[] =
      inlineImages.length > 0
        ? [{ type: "text", text: promptText }, ...inlineImages]
        : promptText;

    const geminiParsed = await requestGeminiJson<{
      reply?: string;
      voiceSummary?: string;
      followUps?: string[];
      citedChapterIndices?: number[];
    }>({
      systemInstruction:
        "Use simple, warm, everyday words any parent can easily understand—never use technical jargon (like telemetry, RAG, vectors, alignment, or clinical labels). Keep every reply SHORT and direct (1–2 crisp sentences, max ~45 words). No greetings or filler. Answer STRICTLY ONLY from this active therapy video and webcam practiceSession. Refuse off-topic general questions in 1 simple sentence. Cite step numbers in citedChapterIndices and give 2 short followUps.",
      input: geminiInput,
      temperature: 0.15,
      schema: {
        type: "object",
        properties: {
          reply: { type: "string" },
          voiceSummary: { type: "string" },
          followUps: {
            type: "array",
            items: { type: "string" },
          },
          citedChapterIndices: {
            type: "array",
            items: { type: "integer" },
          },
        },
        required: ["reply", "voiceSummary", "followUps"],
      },
    });

    if (geminiParsed?.reply?.trim()) {
      const ragCitations: SupportCitation[] = [];
      if (Array.isArray(geminiParsed.citedChapterIndices)) {
        for (const idx of geminiParsed.citedChapterIndices.slice(0, 3)) {
          const ch = input.video.chapters.find((c) => c.index === idx);
          if (ch) {
            ragCitations.push({
              timestamp: ch.startTime,
              label: `Step ${ch.index}: ${ch.title}`,
              chapterId: ch.id,
            });
          }
        }
      }
      if (ragCitations.length === 0) {
        for (const m of ragMatches) {
          if (
            m.chunk.videoId === input.video.id &&
            m.chunk.chapterId &&
            !ragCitations.some((c) => c.chapterId === m.chunk.chapterId)
          ) {
            ragCitations.push({
              timestamp: m.chunk.timestamp,
              label: m.chunk.title,
              chapterId: m.chunk.chapterId,
            });
          }
          if (ragCitations.length >= 2) break;
        }
      }

      return {
        reply: geminiParsed.reply.trim(),
        voiceSummary:
          geminiParsed.voiceSummary?.trim() || geminiParsed.reply.trim(),
        citations: ragCitations.length > 0 ? ragCitations : fallback.citations,
        followUps:
          Array.isArray(geminiParsed.followUps) &&
          geminiParsed.followUps.length > 0
            ? geminiParsed.followUps.slice(0, 3)
            : fallback.followUps,
      };
    }
  }

  const userContent: string | OpenAiContentPart[] =
    input.images && input.images.length > 0
      ? [
          {
            type: "text",
            text: `Video & Practice Context:\n${JSON.stringify(contextPayload)}\n\nUser Question: ${input.message || "Please review the attached image(s) strictly in the context of this therapy step."}`,
          },
          ...input.images.map((url) => ({
            type: "image_url" as const,
            image_url: { url },
          })),
        ]
      : `Video & Practice Context:\n${JSON.stringify(contextPayload)}\n\nUser Question: ${input.message}`;

  const parsed = await requestOpenAiJson<{
    reply?: string;
    voiceSummary?: string;
    followUps?: string[];
  }>({
    temperature: 0.15,
    messages: [
      {
        role: "system",
        content:
          "Use simple, everyday words any parent can understand—no technical jargon. Keep every answer SHORT and direct (1–2 sentences, max ~45 words, no filler). Answer STRICTLY ONLY from this therapy video and webcam practiceSession. Refuse off-topic general questions in 1 simple sentence. Return JSON: { reply: string, voiceSummary: string, followUps: string[] }.",
      },
      ...input.history.slice(-6).map((h) => ({
        role: h.role,
        content: h.content,
      })),
      { role: "user", content: userContent },
    ],
  });

  if (!parsed) return fallback;

  return {
    reply: parsed.reply?.trim() || fallback.reply,
    voiceSummary:
      parsed.voiceSummary?.trim() ||
      parsed.reply?.trim() ||
      fallback.voiceSummary,
    citations: fallback.citations,
    followUps:
      Array.isArray(parsed.followUps) && parsed.followUps.length > 0
        ? parsed.followUps.slice(0, 3)
        : fallback.followUps,
  };
}
