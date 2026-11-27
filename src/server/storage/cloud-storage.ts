import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/server/db/supabase";

export const VIDEOS_BUCKET = "videos";
export const PRACTICE_BUCKET = "practice-uploads";

const verifiedBuckets = new Set<string>();

export function resetCloudStorageCache(): void {
  verifiedBuckets.clear();
}

export async function ensureStorageBucket(bucket: string): Promise<void> {
  if (verifiedBuckets.has(bucket)) return;

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase.storage.getBucket(bucket);
  if (!error && data) {
    verifiedBuckets.add(bucket);
    return;
  }

  const { error: createError } = await supabase.storage.createBucket(bucket, {
    public: true,
  });

  if (
    createError &&
    !createError.message.toLowerCase().includes("already exists")
  ) {
    throw new Error(
      `Failed to prepare Supabase Storage bucket "${bucket}": ${createError.message}`
    );
  }

  verifiedBuckets.add(bucket);
}

export async function uploadBinaryToCloud(options: {
  bucket: string;
  objectPath: string;
  bytes: Uint8Array;
  contentType: string;
}): Promise<string> {
  const { bucket, objectPath, bytes, contentType } = options;
  await ensureStorageBucket(bucket);

  const supabase = getSupabaseServerClient();
  const { error } = await supabase.storage
    .from(bucket)
    .upload(objectPath, bytes, {
      contentType,
      upsert: true,
    });

  if (error) {
    const msg = error.message || "Unknown storage error";
    const lower = msg.toLowerCase();
    if (lower.includes("maximum allowed size") || lower.includes("payload too large")) {
      throw new Error(
        `Video exceeds Supabase Storage's file size limit (${msg}). Compress the file under 50 MB or raise the limit in Supabase Storage Settings.`
      );
    }
    throw new Error(
      `Supabase Storage upload failed (${bucket}/${objectPath}): ${msg}`
    );
  }

  return objectPath;
}

export async function createSignedCloudUploadUrl(options: {
  bucket: string;
  objectPath: string;
}): Promise<{ signedUrl: string; token: string; path: string }> {
  const { bucket, objectPath } = options;
  await ensureStorageBucket(bucket);

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUploadUrl(objectPath, { upsert: true });

  if (error || !data?.signedUrl || !data?.token) {
    throw new Error(
      `Failed to create signed upload URL (${bucket}/${objectPath}): ${
        error?.message || "Missing signed URL"
      }`
    );
  }

  return {
    signedUrl: data.signedUrl,
    token: data.token,
    path: data.path || objectPath,
  };
}

const IMAGE_DATA_URL_RE = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/;

function extensionForImageMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("png")) return ".png";
  if (lower.includes("webp")) return ".webp";
  return ".jpg";
}

export async function uploadPosterDataUrlToCloud(options: {
  bucket: string;
  id: string;
  dataUrl: string | undefined;
}): Promise<string | undefined> {
  const { bucket, id, dataUrl } = options;
  if (!dataUrl) return undefined;

  const match = IMAGE_DATA_URL_RE.exec(dataUrl.trim());
  if (!match) return dataUrl;

  const mimeType = match[1];
  const base64Body = match[2];
  const bytes = new Uint8Array(Buffer.from(base64Body, "base64"));
  const objectPath = `posters/${id}${extensionForImageMime(mimeType)}`;

  try {
    await uploadBinaryToCloud({
      bucket,
      objectPath,
      bytes,
      contentType: mimeType,
    });
    const supabase = getSupabaseServerClient();
    const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
    return data.publicUrl || dataUrl;
  } catch (err) {
    console.warn("Poster cloud upload failed, keeping inline data URL:", err);
    return dataUrl;
  }
}

export async function deleteCloudObjects(options: {
  bucket: string;
  objectPaths: string[];
}): Promise<void> {
  const paths = options.objectPaths.filter(Boolean);
  if (paths.length === 0) return;

  const supabase = getSupabaseServerClient();
  await supabase.storage
    .from(options.bucket)
    .remove(paths)
    .catch(() => undefined);
}

export async function streamFromCloudStorage(options: {
  request: Request;
  bucket: string;
  objectPath: string;
  fallbackContentType: string;
  cacheControl?: string;
}): Promise<NextResponse | null> {
  const { request, bucket, objectPath, fallbackContentType, cacheControl } =
    options;

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(objectPath, 3600);

  if (error || !data?.signedUrl) {
    return null;
  }

  const range = request.headers.get("range");
  const upstream = await fetch(data.signedUrl, {
    headers: range ? { Range: range } : undefined,
    signal: request.signal,
  });

  if (upstream.status === 404 || upstream.status === 400) {
    return null;
  }

  if (upstream.status === 416) {
    const contentRange = upstream.headers.get("content-range");
    return new NextResponse(null, {
      status: 416,
      headers: contentRange ? { "Content-Range": contentRange } : undefined,
    });
  }

  if (!upstream.ok && upstream.status !== 206) {
    return null;
  }

  const headers = new Headers();
  headers.set(
    "Content-Type",
    upstream.headers.get("content-type") || fallbackContentType
  );
  headers.set("Accept-Ranges", "bytes");

  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers.set("Content-Length", contentLength);

  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers.set("Content-Range", contentRange);

  if (cacheControl) {
    headers.set("Cache-Control", cacheControl);
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers,
  });
}
