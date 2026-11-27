import { NextResponse } from "next/server";
import { z } from "zod";
import type { LivePracticeAnalysis } from "@/lib/types";
import { formatTimestamp } from "@/lib/utils";
import { getVideoById } from "@/lib/video-store";

export const runtime = "nodejs";

const mismatchSchema = z.object({
  id: z.string(),
  timestamp: z.number(),
  chapterIndex: z.number(),
  chapterTitle: z.string(),
  alignmentScore: z.number(),
  issue: z.string(),
  suggestion: z.string(),
  webcamSnapshot: z.string(),
  videoSnapshot: z.string().optional(),
});

const requestSchema = z.object({
  analysis: z.object({
    sessionId: z.string(),
    videoId: z.string(),
    videoTitle: z.string(),
    completedAt: z.string(),
    sampleCount: z.number(),
    overallScore: z.number(),
    overallRating: z.enum(["poor", "average", "good", "excellent"]),
    summary: z.string(),
    mismatches: z.array(mismatchSchema).max(6),
  }),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid practice session payload" },
        { status: 400 }
      );
    }

    const baseAnalysis: LivePracticeAnalysis = parsed.data.analysis;
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey || baseAnalysis.mismatches.length === 0) {
      return NextResponse.json({ analysis: baseAnalysis });
    }

    const video = await getVideoById(baseAnalysis.videoId);
    if (!video) {
      return NextResponse.json({ analysis: baseAnalysis });
    }

    const contentParts: Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    > = [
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

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are an encouraging autism therapy coach reviewing webcam practice snapshots vs. therapy lesson frames. Be clear, specific, and supportive.",
          },
          { role: "user", content: contentParts },
        ],
      }),
    });

    if (!res.ok) {
      return NextResponse.json({ analysis: baseAnalysis });
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = json.choices?.[0]?.message?.content;
    if (!raw) {
      return NextResponse.json({ analysis: baseAnalysis });
    }

    const aiData = JSON.parse(raw) as {
      summary?: string;
      items?: Array<{ index?: number; issue?: string; suggestion?: string }>;
    };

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
  } catch {
    return NextResponse.json(
      { error: "Failed to review practice session" },
      { status: 500 }
    );
  }
}
