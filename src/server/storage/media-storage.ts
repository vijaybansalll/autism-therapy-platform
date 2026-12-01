import { promises as fs } from "node:fs";
import { isSupabaseConfigured } from "@/server/db/supabase";
import {
  deleteCloudObjects,
  uploadBinaryToCloud,
  uploadPosterDataUrlToCloud,
} from "@/server/storage/cloud-storage";
import {
  resolveSafeMediaPath,
  sanitizeUploadExtension,
} from "@/server/storage/paths";

/**
 * Saves an uploaded binary media asset either to Supabase Storage (cloud mode)
 * or safely inside the local directory (local mode).
 */
export async function saveMediaAsset(options: {
  id: string;
  originalName: string;
  bytes: Uint8Array;
  contentType: string;
  fallbackExt: ".mp4" | ".webm";
  bucket: string;
  localDir: string;
}): Promise<string> {
  const ext = sanitizeUploadExtension(options.originalName, options.fallbackExt);
  const storedFileName = `${options.id}${ext}`;

  if (isSupabaseConfigured()) {
    return uploadBinaryToCloud({
      bucket: options.bucket,
      objectPath: storedFileName,
      bytes: options.bytes,
      contentType: options.contentType,
    });
  }

  await fs.mkdir(options.localDir, { recursive: true });
  const fullPath = resolveSafeMediaPath(options.localDir, storedFileName);
  await fs.writeFile(fullPath, options.bytes);
  return storedFileName;
}

/**
 * Persists a poster thumbnail data URL to cloud storage when configured,
 * or keeps the inline data URL in local mode.
 */
export async function savePosterAsset(options: {
  id: string;
  posterDataUrl: string | undefined;
  bucket: string;
}): Promise<string | undefined> {
  if (!options.posterDataUrl || !isSupabaseConfigured()) {
    return options.posterDataUrl;
  }
  return uploadPosterDataUrlToCloud({
    bucket: options.bucket,
    id: options.id,
    dataUrl: options.posterDataUrl,
  });
}

/**
 * Removes a stored media asset and any associated poster thumbnails from
 * cloud storage and local disk.
 */
export async function removeMediaAsset(options: {
  storedFileName: string;
  id?: string;
  bucket: string;
  localDir: string;
}): Promise<void> {
  if (isSupabaseConfigured()) {
    const paths = [options.storedFileName];
    if (options.id) {
      paths.push(
        `posters/${options.id}.jpg`,
        `posters/${options.id}.png`,
        `posters/${options.id}.webp`
      );
    }
    await deleteCloudObjects({ bucket: options.bucket, objectPaths: paths });
  }

  const filePath = resolveSafeMediaPath(options.localDir, options.storedFileName);
  await fs.unlink(filePath).catch(() => undefined);
}
