import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ALLOWED_VIDEO_EXTENSIONS } from "@/shared/constants/therapy";
import type { SubscriptionTier, VideoRecord } from "@/shared/types/domain";
import { titleFromFileName } from "@/shared/utils/format";
import { parseSceneSamplesJson } from "@/shared/validation/schemas";
import { analyzeVideoContent } from "@/server/ai/video-analyzer";
import { getServerEnv } from "@/server/config/env";
import { apiError } from "@/server/http/api-response";
import {
  createVideoRecord,
  listVideos,
  removeUploadedVideoFile,
  saveUploadedVideoFile,
  saveVideoPosterImage,
} from "@/server/storage/videos.store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const publishedOnly = searchParams.get("published") === "true";
    const videos = await listVideos({ publishedOnly });
    return NextResponse.json({ videos });
  } catch (error) {
    console.error("Failed to list videos:", error);
    return apiError("Failed to load videos", 500);
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return apiError("Please attach a valid video file.", 400);
    }

    if (
      !file.type.startsWith("video/") &&
      !ALLOWED_VIDEO_EXTENSIONS.test(file.name)
    ) {
      return apiError("Unsupported video format.", 400);
    }

    const { maxUploadBytes } = getServerEnv();
    if (file.size === 0 || file.size > maxUploadBytes) {
      return apiError(
        `Video file must be between 1 byte and ${Math.round(maxUploadBytes / (1024 * 1024))} MB.`,
        413
      );
    }

    const rawTitle = String(formData.get("title") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const category = String(
      formData.get("category") ?? "Therapy & Coaching"
    ).trim();
    const rawSub = String(formData.get("subscriptionType") ?? "basic").trim();
    const subscriptionType: SubscriptionTier =
      rawSub === "intermediate" || rawSub === "advance" || rawSub === "ultra"
        ? rawSub
        : "basic";
    const targetAge = String(formData.get("targetAge") ?? "").trim() || undefined;
    const therapyGoal =
      String(formData.get("therapyGoal") ?? "").trim() || undefined;
    const duration = Math.max(1, Number(formData.get("duration") ?? 30) || 30);
    const width = Math.max(0, Number(formData.get("width") ?? 1280) || 1280);
    const height = Math.max(0, Number(formData.get("height") ?? 720) || 720);
    const published = String(formData.get("published") ?? "false") === "true";
    const posterDataUrl =
      String(formData.get("posterDataUrl") ?? "").trim() || undefined;

    const sceneSamples = parseSceneSamplesJson(formData.get("sceneSamples"));
    const title = rawTitle || titleFromFileName(file.name) || "Uploaded Video";

    const id = randomUUID().slice(0, 12);
    const mimeType = file.type || "video/mp4";
    const bytes = new Uint8Array(await file.arrayBuffer());
    const storedFileName = await saveUploadedVideoFile(
      id,
      file.name,
      bytes,
      mimeType
    );

    try {
      const { chapters, analysis, faqs } = await analyzeVideoContent({
        title,
        description,
        category,
        subscriptionType,
        targetAge,
        therapyGoal,
        fileName: file.name,
        duration,
        width,
        height,
        sceneSamples,
      });

      const resolvedPosterUrl = await saveVideoPosterImage(
        id,
        posterDataUrl ?? chapters[0]?.thumbnailDataUrl
      );

      const now = new Date().toISOString();
      const record: VideoRecord = {
        id,
        title,
        description,
        category,
        subscriptionType,
        targetAge,
        therapyGoal,
        faqs,
        fileName: file.name,
        mimeType,
        fileSize: file.size,
        duration,
        width,
        height,
        storedFileName,
        posterDataUrl: resolvedPosterUrl,
        status: "ready",
        published,
        createdAt: now,
        updatedAt: now,
        analysis,
        chapters,
        sceneSamples,
      };

      await createVideoRecord(record);
      return NextResponse.json({ video: record }, { status: 201 });
    } catch (innerError) {
      await removeUploadedVideoFile(storedFileName, id).catch(() => undefined);
      throw innerError;
    }
  } catch (error) {
    console.error("Video upload/analysis error:", error);
    const message =
      error instanceof Error && error.message.includes("file size limit")
        ? error.message
        : "Failed to upload and analyze video.";
    const status = message.includes("file size limit") ? 413 : 500;
    return apiError(message, status);
  }
}
