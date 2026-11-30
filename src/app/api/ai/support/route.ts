import { NextResponse } from "next/server";
import { supportRequestSchema } from "@/shared/validation/schemas";
import { generateAiSupportReply } from "@/server/ai/support-engine";
import { apiError, readJsonBody } from "@/server/http/api-response";
import { getVideoById, listVideosForUI } from "@/server/storage/videos.store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const bodyResult = await readJsonBody(request);
    if (!bodyResult.ok) return bodyResult.response;

    const parsed = supportRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return apiError(
        "Invalid AI support request",
        400,
        parsed.error.flatten()
      );
    }

    const [video, allVideos] = await Promise.all([
      getVideoById(parsed.data.videoId),
      listVideosForUI({ publishedOnly: true }),
    ]);
    if (!video) return apiError("Video not found", 404);

    const result = await generateAiSupportReply({
      video,
      allVideos,
      message: parsed.data.message,
      images: parsed.data.images,
      currentTime: parsed.data.currentTime,
      history: parsed.data.history,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("AI support error:", error);
    return apiError("Failed to generate AI support response", 500);
  }
}
