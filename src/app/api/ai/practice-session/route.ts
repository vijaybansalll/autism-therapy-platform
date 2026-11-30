import { NextResponse } from "next/server";
import type { LivePracticeAnalysis } from "@/shared/types/domain";
import { formatTimestamp } from "@/shared/utils/format";
import { practiceSessionSchema } from "@/shared/validation/schemas";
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
import { apiError, readJsonBody } from "@/server/http/api-response";
import { getVideoById } from "@/server/storage/videos.store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const bodyResult = await readJsonBody(request);
    if (!bodyResult.ok) return bodyResult.response;

    const parsed = practiceSessionSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return apiError("Invalid practice session payload", 400);
    }

    const baseAnalysis: LivePracticeAnalysis = parsed.data.analysis;
    if (baseAnalysis.mismatches.length === 0) {
      return NextResponse.json({ analysis: baseAnalysis });
    }

    const video = await getVideoById(baseAnalysis.videoId);
    if (!video) {
      return NextResponse.json({ analysis: baseAnalysis });
    }

    const mismatchQueries = baseAnalysis.mismatches
      .map(
        (m) => `${m.chapterTitle} ${m.breakpointLabel ?? ""} ${m.issue}`.trim()
      )
      .join(" ");
    const ragContext = await retrieveRelevantKnowledge({
      query: mismatchQueries || video.title,
      activeVideo: video,
      topK: 6,
    }).catch(() => []);

    const captionExcerpt = (video.analysis.captions ?? [])
      .slice(0, 24)
      .map(
        (c) =>
          `- [${formatTimestamp(c.startTime)}–${formatTimestamp(c.endTime)}] ${c.text}`
      )
      .join("\n");

    const comparisonPrompt = `Analyze and visually compare the learner's WEBCAM practice snapshots against the ACTUAL THERAPY VIDEO breakpoint snapshots for "${video.title}".
Retrieved Therapy Guidance (RAG):
${ragContext.map((m) => `- [${formatTimestamp(m.chunk.timestamp)}] ${m.chunk.title}: ${m.chunk.content}`).join("\n")}

${captionExcerpt ? `Timed Video Captions:\n${captionExcerpt}\n` : ""}
Therapy Steps & Breakpoints:
${video.chapters
  .map(
    (c) =>
      `Step ${c.index} (${formatTimestamp(c.startTime)}-${formatTimestamp(c.endTime)}): ${c.title} — ${c.summary} | Breakpoints: ${c.breakpoints.map((b) => `${formatTimestamp(b.timestamp)} (${b.label})`).join(", ") || "start"}`
  )
  .join("\n")}

Captured Breakpoint Pairs (${baseAnalysis.mismatches.slice(0, 6).length} checkpoints, overall movement match: ${baseAnalysis.overallScore}%):
${baseAnalysis.mismatches
  .slice(0, 6)
  .map(
    (m, i) =>
      `#${i + 1} at ${formatTimestamp(m.timestamp)} (Step ${m.chapterIndex}: ${m.chapterTitle}, Breakpoint: "${m.breakpointLabel ?? "Checkpoint"}", measured video movement=${m.videoMovement ?? "n/a"}%, webcam movement=${m.webcamMovement ?? "n/a"}%, measured movement match=${m.alignmentScore}%)`
  )
  .join("\n")}

