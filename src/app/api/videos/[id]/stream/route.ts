import { isSupabaseConfigured } from "@/server/db/supabase";
import { apiError, parseSafeId } from "@/server/http/api-response";
import { streamMediaFile } from "@/server/http/media-stream";
import {
  streamFromCloudStorage,
  VIDEOS_BUCKET,
} from "@/server/storage/cloud-storage";
import { getVideoById, resolveVideoFilePath } from "@/server/storage/videos.store";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid video ID", 400);

    const video = await getVideoById(id);
    if (!video) return apiError("Video not found", 404);

    if (isSupabaseConfigured()) {
      const cloudResponse = await streamFromCloudStorage({
        request,
        bucket: VIDEOS_BUCKET,
        objectPath: video.storedFileName,
        fallbackContentType: video.mimeType || "video/mp4",
        cacheControl: "private, max-age=3600",
      });
      if (cloudResponse) return cloudResponse;
    }

    return await streamMediaFile({
      request,
      filePath: resolveVideoFilePath(video.storedFileName),
      contentType: video.mimeType || "video/mp4",
      cacheControl: "private, max-age=3600",
    });
  } catch (error) {
    console.error("Streaming error:", error);
    return apiError("Failed to stream video", 500);
  }
}
