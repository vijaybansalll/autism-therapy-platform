import { promises as fs } from "node:fs";
import path from "node:path";
import type { VideoRecord } from "./types";

const STORAGE_ROOT = path.join(process.cwd(), "storage");
const UPLOADS_DIR = path.join(STORAGE_ROOT, "uploads");
const INDEX_FILE = path.join(STORAGE_ROOT, "videos.json");

let cachedVideos: VideoRecord[] | null = null;

async function ensureStorage(): Promise<void> {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  try {
    await fs.access(INDEX_FILE);
  } catch {
    await fs.writeFile(INDEX_FILE, JSON.stringify({ videos: [] }, null, 2), "utf8");
  }
}

async function readIndex(): Promise<VideoRecord[]> {
  if (cachedVideos) return cachedVideos;
  await ensureStorage();
  try {
    const raw = await fs.readFile(INDEX_FILE, "utf8");
    const parsed = JSON.parse(raw) as { videos?: VideoRecord[] };
    cachedVideos = Array.isArray(parsed.videos) ? parsed.videos : [];
    return cachedVideos;
  } catch {
    cachedVideos = [];
    return cachedVideos;
  }
}

async function writeIndex(videos: VideoRecord[]): Promise<void> {
  await ensureStorage();
  const tempFile = `${INDEX_FILE}.${Date.now()}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify({ videos }, null, 2), "utf8");
  await fs.rename(tempFile, INDEX_FILE);
  cachedVideos = videos;
}

export async function listVideos(options?: { publishedOnly?: boolean }): Promise<VideoRecord[]> {
  const videos = await readIndex();
  const now = Date.now();
  let changed = false;

  const normalized = videos.map((v) => {
    if (
      !v.published &&
      v.scheduledPublishAt &&
      new Date(v.scheduledPublishAt).getTime() <= now
    ) {
      changed = true;
      return {
        ...v,
        published: true,
        scheduledPublishAt: undefined,
        updatedAt: new Date(now).toISOString(),
      };
    }
    return v;
  });

  if (changed) {
    await writeIndex(normalized);
  }

  const filtered = options?.publishedOnly
    ? normalized.filter((v) => v.published)
    : normalized;
  return [...filtered].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * Strips heavy frame-telemetry base64 payloads not needed for UI rendering,
 * keeping SSR/RSC navigation payloads small and fast.
 */
export async function listVideosForUI(options?: {
  publishedOnly?: boolean;
}): Promise<VideoRecord[]> {
  const videos = await listVideos(options);
  return videos.map((v) => ({
    ...v,
    sceneSamples: [],
    chapters: v.chapters.map((c) => ({
      ...c,
      thumbnailDataUrl: undefined,
    })),
  }));
}

export async function getVideoById(id: string): Promise<VideoRecord | null> {
  const videos = await readIndex();
  return videos.find((v) => v.id === id) ?? null;
}

export async function saveUploadedVideoFile(
  id: string,
  originalName: string,
  bytes: Uint8Array
): Promise<string> {
  await ensureStorage();
  const ext = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, "") || ".mp4";
  const storedFileName = `${id}${ext.toLowerCase()}`;
  const fullPath = path.join(UPLOADS_DIR, storedFileName);
  await fs.writeFile(fullPath, bytes);
  return storedFileName;
}

export function resolveVideoFilePath(storedFileName: string): string {
  const safeName = path.basename(storedFileName);
  return path.join(UPLOADS_DIR, safeName);
}

export async function createVideoRecord(record: VideoRecord): Promise<VideoRecord> {
  const videos = [...(await readIndex())];
  videos.unshift(record);
  await writeIndex(videos);
  return record;
}

export async function updateVideoRecord(
  id: string,
  updater: (current: VideoRecord) => VideoRecord
): Promise<VideoRecord | null> {
  const videos = [...(await readIndex())];
  const index = videos.findIndex((v) => v.id === id);
  if (index === -1) return null;
  const updated = updater(videos[index]);
  videos[index] = updated;
  await writeIndex(videos);
  return updated;
}

export async function deleteVideoRecord(id: string): Promise<boolean> {
  const videos = await readIndex();
  const target = videos.find((v) => v.id === id);
  if (!target) return false;
  const next = videos.filter((v) => v.id !== id);
  await writeIndex(next);

  const filePath = resolveVideoFilePath(target.storedFileName);
  await fs.unlink(filePath).catch(() => undefined);
  return true;
}
