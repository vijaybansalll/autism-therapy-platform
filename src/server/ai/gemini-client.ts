import { GoogleGenAI } from "@google/genai";
import { getServerEnv } from "@/server/config/env";

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(getServerEnv().googleApiKey);
}

export function getGeminiClient(): GoogleGenAI | null {
  const { googleApiKey } = getServerEnv();
  if (!googleApiKey) return null;

  if (cachedClient && cachedApiKey === googleApiKey) {
    return cachedClient;
  }

  // Use v1beta so Interactions API supports multimodal image/audio inputs alongside embeddings
  cachedClient = new GoogleGenAI({
    apiKey: googleApiKey,
    apiVersion: "v1beta",
  });
  cachedApiKey = googleApiKey;
  return cachedClient;
}

export function resetGeminiClientCache(): void {
  cachedClient = null;
  cachedApiKey = null;
}

export type GeminiInlineContent =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mime_type: string };

export function parseDataUrlToInlineImage(
  dataUrl: string
): { type: "image"; data: string; mime_type: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return {
    type: "image",
    mime_type: match[1],
    data: match[2],
  };
}

export async function embedTextWithGemini(
  text: string,
  options: {
    mode: "query" | "document";
    title?: string;
    dimensions?: number;
  }
): Promise<number[] | null> {
  const client = getGeminiClient();
  if (!client) return null;

  const { geminiEmbeddingModel, geminiTimeoutMs } = getServerEnv();
  const cleanText = text.trim();
  if (!cleanText) return null;

  const formatted =
    options.mode === "query"
      ? `task: question answering | query: ${cleanText}`
      : `title: ${options.title?.trim() || "none"} | text: ${cleanText}`;

  try {
    const response = await client.models.embedContent({
      model: geminiEmbeddingModel,
      contents: formatted,
      config: {
        outputDimensionality: options.dimensions ?? 768,
        httpOptions: {
          timeout: geminiTimeoutMs,
        },
      },
    });

    const values = response.embeddings?.[0]?.values;
    if (!Array.isArray(values) || values.length === 0) return null;
    return values;
  } catch (error) {
    console.warn("Gemini embedContent fallback triggered:", error);
    return null;
  }
}

export async function requestGeminiJson<T>(options: {
  systemInstruction: string;
  input: string | GeminiInlineContent[];
  schema: Record<string, unknown>;
  model?: string;
  temperature?: number;
}): Promise<T | null> {
  const client = getGeminiClient();
  if (!client) return null;

  const { geminiModel, geminiTimeoutMs } = getServerEnv();

  try {
    const interaction = await client.interactions.create(
      {
        model: options.model ?? geminiModel,
        system_instruction: options.systemInstruction,
        input: options.input,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: options.schema,
        },
      },
      {
        timeout: geminiTimeoutMs,
      }
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) return null;

    const cleanJson = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    return JSON.parse(cleanJson) as T;
  } catch (error) {
    console.warn("Gemini interactions JSON request fallback triggered:", error);
    return null;
  }
}

export async function transcribeAudioWithGemini(audio: File): Promise<{
  transcript: string;
  transcribed: boolean;
  reason?: "no-api-key" | "upstream-failed";
}> {
  const client = getGeminiClient();
  if (!client) {
    return { transcript: "", transcribed: false, reason: "no-api-key" };
  }

  const { geminiTranscribeModel, geminiTimeoutMs } = getServerEnv();

  try {
    const bytes = Buffer.from(await audio.arrayBuffer());
    const base64Audio = bytes.toString("base64");
    const mimeType = audio.type?.split(";")[0]?.trim() || "audio/webm";

    const interaction = await client.interactions.create(
      {
        model: geminiTranscribeModel,
        store: false,
        input: [
          {
            type: "audio",
            data: base64Audio,
            mime_type: mimeType,
          },
        ],
      },
      {
        timeout: geminiTimeoutMs,
      }
    );

    const transcript = (interaction.output_text || "").trim();
    return {
      transcript,
      transcribed: Boolean(transcript),
      ...(transcript ? {} : { reason: "upstream-failed" }),
    };
  } catch (error) {
    console.warn("Gemini audio transcription failed:", error);
    return { transcript: "", transcribed: false, reason: "upstream-failed" };
  }
}
