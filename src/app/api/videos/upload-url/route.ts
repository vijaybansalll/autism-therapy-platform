import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ALLOWED_VIDEO_EXTENSIONS } from "@/shared/constants/therapy";
import { getServerEnv } from "@/server/config/env";
import { isSupabaseConfigured } from "@/server/db/supabase";
import { apiError, readJsonBody } from "@/server/http/api-response";
import {
  createSignedCloudUploadUrl,
  VIDEOS_BUCKET,
} from "@/server/storage/cloud-storage";
import { sanitizeUploadExtension } from "@/server/storage/paths";

export const runtime = "nodejs";

const uploadUrlRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(260),
  contentType: z.string().trim().max(120).optional(),
  fileSize: z.number().finite().positive(),
});

export async function POST(request: Request) {
  try {
    const bodyResult = await readJsonBody(request);
    if (!bodyResult.ok) return bodyResult.response;

    const parsed = uploadUrlRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return apiError("Invalid upload metadata.", 400, parsed.error.flatten());
    }

    const { fileName, contentType, fileSize } = parsed.data;
    const isVideoMime = Boolean(contentType?.startsWith("video/"));
    if (!isVideoMime && !ALLOWED_VIDEO_EXTENSIONS.test(fileName)) {
      return apiError("Unsupported video format.", 400);
    }

    const { maxUploadBytes } = getServerEnv();
    if (fileSize > maxUploadBytes) {
      return apiError(
        `Video file must be between 1 byte and ${Math.round(maxUploadBytes / (1024 * 1024))} MB.`,
        413
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json({ cloudUpload: false });
    }

    const id = randomUUID().slice(0, 12);
    const ext = sanitizeUploadExtension(fileName, ".mp4");
    const storedFileName = `${id}${ext}`;

    const signed = await createSignedCloudUploadUrl({
      bucket: VIDEOS_BUCKET,
      objectPath: storedFileName,
    });

    return NextResponse.json({
      cloudUpload: true,
      id,
      storedFileName,
      signedUrl: signed.signedUrl,
      token: signed.token,
    });
  } catch (error) {
    console.error("Failed to create video upload URL:", error);
    return apiError("Failed to prepare cloud video upload.", 500);
  }
}
