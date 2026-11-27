import path from "node:path";

const DEFAULT_MAX_UPLOAD_MB = 500;
const DEFAULT_MAX_AUDIO_MB = 25;
const DEFAULT_OPENAI_TIMEOUT_MS = 20_000;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export interface ServerEnv {
  openAiApiKey: string | undefined;
  openAiModel: string;
  openAiTimeoutMs: number;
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

  return {
    openAiApiKey: process.env.OPENAI_API_KEY?.trim() || undefined,
    openAiModel: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    openAiTimeoutMs: parsePositiveInt(
      process.env.OPENAI_TIMEOUT_MS,
      DEFAULT_OPENAI_TIMEOUT_MS
    ),
    storageDir,
    maxUploadBytes: maxUploadMb * 1024 * 1024,
    maxAudioBytes: DEFAULT_MAX_AUDIO_MB * 1024 * 1024,
  };
}
