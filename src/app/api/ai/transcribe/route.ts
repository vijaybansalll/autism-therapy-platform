import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const audio = formData.get("audio");

    if (!(audio instanceof File) || audio.size === 0) {
      return NextResponse.json(
        { error: "No audio clip received." },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json({
        transcript: "",
        transcribed: false,
        reason: "no-api-key",
      });
    }

    const upstreamForm = new FormData();
    upstreamForm.append("file", audio, audio.name || "voice-input.webm");
    upstreamForm.append("model", "whisper-1");

    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: upstreamForm,
    });

    if (!res.ok) {
      return NextResponse.json({
        transcript: "",
        transcribed: false,
        reason: "upstream-failed",
      });
    }

    const data = (await res.json()) as { text?: string };
    return NextResponse.json({
      transcript: (data.text || "").trim(),
      transcribed: Boolean(data.text?.trim()),
    });
  } catch (error) {
    console.error("Audio transcription error:", error);
    return NextResponse.json(
      { transcript: "", transcribed: false, reason: "error" },
      { status: 500 }
    );
  }
}
