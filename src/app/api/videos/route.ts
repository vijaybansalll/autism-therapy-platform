import { randomUUID } from "node:crypto";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ALLOWED_VIDEO_EXTENSIONS } from "@/shared/constants/therapy";
import type {
  SceneSample,
  SubscriptionTier,
  VideoRecord,
} from "@/shared/types/domain";
import { titleFromFileName } from "@/shared/utils/format";
import { parseSceneSamplesJson } from "@/shared/validation/schemas";
import { indexVideoForRag } from "@/server/ai/rag-engine";
import { analyzeVideoContent } from "@/server/ai/video-analyzer";
import { getServerEnv } from "@/server/config/env";
import { isSupabaseConfigured } from "@/server/db/supabase";
import { apiError, parseSafeId, readJsonBody } from "@/server/http/api-response";
import {
  createVideoRecord,
  listVideos,
  removeUploadedVideoFile,
  saveUploadedVideoFile,
  saveVideoPosterImage,
} from "@/server/storage/videos.store";

export const runtime = "nodejs";

const cloudVideoMetadataSchema = z.object({
  id: z.string().trim().min(1),
  storedFileName: z.string().trim().min(1).max(260),
  fileName: z.string().trim().min(1).max(260),
  mimeType: z.string().trim().max(120).optional(),
  fileSize: z.number().finite().positive(),
  title: z.string().trim().optional(),
  description: z.string().trim().optional(),
  category: z.string().trim().optional(),
  subscriptionType: z.string().trim().optional(),
  targetAge: z.string().trim().optional(),
  therapyGoal: z.string().trim().optional(),
  duration: z.number().finite().optional(),
  width: z.number().finite().optional(),
  height: z.number().finite().optional(),
  published: z.boolean().optional(),
  posterDataUrl: z.string().trim().optional(),
  sceneSamples: z
    .array(
      z.object({
        timestamp: z.number().finite().nonnegative(),
        deltaScore: z.number().finite(),
        audioEnergy: z.number().finite().optional(),
        thumbnailDataUrl: z.string().optional(),
      })
    )
    .optional(),
});

function normalizeSubscriptionTier(raw: string | undefined): SubscriptionTier {
  if (raw === "intermediate" || raw === "advance" || raw === "ultra") {
    return raw;
  }
  return "basic";
}

async function analyzeAndPersistVideo(input: {
  id: string;
  storedFileName: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  rawTitle?: string;
  description?: string;
  category?: string;
  subscriptionType?: string;
  targetAge?: string;
  therapyGoal?: string;
  duration?: number;
  width?: number;
  height?: number;
  published?: boolean;
  posterDataUrl?: string;
  sceneSamples: SceneSample[];
}): Promise<VideoRecord> {
  const title =
    input.rawTitle?.trim() ||
    titleFromFileName(input.fileName) ||
    "Uploaded Video";
  const description = input.description?.trim() ?? "";
  const category = input.category?.trim() || "Therapy & Coaching";
  const subscriptionType = normalizeSubscriptionTier(input.subscriptionType);
  const targetAge = input.targetAge?.trim() || undefined;
  const therapyGoal = input.therapyGoal?.trim() || undefined;
  const duration = Math.max(1, Number(input.duration ?? 30) || 30);
  const width = Math.max(0, Number(input.width ?? 1280) || 1280);
  const height = Math.max(0, Number(input.height ?? 720) || 720);
  const published = Boolean(input.published);

  const { chapters, analysis, faqs } = await analyzeVideoContent({
    title,
    description,
    category,
    subscriptionType,
    targetAge,
    therapyGoal,
    fileName: input.fileName,
    duration,
    width,
    height,
    sceneSamples: input.sceneSamples,
  });

  const resolvedPosterUrl = await saveVideoPosterImage(
    input.id,
    input.posterDataUrl || chapters[0]?.thumbnailDataUrl
  );

  const now = new Date().toISOString();
  const record: VideoRecord = {
    id: input.id,
    title,
    description,
    category,
    subscriptionType,
    targetAge,
    therapyGoal,
    faqs,
    fileName: input.fileName,
    mimeType: input.mimeType || "video/mp4",
    fileSize: input.fileSize,
    duration,
    width,
    height,
    storedFileName: input.storedFileName,
    posterDataUrl: resolvedPosterUrl,
    status: "ready",
    published,
    createdAt: now,
    updatedAt: now,
    analysis,
    chapters,
    sceneSamples: input.sceneSamples,
  };

  const created = await createVideoRecord(record);
  await indexVideoForRag(created).catch((err) => {
    console.warn("RAG indexing skipped on upload:", err);
  });
  return created;
}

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
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
      if (!isSupabaseConfigured()) {
        return apiError(
          "Direct cloud upload completion requires Supabase configuration.",
          400
        );
      }

      const bodyResult = await readJsonBody(request);
      if (!bodyResult.ok) return bodyResult.response;

      const parsed = cloudVideoMetadataSchema.safeParse(bodyResult.data);
      if (!parsed.success) {
        return apiError("Invalid video metadata.", 400, parsed.error.flatten());
      }

      const data = parsed.data;
      const id = parseSafeId(data.id);
      const safeStoredName = path.basename(data.storedFileName);
      if (!id || safeStoredName !== data.storedFileName || !safeStoredName.startsWith(`${id}.`)) {
        return apiError("Invalid uploaded video reference.", 400);
      }

      const { maxUploadBytes } = getServerEnv();
      if (data.fileSize > maxUploadBytes) {
        return apiError(
          `Video file must be between 1 byte and ${Math.round(maxUploadBytes / (1024 * 1024))} MB.`,
          413
        );
      }

      try {
        const record = await analyzeAndPersistVideo({
          id,
          storedFileName: safeStoredName,
          fileName: data.fileName,
          mimeType: data.mimeType || "video/mp4",
          fileSize: data.fileSize,
          rawTitle: data.title,
          description: data.description,
          category: data.category,
          subscriptionType: data.subscriptionType,
          targetAge: data.targetAge,
          therapyGoal: data.therapyGoal,
          duration: data.duration,
          width: data.width,
          height: data.height,
          published: data.published,
          posterDataUrl: data.posterDataUrl,
          sceneSamples: data.sceneSamples ?? [],
        });
        return NextResponse.json({ video: record }, { status: 201 });
      } catch (innerError) {
        await removeUploadedVideoFile(safeStoredName, id).catch(() => undefined);
        throw innerError;
      }
    }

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
      const record = await analyzeAndPersistVideo({
        id,
        storedFileName,
        fileName: file.name,
        mimeType,
        fileSize: file.size,
        rawTitle: String(formData.get("title") ?? ""),
        description: String(formData.get("description") ?? ""),
        category: String(formData.get("category") ?? ""),
        subscriptionType: String(formData.get("subscriptionType") ?? ""),
        targetAge: String(formData.get("targetAge") ?? ""),
        therapyGoal: String(formData.get("therapyGoal") ?? ""),
        duration: Number(formData.get("duration") ?? 30),
        width: Number(formData.get("width") ?? 1280),
        height: Number(formData.get("height") ?? 720),
        published: String(formData.get("published") ?? "false") === "true",
        posterDataUrl: String(formData.get("posterDataUrl") ?? "").trim() || undefined,
        sceneSamples: parseSceneSamplesJson(formData.get("sceneSamples")),
      });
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
