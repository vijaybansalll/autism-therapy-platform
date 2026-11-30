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

interface AiSupportInput {
  video: VideoRecord;
  allVideos?: VideoRecord[];
  message: string;
  images?: string[];
  currentTime: number;
  history: Array<{ role: "user" | "assistant"; content: string }>;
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
        ? `Received ${images.length} ${images.length === 1 ? "image" : "images"} alongside **Step ${refChapter.index}: ${refChapter.title}** (${formatTimestamp(refChapter.startTime)} – ${formatTimestamp(refChapter.endTime)}).\n\n${refChapter.summary}\n\nKey cues to compare:\n${refChapter.keyPoints.map((kp) => `• ${kp}`).join("\n")}`
        : `Received ${images.length} ${images.length === 1 ? "image" : "images"} for "${video.title}". Ask a specific question about what you want checked.`,
      voiceSummary: refChapter
        ? `I received your image for Step ${refChapter.index}, ${refChapter.title}. ${refChapter.summary}`
        : `I received your image for ${video.title}.`,
      citations,
      followUps: [
        "Explain the current step",
        "Summarize all steps",
        "What should I look for here?",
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
      const reply = `At ${formatTimestamp(mentionedTime)}, you are inside **Step ${ch.index}: ${ch.title}** (${formatTimestamp(ch.startTime)} – ${formatTimestamp(ch.endTime)}).\n\n${ch.summary}\n\nKey points in this section:\n${ch.keyPoints.map((kp) => `• ${kp}`).join("\n")}`;
      return {
        reply,
        voiceSummary: `At ${formatTimestamp(mentionedTime)}, the video is in Step ${ch.index}, ${ch.title}. ${ch.summary}`,
        citations,
        followUps: [
          `What are the breakpoints in Step ${ch.index}?`,
          "Summarize the next step",
          "Give me a quick overview of the whole video",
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
      const reply = `**Step ${ch.index}: ${ch.title}** (${formatTimestamp(ch.startTime)} – ${formatTimestamp(ch.endTime)})\n\n${ch.summary}\n\n**Key Takeaways:**\n${ch.keyPoints.map((kp) => `• ${kp}`).join("\n")}\n\n**Breakpoints:**\n${ch.breakpoints.map((bp) => `• [${formatTimestamp(bp.timestamp)}] ${bp.label} — ${bp.note}`).join("\n")}`;
      return {
        reply,
        voiceSummary: `Step ${ch.index} is ${ch.title}, from ${formatTimestamp(ch.startTime)} to ${formatTimestamp(ch.endTime)}. ${ch.summary}`,
        citations,
        followUps: [
          stepNum < chapters.length
            ? `Explain Step ${stepNum + 1}`
            : "Summarize all main chapters",
          "What should I pay close attention to here?",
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
          `• **Step ${c.index}** [${formatTimestamp(c.startTime)} – ${formatTimestamp(c.endTime)}]: ${c.title} (${c.breakpoints.length} breakpoints)`
      )
      .join("\n");
    return {
      reply: `Here are the **${video.analysis.totalBreakpoints} auto-generated breakpoints** across **${chapters.length} main chapters** in "${video.title}":\n\n${listText}\n\nClick any timestamp chip below to jump straight to that moment in the video.`,
      voiceSummary: `This video has ${chapters.length} main chapters and ${video.analysis.totalBreakpoints} breakpoints. ${chapters.map((c) => `Step ${c.index}, ${c.title}, starts at ${formatTimestamp(c.startTime)}.`).join(" ")}`,
      citations: allCitations,
      followUps: [
        "Explain Step 1 in detail",
        "What happens at the current playback position?",
        "Summarize the key takeaways",
      ],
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
      .map((c) => `**${c.index}. ${c.title}** (${formatTimestamp(c.startTime)}): ${c.summary}`)
      .join("\n\n");
    return {
      reply: `**Video Overview — ${video.title}**\n${video.analysis.overview}\n\n**Detected Topics:** ${video.analysis.detectedTopics.join(", ")}\n\n${stepDigest}`,
      voiceSummary: `${video.title} runs for ${formatTimestamp(video.duration)} and is organized into ${chapters.length} steps. ${video.analysis.overview}`,
      citations,
      followUps: [
        "List all breakpoints",
        "Explain the current step I am watching",
        "Give me 3 action items from this video",
      ],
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
        reply: `Right now (${formatTimestamp(currentTime)}), you are watching **Step ${activeChapter.index}: ${activeChapter.title}**.\n\n${activeChapter.summary}\n\n**Focus cues for this step:**\n${activeChapter.keyPoints.map((kp) => `• ${kp}`).join("\n")}`,
        voiceSummary: `At ${formatTimestamp(currentTime)}, you are in Step ${activeChapter.index}, ${activeChapter.title}. ${activeChapter.keyPoints[0] ?? activeChapter.summary}`,
        citations,
        followUps: [
          activeChapter.index < chapters.length
            ? `What comes next in Step ${activeChapter.index + 1}?`
            : "Summarize the whole video",
          "List all video breakpoints",
        ],
      };
    }
  }

  const faqs = video.faqs ?? [];
  const words = q.split(/\s+/).filter((w) => w.length >= 3);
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
    if (topFaq && topFaq.score >= 3) {
      const otherFaqPrompts = faqs
        .filter((f) => f.id !== topFaq.faq.id)
        .slice(0, 2)
        .map((f) => f.question);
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
        followUps:
          otherFaqPrompts.length > 0
            ? otherFaqPrompts
            : ["Summarize all steps", "Explain the current step"],
      };
    }
  }

  const scoredChapters = chapters
    .map((ch) => {
      const haystack = `${ch.title} ${ch.summary} ${ch.keyPoints.join(" ")}`.toLowerCase();
      const score = words.reduce((acc, w) => (haystack.includes(w) ? acc + 1 : acc), 0);
      return { ch, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = scoredChapters[0]?.score
    ? scoredChapters[0].ch
    : activeChapter ?? chapters[0];
  const citations: SupportCitation[] = best
    ? [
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
      ]
    : [];

  return {
    reply: best
      ? `Based on **"${video.title}"** (currently at ${formatTimestamp(currentTime)}), the most relevant section is **Step ${best.index}: ${best.title}** (${formatTimestamp(best.startTime)} – ${formatTimestamp(best.endTime)}).\n\n${best.summary}\n\n• ${best.keyPoints.join("\n• ")}`
      : `I'm ready to help with "${video.title}". Ask me about any chapter, breakpoint, or timestamp!`,
    voiceSummary: best
      ? `The closest section for your question is Step ${best.index}, ${best.title}, starting at ${formatTimestamp(best.startTime)}. ${best.summary}`
      : `Ask me about any chapter or timestamp in ${video.title}.`,
    citations,
    followUps: [
      "Summarize all steps",
      "What happens at my current timestamp?",
      "Show every breakpoint",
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

  const ragMatches = await retrieveRelevantKnowledge({
    query: queryForRag,
    activeVideo: input.video,
    allVideos: input.allVideos,
    topK: 6,
  }).catch(() => []);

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
    faqs: (input.video.faqs ?? []).map((f) => ({
      question: f.question,
      answer: f.answer,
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
      })),
    })),
  };

  if (isGeminiConfigured()) {
    const historyBlock =
      input.history.length > 0
        ? `\n\nRecent Conversation:\n${input.history
            .slice(-6)
            .map((h) => `${h.role === "user" ? "Caregiver" : "Assistant"}: ${h.content}`)
            .join("\n")}`
        : "";

    const promptText = `Retrieved RAG Context & Video Metadata:\n${JSON.stringify(contextPayload)}${historyBlock}\n\nUser Question: ${
      input.message ||
      "Please review the attached image(s) in the context of this therapy step."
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
        "You are an empathetic, retrieval-augmented AI Video Chat & Voice Support assistant for an autism therapy platform. Ground every answer in the retrieved RAG knowledge chunks, timed video captions, admin-curated FAQs, therapy goal, and video chapters/timestamps. Reference exact step numbers and timestamps when relevant, and cite 1-3 chapter indices from the active video in citedChapterIndices.",
      input: geminiInput,
      temperature: 0.3,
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
            text: `Video Context:\n${JSON.stringify(contextPayload)}\n\nUser Question: ${input.message || "Please review the attached image(s) in the context of this therapy step."}`,
          },
          ...input.images.map((url) => ({
            type: "image_url" as const,
            image_url: { url },
          })),
        ]
      : `Video Context:\n${JSON.stringify(contextPayload)}\n\nUser Question: ${input.message}`;

  const parsed = await requestOpenAiJson<{
    reply?: string;
    voiceSummary?: string;
    followUps?: string[];
  }>({
    temperature: 0.35,
    messages: [
      {
        role: "system",
        content:
          "You are a helpful AI Video Chat & Voice Support assistant for an autism therapy platform. Prioritize the retrieved RAG context, admin-curated FAQs, therapy goal, description, and video chapters/timestamps to give precise, caregiver-friendly answers. Respond in JSON: { reply: string, voiceSummary: string, followUps: string[] }.",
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
