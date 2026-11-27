import { apiError, parseSafeId } from "@/server/http/api-response";
import { streamMediaFile } from "@/server/http/media-stream";
import {
  getPracticeSubmissionById,
  resolvePracticeFilePath,
} from "@/server/storage/practice.store";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid submission ID", 400);

    const submission = await getPracticeSubmissionById(id);
    if (!submission) return apiError("Practice video not found", 404);

    return await streamMediaFile({
      request,
      filePath: resolvePracticeFilePath(submission.storedFileName),
      contentType: submission.mimeType || "video/webm",
    });
  } catch (error) {
    console.error("Practice stream error:", error);
    return apiError("Failed to stream practice video", 500);
  }
}
