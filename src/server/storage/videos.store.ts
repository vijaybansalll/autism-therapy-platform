import { promises as fs } from "node:fs";
import path from "node:path";
import type { VideoRecord } from "@/shared/types/domain";
import {
  fromVideoRow,
  toVideoRow,
  type VideoRow,
} from "@/server/db/mappers";
import {
  getSupabaseServerClient,
  isSupabaseConfigured,
} from "@/server/db/supabase";
import {
  deleteCloudObjects,
  uploadBinaryToCloud,
  uploadPosterDataUrlToCloud,
  VIDEOS_BUCKET,
} from "@/server/storage/cloud-storage";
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

async function listVideosFromSupabase(options?: {
  publishedOnly?: boolean;
}): Promise<VideoRecord[]> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("videos")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Supabase listVideos failed: ${error.message}`);
  }

  let videos = ((data ?? []) as VideoRow[]).map(fromVideoRow);
  const now = Date.now();
  const dueVideos = videos.filter(
    (v) =>
      !v.published &&
      v.scheduledPublishAt &&
      new Date(v.scheduledPublishAt).getTime() <= now
  );

  if (dueVideos.length > 0) {
    const nowIso = new Date(now).toISOString();
    const dueIds = dueVideos.map((v) => v.id);
    const { error: publishError } = await supabase
      .from("videos")
      .update({
        published: true,
        scheduled_publish_at: null,
        updated_at: nowIso,
      })
      .in("id", dueIds);

    if (publishError) {
      throw new Error(
        `Supabase scheduled publish update failed: ${publishError.message}`
      );
    }

    const dueSet = new Set(dueIds);
    videos = videos.map((v) =>
      dueSet.has(v.id)
        ? {
            ...v,
            published: true,
            scheduledPublishAt: undefined,
            updatedAt: nowIso,
          }
        : v
    );
  }

  return options?.publishedOnly ? videos.filter((v) => v.published) : videos;
}

export async function listVideos(options?: {
  publishedOnly?: boolean;
}): Promise<VideoRecord[]> {
  if (isSupabaseConfigured()) {
    return listVideosFromSupabase(options);
  }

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
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("videos")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      throw new Error(`Supabase getVideoById failed: ${error.message}`);
    }
    return data ? fromVideoRow(data as VideoRow) : null;
  }

  const { videos } = await videoIndexStore.read();
  return videos.find((v) => v.id === id) ?? null;
}

export async function saveUploadedVideoFile(
  id: string,
  originalName: string,
  bytes: Uint8Array,
  contentType = "video/mp4"
): Promise<string> {
  const ext = sanitizeUploadExtension(originalName, ".mp4");
  const storedFileName = `${id}${ext}`;

  if (isSupabaseConfigured()) {
    return uploadBinaryToCloud({
      bucket: VIDEOS_BUCKET,
      objectPath: storedFileName,
      bytes,
      contentType,
    });
  }

  const uploadsDir = getUploadsDir();
  await fs.mkdir(uploadsDir, { recursive: true });
  const fullPath = path.join(uploadsDir, storedFileName);
  await fs.writeFile(fullPath, bytes);
  return storedFileName;
}

export async function saveVideoPosterImage(
  id: string,
  posterDataUrl: string | undefined
): Promise<string | undefined> {
  if (!posterDataUrl || !isSupabaseConfigured()) {
    return posterDataUrl;
  }
  return uploadPosterDataUrlToCloud({
    bucket: VIDEOS_BUCKET,
    id,
    dataUrl: posterDataUrl,
  });
}

export async function removeUploadedVideoFile(
  storedFileName: string,
  id?: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    const paths = [storedFileName];
    if (id) {
      paths.push(
        `posters/${id}.jpg`,
        `posters/${id}.png`,
        `posters/${id}.webp`
      );
    }
    await deleteCloudObjects({ bucket: VIDEOS_BUCKET, objectPaths: paths });
  }

  const filePath = resolveVideoFilePath(storedFileName);
  await fs.unlink(filePath).catch(() => undefined);
}

export function resolveVideoFilePath(storedFileName: string): string {
  return resolveSafeMediaPath(getUploadsDir(), storedFileName);
}

export async function createVideoRecord(
  record: VideoRecord
): Promise<VideoRecord> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("videos")
      .insert(toVideoRow(record))
      .select("*")
      .single();

    if (error) {
      throw new Error(`Supabase createVideoRecord failed: ${error.message}`);
    }
    return fromVideoRow(data as VideoRow);
  }

  await videoIndexStore.update((state) => ({
    videos: [record, ...state.videos],
  }));
  return record;
}

export async function updateVideoRecord(
  id: string,
  updater: (current: VideoRecord) => VideoRecord
): Promise<VideoRecord | null> {
  if (isSupabaseConfigured()) {
    const existing = await getVideoById(id);
    if (!existing) return null;

    const next = updater(existing);
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("videos")
      .update(toVideoRow(next))
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) {
      throw new Error(`Supabase updateVideoRecord failed: ${error.message}`);
    }
    return data ? fromVideoRow(data as VideoRow) : null;
  }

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

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("videos")
      .delete()
      .eq("id", id)
      .select("stored_file_name")
      .maybeSingle();

    if (error) {
      throw new Error(`Supabase deleteVideoRecord failed: ${error.message}`);
    }
    targetFile =
      (data as { stored_file_name?: string } | null)?.stored_file_name ?? null;
  } else {
    await videoIndexStore.update((state) => {
      const target = state.videos.find((v) => v.id === id);
      if (!target) return state;
      targetFile = target.storedFileName;
      return { videos: state.videos.filter((v) => v.id !== id) };
    });
  }

  if (!targetFile) return false;
  await removeUploadedVideoFile(targetFile, id);
  return true;
}

export function resetVideosStoreCache(): void {
  videoIndexStore.invalidateCache();
}