NOTE: Match percentages are ALREADY measured from frame-to-frame movement differences between the therapy video and webcam. Use those movement metrics together with the snapshots to explain posture/gaze/movement differences concisely and provide 2-3 supportive Improvement Points per checkpoint.`;

    type PracticeReviewResponse = {
      summary?: string;
      overallImprovementPoints?: string[];
      items?: Array<{
        index?: number;
        issue?: string;
        suggestion?: string;
        improvementPoints?: string[];
      }>;
    };

    const checkpointsToCompare = baseAnalysis.mismatches.slice(0, 6);
    let aiData: PracticeReviewResponse | null = null;

    if (isGeminiConfigured()) {
      const geminiParts: GeminiInlineContent[] = [
        { type: "text", text: comparisonPrompt },
      ];
      for (let i = 0; i < checkpointsToCompare.length; i++) {
        const m = checkpointsToCompare[i];
        const ts = formatTimestamp(m.timestamp);
        const bpTitle = m.breakpointLabel ?? m.chapterTitle;
        const camImg = parseDataUrlToInlineImage(m.webcamSnapshot);
        if (camImg) {
          geminiParts.push({
            type: "text",
            text: `Checkpoint #${i + 1} (${ts} · Step ${m.chapterIndex}: ${bpTitle}) — WEBCAM PRACTICE SNAPSHOT:`,
          });
          geminiParts.push(camImg);
        }
        if (m.videoSnapshot) {
          const vidImg = parseDataUrlToInlineImage(m.videoSnapshot);
          if (vidImg) {
            geminiParts.push({
              type: "text",
              text: `Checkpoint #${i + 1} (${ts} · Step ${m.chapterIndex}: ${bpTitle}) — ACTUAL THERAPY VIDEO BREAKPOINT SNAPSHOT:`,
            });
            geminiParts.push(vidImg);
          }
        }
      }

      aiData = await requestGeminiJson<PracticeReviewResponse>({
        systemInstruction:
          "You are an encouraging autism therapy coach performing multimodal RAG comparison between live webcam practice snapshots and actual therapy video breakpoint frames. Ground your explanation in the measured video vs. webcam movement percentages, captions, and RAG cues, returning clear visual observations and 2-3 concrete, parent-friendly Improvement Points.",
        input: geminiParts,
        temperature: 0.25,
        schema: {
          type: "object",
          properties: {
            summary: { type: "string" },
            overallImprovementPoints: {
              type: "array",
              items: { type: "string" },
            },
            items: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  index: { type: "integer" },
                  issue: { type: "string" },
                  suggestion: { type: "string" },
                  improvementPoints: {
                    type: "array",
                    items: { type: "string" },
                  },
                },
                required: ["index", "issue", "improvementPoints"],
              },
            },
          },
          required: ["summary", "overallImprovementPoints", "items"],
        },
      });
    }

    if (!aiData) {
      const contentParts: OpenAiContentPart[] = [
        { type: "text", text: comparisonPrompt },
      ];

      for (let i = 0; i < checkpointsToCompare.length; i++) {
        const m = checkpointsToCompare[i];
        const ts = formatTimestamp(m.timestamp);
        if (m.webcamSnapshot.startsWith("data:image/")) {
          contentParts.push({
            type: "text",
            text: `Checkpoint #${i + 1} (${ts}) WEBCAM SNAPSHOT:`,
          });
          contentParts.push({
            type: "image_url",
            image_url: { url: m.webcamSnapshot },
          });
        }
        if (m.videoSnapshot?.startsWith("data:image/")) {
          contentParts.push({
            type: "text",
            text: `Checkpoint #${i + 1} (${ts}) ACTUAL THERAPY VIDEO SNAPSHOT:`,
          });
          contentParts.push({
            type: "image_url",
            image_url: { url: m.videoSnapshot },
          });
        }
      }

      aiData = await requestOpenAiJson<PracticeReviewResponse>({
        temperature: 0.25,
        messages: [
          {
            role: "system",
            content:
              "You are an encouraging autism therapy coach reviewing webcam practice snapshots vs. actual therapy video breakpoint frames. Return JSON: { summary: string, overallImprovementPoints: string[], items: [{ index: number, issue: string, suggestion: string, improvementPoints: string[] }] }.",
          },
          { role: "user", content: contentParts },
        ],
      });
    }

    if (!aiData) {
      return NextResponse.json({ analysis: baseAnalysis });
    }

    const enrichedMismatches = baseAnalysis.mismatches.map((m, idx) => {
      const match = aiData.items?.find((it) => it.index === idx + 1);
      const cleanPoints = Array.isArray(match?.improvementPoints)
        ? match.improvementPoints
            .map((p) => p.trim())
            .filter(Boolean)
            .slice(0, 4)
        : [];
      const fallbackPoints =
        m.improvementPoints && m.improvementPoints.length > 0
          ? m.improvementPoints
          : [m.suggestion];
      const finalPoints =
        cleanPoints.length > 0 ? cleanPoints : fallbackPoints;

      return {
        ...m,
        issue: match?.issue?.trim() || m.issue,
        suggestion:
          match?.suggestion?.trim() || finalPoints[0] || m.suggestion,
        improvementPoints: finalPoints,
      };
    });

    const overallImprovementPoints =
      Array.isArray(aiData.overallImprovementPoints) &&
      aiData.overallImprovementPoints.length > 0
        ? aiData.overallImprovementPoints
            .map((p) => p.trim())
            .filter(Boolean)
            .slice(0, 5)
        : baseAnalysis.improvementPoints;

    return NextResponse.json({
      analysis: {
        ...baseAnalysis,
        summary: aiData.summary?.trim() || baseAnalysis.summary,
        improvementPoints: overallImprovementPoints,
        mismatches: enrichedMismatches,
      },
    });
  } catch (error) {
    console.error("Practice session analysis failed:", error);
    return apiError("Failed to review practice session", 500);
  }
}
