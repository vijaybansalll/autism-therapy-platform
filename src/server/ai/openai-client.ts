import { getServerEnv } from "@/server/config/env";

export type OpenAiContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface OpenAiChatMessage {
  role: "system" | "user" | "assistant";
  content: string | OpenAiContentPart[];
}

export async function requestOpenAiJson<T>(options: {
  messages: OpenAiChatMessage[];
  temperature?: number;
  model?: string;
}): Promise<T | null> {
  const env = getServerEnv();
  if (!env.openAiApiKey) return null;

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.openAiApiKey}`,
      },
      body: JSON.stringify({
        model: options.model ?? env.openAiModel,
        temperature: options.temperature ?? 0.3,
        response_format: { type: "json_object" },
        messages: options.messages,
      }),
      signal: AbortSignal.timeout(env.openAiTimeoutMs),
    });

    if (!res.ok) return null;

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;

    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

export async function transcribeAudioWithOpenAi(
  audio: File
): Promise<{
  transcript: string;
  transcribed: boolean;
  reason?: "no-api-key" | "upstream-failed";
}> {
  const env = getServerEnv();
  if (!env.openAiApiKey) {
    return { transcript: "", transcribed: false, reason: "no-api-key" };
  }

  const upstreamForm = new FormData();
  upstreamForm.append("file", audio, audio.name || "voice-input.webm");
  upstreamForm.append("model", "whisper-1");

  try {
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.openAiApiKey}`,
      },
      body: upstreamForm,
      signal: AbortSignal.timeout(env.openAiTimeoutMs),
    });

    if (!res.ok) {
      return { transcript: "", transcribed: false, reason: "upstream-failed" };
    }

    const data = (await res.json()) as { text?: string };
    const transcript = (data.text || "").trim();
    return {
      transcript,
      transcribed: Boolean(transcript),
      ...(transcript ? {} : { reason: "upstream-failed" as const }),
    };
  } catch (error) {
    console.warn("OpenAI audio transcription failed:", error);
    return { transcript: "", transcribed: false, reason: "upstream-failed" };
  }
}
