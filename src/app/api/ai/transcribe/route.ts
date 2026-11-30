import { NextResponse } from "next/server";
import {
  isGeminiConfigured,
  transcribeAudioWithGemini,
} from "@/server/ai/gemini-client";
import { transcribeAudioWithOpenAi } from "@/server/ai/openai-client";
import { getServerEnv } from "@/server/config/env";
import { apiError } from "@/server/http/api-response";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const audio = formData.get("audio");

    if (!(audio instanceof File) || audio.size === 0) {
      return apiError("No audio clip received.", 400);
    }

    const { maxAudioBytes } = getServerEnv();
    if (audio.size > maxAudioBytes) {
      return apiError("Audio clip exceeds maximum allowed size.", 413);
    }

    if (isGeminiConfigured()) {
      const geminiResult = await transcribeAudioWithGemini(audio);
      if (geminiResult.transcribed) {
        return NextResponse.json(geminiResult);
      }
      const { openAiApiKey } = getServerEnv();
      if (!openAiApiKey) {
        return NextResponse.json(geminiResult);
      }
    }

    const result = await transcribeAudioWithOpenAi(audio);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Audio transcription error:", error);
    return NextResponse.json(
      { transcript: "", transcribed: false, reason: "error" },
      { status: 500 }
    );
  }
}
