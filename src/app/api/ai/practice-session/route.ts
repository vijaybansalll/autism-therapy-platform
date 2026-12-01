import { NextResponse } from "next/server";
import {
  isImproperPracticeCheckpoint,
  scoreToRatingTier,
} from "@/shared/constants/ratings";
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
import {
  retrieveRelevantKnowledge,
  scoreRagVisualSimilarity,
} from "@/server/ai/rag-engine";
import { apiError, readJsonBody } from "@/server/http/api-response";
import { getVideoById } from "@/server/storage/videos.store";

export const runtime = "nodejs";

function clampPercent(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.round(Math.max(0, Math.min(100, value)));
}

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

Captured Breakpoint Pairs (${baseAnalysis.mismatches.slice(0, 6).length} checkpoints, movement baseline match: ${baseAnalysis.overallScore}%):
${baseAnalysis.mismatches
  .slice(0, 6)
  .map(
    (m, i) =>
      `#${i + 1} at ${formatTimestamp(m.timestamp)} (Step ${m.chapterIndex}: ${m.chapterTitle}, Breakpoint: "${m.breakpointLabel ?? "Checkpoint"}", video movement=${m.videoMovement ?? "n/a"}%, webcam movement=${m.webcamMovement ?? "n/a"}%, movement match=${m.alignmentScore}%)`
  )
  .join("\n")}

For each numbered checkpoint, inspect BOTH the WEBCAM snapshot and ACTUAL THERAPY VIDEO snapshot closely:
1) Identify the visible therapy objects/elements, posture, gaze, and hand/body activity in each image (webcamVisualSummary & videoVisualSummary).
2) List matchedElements (shared objects/actions visible in both) and missingElements (therapy objects/cues missing or different in the webcam).
3) Score visualMatchPercentage (0-100) honestly based on shared visuals, objects/elements, posture, and action (score low 0-30 if key therapy objects/actions are absent in webcam; 40-70 if partially aligned; 75-100 if visuals and elements strongly match).
4) Provide a concise visual comparison (issue) and 2-3 supportive Improvement Points.`;

    type PracticeReviewResponse = {
      summary?: string;
      overallImprovementPoints?: string[];
      items?: Array<{
        index?: number;
        visualMatchPercentage?: number;
        webcamVisualSummary?: string;
        videoVisualSummary?: string;
        matchedElements?: string[];
        missingElements?: string[];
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
          "You are a friendly therapy helper comparing a user's camera practice frames against the therapy video. Write summary and overallImprovementPoints (2-3 tips) in simple, everyday words anyone can understand—never use technical terms like telemetry, RAG, vectors, embeddings, or alignment. Keep summary to 1-2 short clear sentences covering the whole practice session. Also score visualMatchPercentage (0-100) honestly per item based on shared objects, posture, and actions.",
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
                  visualMatchPercentage: { type: "integer" },
                  webcamVisualSummary: { type: "string" },
                  videoVisualSummary: { type: "string" },
                  matchedElements: {
                    type: "array",
                    items: { type: "string" },
                  },
                  missingElements: {
                    type: "array",
                    items: { type: "string" },
                  },
                  issue: { type: "string" },
                  suggestion: { type: "string" },
                  improvementPoints: {
                    type: "array",
                    items: { type: "string" },
                  },
                },
                required: [
                  "index",
                  "visualMatchPercentage",
                  "webcamVisualSummary",
                  "videoVisualSummary",
                  "matchedElements",
                  "missingElements",
                  "issue",
                  "improvementPoints",
                ],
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
              "You are an encouraging autism therapy coach comparing webcam snapshots vs. therapy video frames. Return JSON: { summary, overallImprovementPoints: string[], items: [{ index, visualMatchPercentage, webcamVisualSummary, videoVisualSummary, matchedElements: string[], missingElements: string[], issue, suggestion, improvementPoints: string[] }] }.",
          },
          { role: "user", content: contentParts },
        ],
      });
    }

    if (!aiData) {
      return NextResponse.json({ analysis: baseAnalysis });
    }

    const enrichedMismatches = await Promise.all(
      baseAnalysis.mismatches.map(async (m, idx) => {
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

        const visualMatchScore = clampPercent(
          match?.visualMatchPercentage,
          m.alignmentScore
        );
        const matchedElements = Array.isArray(match?.matchedElements)
          ? match.matchedElements.map((e) => e.trim()).filter(Boolean).slice(0, 6)
          : [];
        const missingElements = Array.isArray(match?.missingElements)
          ? match.missingElements.map((e) => e.trim()).filter(Boolean).slice(0, 6)
          : [];

        const webcamSummary = [
          match?.webcamVisualSummary?.trim() ?? "",
          matchedElements.length > 0
            ? `Shared elements: ${matchedElements.join(", ")}.`
            : "",
        ]
          .filter(Boolean)
          .join(" ");
        const videoSummary =
          match?.videoVisualSummary?.trim() ||
          `${m.chapterTitle} ${m.breakpointLabel ?? ""}`.trim();

        const ragSimilarityScore = webcamSummary
          ? await scoreRagVisualSimilarity({
              video,
              webcamSummary,
              videoSummary,
              chapterIndex: m.chapterIndex,
            }).catch(() => visualMatchScore)
          : visualMatchScore;

        const movementScore = m.alignmentScore;
        const combinedScore = Math.round(
          Math.max(
            0,
            Math.min(
              100,
              visualMatchScore * 0.5 +
                ragSimilarityScore * 0.3 +
                movementScore * 0.2
            )
          )
        );

        return {
          ...m,
          alignmentScore: combinedScore,
          visualMatchScore,
          ragSimilarityScore,
          matchedElements:
            matchedElements.length > 0 ? matchedElements : undefined,
          missingElements:
            missingElements.length > 0 ? missingElements : undefined,
          issue: match?.issue?.trim() || m.issue,
          suggestion:
            match?.suggestion?.trim() || finalPoints[0] || m.suggestion,
          improvementPoints: finalPoints,
        };
      })
    );

    const overallScore =
      enrichedMismatches.length > 0
        ? Math.round(
            enrichedMismatches.reduce((acc, m) => acc + m.alignmentScore, 0) /
              enrichedMismatches.length
          )
        : baseAnalysis.overallScore;

    // Only keep screenshots in chat for steps performed incorrectly or improperly
    const improperMismatches = enrichedMismatches.filter(
      isImproperPracticeCheckpoint
    );

    const overallImprovementPoints =
      Array.isArray(aiData.overallImprovementPoints) &&
      aiData.overallImprovementPoints.length > 0
        ? aiData.overallImprovementPoints
            .map((p) => p.trim())
            .filter(Boolean)
            .slice(0, 4)
        : baseAnalysis.improvementPoints;

    const conciseSummary =
      improperMismatches.length === 0
        ? `Great job! Your practice matched the video well (${overallScore}% match).`
        : aiData.summary?.trim() || baseAnalysis.summary;

    return NextResponse.json({
      analysis: {
        ...baseAnalysis,
        overallScore,
        overallRating: scoreToRatingTier(overallScore),
        summary: conciseSummary,
        improvementPoints: overallImprovementPoints,
        mismatches: improperMismatches,
      },
    });
  } catch (error) {
    console.error("Practice session analysis failed:", error);
    return apiError("Failed to review practice session", 500);
  }
}
