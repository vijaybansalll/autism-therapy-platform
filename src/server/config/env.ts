import path from "node:path";

const DEFAULT_MAX_UPLOAD_MB = 500;
const DEFAULT_MAX_AUDIO_MB = 25;
const DEFAULT_OPENAI_TIMEOUT_MS = 20_000;
const DEFAULT_GEMINI_TIMEOUT_MS = 30_000;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export interface ServerEnv {
  googleApiKey: string | undefined;
  geminiModel: string;
  geminiEmbeddingModel: string;
  geminiTranscribeModel: string;
  geminiTimeoutMs: number;
  openAiApiKey: string | undefined;
  openAiModel: string;
  openAiTimeoutMs: number;
  supabaseUrl: string | undefined;
  supabasePublishableKey: string | undefined;
  supabaseServiceRoleKey: string | undefined;
  storageDir: string;
  maxUploadBytes: number;
  maxAudioBytes: number;
}

export function getServerEnv(): ServerEnv {
  const storageOverride = process.env.STORAGE_DIR?.trim();
  const storageDir = storageOverride
    ? path.resolve(storageOverride)
    : path.join(process.cwd(), "storage");

  const maxUploadMb = parsePositiveInt(
    process.env.MAX_UPLOAD_MB,
    DEFAULT_MAX_UPLOAD_MB
  );

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    undefined;

  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    undefined;

  const supabaseServiceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined;

  const googleApiKey =
    process.env.GOOGLE_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    undefined;

  return {
    googleApiKey,
    geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    geminiEmbeddingModel:
      process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-2",
    geminiTranscribeModel:
      process.env.GEMINI_TRANSCRIBE_MODEL?.trim() || "gemini-3.5-transcribe",
    geminiTimeoutMs: parsePositiveInt(
      process.env.GEMINI_TIMEOUT_MS,
      DEFAULT_GEMINI_TIMEOUT_MS
    ),
    openAiApiKey: process.env.OPENAI_API_KEY?.trim() || undefined,
    openAiModel: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    openAiTimeoutMs: parsePositiveInt(
      process.env.OPENAI_TIMEOUT_MS,
      DEFAULT_OPENAI_TIMEOUT_MS
    ),
    supabaseUrl,
    supabasePublishableKey,
    supabaseServiceRoleKey,
    storageDir,
    maxUploadBytes: maxUploadMb * 1024 * 1024,
    maxAudioBytes: DEFAULT_MAX_AUDIO_MB * 1024 * 1024,
  };
}
