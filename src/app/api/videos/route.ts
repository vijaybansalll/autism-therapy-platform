import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { SceneSample, SubscriptionTier, VideoRecord } from "@/lib/types";
import { analyzeVideoContent } from "@/lib/video-analyzer";
import {
  createVideoRecord,
  listVideos,
  saveUploadedVideoFile,
} from "@/lib/video-store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const publishedOnly = searchParams.get("published") === "true";
    const videos = await listVideos({ publishedOnly });
    return NextResponse.json({ videos });
  } catch (error) {
    console.error("Failed to list videos:", error);
    return NextResponse.json({ error: "Failed to load videos" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a valid video file." },
        { status: 400 }
      );
    }

    const rawTitle = String(formData.get("title") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const category = String(formData.get("category") ?? "Therapy & Coaching").trim();
    const rawSub = String(formData.get("subscriptionType") ?? "basic").trim();
    const subscriptionType: SubscriptionTier =
      rawSub === "intermediate" || rawSub === "advance" || rawSub === "ultra"
        ? rawSub
        : "basic";
    const targetAge = String(formData.get("targetAge") ?? "").trim() || undefined;
    const therapyGoal = String(formData.get("therapyGoal") ?? "").trim() || undefined;
    const duration = Math.max(1, Number(formData.get("duration") ?? 30) || 30);
    const width = Math.max(0, Number(formData.get("width") ?? 1280) || 1280);
    const height = Math.max(0, Number(formData.get("height") ?? 720) || 720);
    const published = String(formData.get("published") ?? "false") === "true";
    const posterDataUrl = String(formData.get("posterDataUrl") ?? "").trim() || undefined;

    let sceneSamples: SceneSample[] = [];
    const rawSamples = formData.get("sceneSamples");
    if (typeof rawSamples === "string" && rawSamples.trim()) {
      try {
        const parsed = JSON.parse(rawSamples);
        if (Array.isArray(parsed)) {
          sceneSamples = parsed
            .filter(
              (s): s is SceneSample =>
                typeof s === "object" &&
                s !== null &&
                typeof s.timestamp === "number" &&
                typeof s.deltaScore === "number"
            )
            .slice(0, 48);
        }
      } catch {
        sceneSamples = [];
      }
    }

    const fallbackTitle = file.name
      .replace(/\.[^/.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim();
    const title = rawTitle || fallbackTitle || "Uploaded Video";

    const id = randomUUID().slice(0, 12);
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const storedFileName = await saveUploadedVideoFile(id, file.name, bytes);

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
      mimeType: file.type || "video/mp4",
      fileSize: file.size,
      duration,
      width,
      height,
      storedFileName,
      posterDataUrl: posterDataUrl ?? chapters[0]?.thumbnailDataUrl,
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
  } catch (error) {
    console.error("Video upload/analysis error:", error);
    return NextResponse.json(
      { error: "Failed to upload and analyze video." },
      { status: 500 }
    );
  }
}
