import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { PracticeSubmission } from "@/shared/types/domain";
import { parseSceneSamplesJson } from "@/shared/validation/schemas";
import { getServerEnv } from "@/server/config/env";
import { apiError, parseSafeId } from "@/server/http/api-response";
import { comparePracticeWithLesson } from "@/server/services/practice-comparator";
import {
  createPracticeSubmission,
  listPracticeSubmissions,
  removePracticeVideoFile,
  savePracticePosterImage,
  savePracticeVideoFile,
} from "@/server/storage/practice.store";
import { getVideoById } from "@/server/storage/videos.store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawVideoId = searchParams.get("videoId");
    const videoId = rawVideoId ? parseSafeId(rawVideoId) ?? undefined : undefined;
    const submissions = await listPracticeSubmissions({ videoId });
    return NextResponse.json({ submissions });
  } catch (error) {
    console.error("Failed to list practice submissions:", error);
    return apiError("Failed to load practice submissions", 500);
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const rawVideoId = String(formData.get("videoId") ?? "").trim();
    const videoId = parseSafeId(rawVideoId);
    const learnerName =
      String(formData.get("learnerName") ?? "").trim() || "Child Learner";
    const notes = String(formData.get("notes") ?? "").trim();
    const duration = Math.max(1, Number(formData.get("duration") ?? 10) || 10);
    const posterDataUrl =
      String(formData.get("posterDataUrl") ?? "").trim() || undefined;

    if (!(file instanceof File)) {
      return apiError("Please record or attach a practice video.", 400);
    }

    const { maxUploadBytes } = getServerEnv();
    if (file.size === 0 || file.size > maxUploadBytes) {
      return apiError("Practice video size is out of allowed limits.", 413);
    }

    if (!videoId) {
      return apiError("Invalid therapy lesson identifier.", 400);
    }

    const lesson = await getVideoById(videoId);
    if (!lesson) {
      return apiError("Selected therapy lesson was not found.", 404);
    }

    const practiceSamples = parseSceneSamplesJson(formData.get("sceneSamples"));

    const id = `pr-${randomUUID().slice(0, 10)}`;
    const mimeType = file.type || "video/webm";
    const bytes = new Uint8Array(await file.arrayBuffer());
    const storedFileName = await savePracticeVideoFile(
      id,
      file.name,
      bytes,
      mimeType
    );

    try {
      const comparison = comparePracticeWithLesson({
        lesson,
        practiceDuration: duration,
        practiceSamples,
      });

      const resolvedPosterUrl = await savePracticePosterImage(
        id,
        posterDataUrl
      );

      const now = new Date().toISOString();
      const submission: PracticeSubmission = {
        id,
        videoId: lesson.id,
        videoTitle: lesson.title,
        learnerName,
        notes,
        fileName: file.name,
        mimeType,
        fileSize: file.size,
        duration,
        storedFileName,
        posterDataUrl: resolvedPosterUrl,
        overallRating: comparison.overallRating,
        overallScore: comparison.overallScore,
        chapterRatings: comparison.chapterRatings,
        reviewedByAdmin: false,
        createdAt: now,
        updatedAt: now,
      };

      await createPracticeSubmission(submission);
      return NextResponse.json({ submission }, { status: 201 });
    } catch (innerError) {
      await removePracticeVideoFile(storedFileName, id).catch(() => undefined);
      throw innerError;
    }
  } catch (error) {
    console.error("Practice upload/comparison failed:", error);
    const message =
      error instanceof Error && error.message.includes("file size limit")
        ? error.message
        : "Failed to save and compare practice video.";
    const status = message.includes("file size limit") ? 413 : 500;
    return apiError(message, status);
  }
}
