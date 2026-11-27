import path from "node:path";
import { getServerEnv } from "@/server/config/env";

export function getStorageRoot(): string {
  return getServerEnv().storageDir;
}

export function getUploadsDir(): string {
  return path.join(getStorageRoot(), "uploads");
}

export function getPracticeUploadsDir(): string {
  return path.join(getStorageRoot(), "practice-uploads");
}

export function getIndexFilePath(fileName: string): string {
  return path.join(getStorageRoot(), path.basename(fileName));
}

export function resolveSafeMediaPath(
  baseDir: string,
  storedFileName: string
): string {
  const safeName = path.basename(storedFileName);
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, safeName);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(`${resolvedBase}${path.sep}`)
  ) {
    throw new Error("Invalid media file path");
  }
  return resolvedTarget;
}

export function sanitizeUploadExtension(
  originalName: string,
  fallbackExt: ".mp4" | ".webm"
): string {
  const ext = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, "");
  return (ext || fallbackExt).toLowerCase();
}
