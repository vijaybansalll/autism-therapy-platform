import { NextResponse } from "next/server";
import { z } from "zod";
import { generateAiSupportReply } from "@/lib/ai-support-engine";
import { getVideoById } from "@/lib/video-store";

export const runtime = "nodejs";

const supportRequestSchema = z.object({
  videoId: z.string().min(1),
  message: z.string().min(1).max(2000),
  currentTime: z.number().min(0).default(0),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .max(20)
    .default([]),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = supportRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid AI support request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const video = await getVideoById(parsed.data.videoId);
    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const result = await generateAiSupportReply({
      video,
      message: parsed.data.message,
      currentTime: parsed.data.currentTime,
      history: parsed.data.history,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("AI support error:", error);
    return NextResponse.json(
      { error: "Failed to generate AI support response" },
      { status: 500 }
    );
  }
}
