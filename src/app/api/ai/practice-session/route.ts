import { NextResponse } from "next/server";
import type { LivePracticeAnalysis } from "@/shared/types/domain";
import { formatTimestamp } from "@/shared/utils/format";
import { practiceSessionSchema } from "@/shared/validation/schemas";
import {
  requestOpenAiJson,
  type OpenAiContentPart,
} from "@/server/ai/openai-client";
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

    const contentParts: OpenAiContentPart[] = [
      {
        type: "text",
        text: `Compare the learner's webcam practice snapshots against the therapy video "${video.title}".
Chapters: ${video.chapters
          .map(
            (c) =>
              `Step ${c.index} (${formatTimestamp(c.startTime)}-${formatTimestamp(c.endTime)}): ${c.title} - ${c.summary}`
          )
          .join(" | ")}

Flagged checkpoints:
${baseAnalysis.mismatches
  .map(
    (m, i) =>
      `#${i + 1} at ${formatTimestamp(m.timestamp)} (Step ${m.chapterIndex}: ${m.chapterTitle}, telemetry alignment ${m.alignmentScore}%): ${m.issue}`
  )
  .join("\n")}

Return strict JSON: { "summary": string, "items": [{ "index": number, "issue": string, "suggestion": string }] } comparing visible posture/attention/exercise alignment concisely and supportively.`,
      },
    ];

    for (const m of baseAnalysis.mismatches.slice(0, 3)) {
      if (m.webcamSnapshot.startsWith("data:image/")) {
        contentParts.push({
          type: "image_url",
          image_url: { url: m.webcamSnapshot },
        });
      }
      if (m.videoSnapshot?.startsWith("data:image/")) {
        contentParts.push({
          type: "image_url",
          image_url: { url: m.videoSnapshot },
        });
      }
    }

    const aiData = await requestOpenAiJson<{
      summary?: string;
      items?: Array<{ index?: number; issue?: string; suggestion?: string }>;
    }>({
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content:
            "You are an encouraging autism therapy coach reviewing webcam practice snapshots vs. therapy lesson frames. Be clear, specific, and supportive.",
        },
        { role: "user", content: contentParts },
      ],
    });

    if (!aiData) {
      return NextResponse.json({ analysis: baseAnalysis });
    }

    const enrichedMismatches = baseAnalysis.mismatches.map((m, idx) => {
      const match = aiData.items?.find((it) => it.index === idx + 1);
      return {
        ...m,
        issue: match?.issue?.trim() || m.issue,
        suggestion: match?.suggestion?.trim() || m.suggestion,
      };
    });

    return NextResponse.json({
      analysis: {
        ...baseAnalysis,
        summary: aiData.summary?.trim() || baseAnalysis.summary,
        mismatches: enrichedMismatches,
      },
    });
  } catch (error) {
    console.error("Practice session analysis failed:", error);
    return apiError("Failed to review practice session", 500);
  }
}
