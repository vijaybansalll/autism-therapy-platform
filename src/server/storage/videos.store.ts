import { promises as fs } from "node:fs";
import path from "node:path";
import type { VideoRecord } from "@/shared/types/domain";
import { JsonFileStore } from "@/server/storage/json-store";
import {
  getIndexFilePath,
  getUploadsDir,
  resolveSafeMediaPath,
  sanitizeUploadExtension,
} from "@/server/storage/paths";

interface VideosIndex {
  videos: VideoRecord[];
}

const videoIndexStore = new JsonFileStore<VideosIndex>({
  getFilePath: () => getIndexFilePath("videos.json"),
  createDefault: () => ({ videos: [] }),
  normalize: (raw) => {
    const obj = raw as { videos?: unknown };
    return {
      videos: Array.isArray(obj?.videos) ? (obj.videos as VideoRecord[]) : [],
    };
  },
});

export async function listVideos(options?: {
  publishedOnly?: boolean;
}): Promise<VideoRecord[]> {
  const { videos } = await videoIndexStore.read();
  const now = Date.now();
  const hasDueScheduled = videos.some(
    (v) =>
      !v.published &&
      v.scheduledPublishAt &&
      new Date(v.scheduledPublishAt).getTime() <= now
  );

  let currentVideos = videos;
  if (hasDueScheduled) {
    const updated = await videoIndexStore.update((state) => {
      const ts = Date.now();
      return {
        videos: state.videos.map((v) => {
          if (
            !v.published &&
            v.scheduledPublishAt &&
            new Date(v.scheduledPublishAt).getTime() <= ts
          ) {
            return {
              ...v,
              published: true,
              scheduledPublishAt: undefined,
              updatedAt: new Date(ts).toISOString(),
            };
          }
          return v;
        }),
      };
    });
    currentVideos = updated.videos;
  }

  const filtered = options?.publishedOnly
    ? currentVideos.filter((v) => v.published)
    : currentVideos;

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
  const { videos } = await videoIndexStore.read();
  return videos.find((v) => v.id === id) ?? null;
}

export async function saveUploadedVideoFile(
  id: string,
  originalName: string,
  bytes: Uint8Array
): Promise<string> {
  const uploadsDir = getUploadsDir();
  await fs.mkdir(uploadsDir, { recursive: true });
  const ext = sanitizeUploadExtension(originalName, ".mp4");
  const storedFileName = `${id}${ext}`;
  const fullPath = path.join(uploadsDir, storedFileName);
  await fs.writeFile(fullPath, bytes);
  return storedFileName;
}

export function resolveVideoFilePath(storedFileName: string): string {
  return resolveSafeMediaPath(getUploadsDir(), storedFileName);
}

export async function createVideoRecord(record: VideoRecord): Promise<VideoRecord> {
  await videoIndexStore.update((state) => ({
    videos: [record, ...state.videos],
  }));
  return record;
}

export async function updateVideoRecord(
  id: string,
  updater: (current: VideoRecord) => VideoRecord
): Promise<VideoRecord | null> {
  let updatedRecord: VideoRecord | null = null;
  await videoIndexStore.update((state) => {
    const idx = state.videos.findIndex((v) => v.id === id);
    if (idx === -1) return state;
    updatedRecord = updater(state.videos[idx]);
    const next = [...state.videos];
    next[idx] = updatedRecord;
    return { videos: next };
  });
  return updatedRecord;
}

export async function deleteVideoRecord(id: string): Promise<boolean> {
  let targetFile: string | null = null;
  await videoIndexStore.update((state) => {
    const target = state.videos.find((v) => v.id === id);
    if (!target) return state;
    targetFile = target.storedFileName;
    return { videos: state.videos.filter((v) => v.id !== id) };
  });

  if (!targetFile) return false;
  const filePath = resolveVideoFilePath(targetFile);
  await fs.unlink(filePath).catch(() => undefined);
  return true;
}

export function resetVideosStoreCache(): void {
  videoIndexStore.invalidateCache();
}
