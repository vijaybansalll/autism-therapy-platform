import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { comparePracticeWithLesson } from "@/lib/practice-comparator";
import {
  createPracticeSubmission,
  listPracticeSubmissions,
  savePracticeVideoFile,
} from "@/lib/practice-store";
import type { PracticeSubmission, SceneSample } from "@/lib/types";
import { getVideoById } from "@/lib/video-store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const videoId = searchParams.get("videoId") || undefined;
    const submissions = await listPracticeSubmissions({ videoId });
    return NextResponse.json({ submissions });
  } catch (error) {
    console.error("Failed to list practice submissions:", error);
    return NextResponse.json(
      { error: "Failed to load practice submissions" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const videoId = String(formData.get("videoId") ?? "").trim();
    const learnerName =
      String(formData.get("learnerName") ?? "").trim() || "Child Learner";
    const notes = String(formData.get("notes") ?? "").trim();
    const duration = Math.max(1, Number(formData.get("duration") ?? 10) || 10);
    const posterDataUrl =
      String(formData.get("posterDataUrl") ?? "").trim() || undefined;

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please record or attach a practice video." },
        { status: 400 }
      );
    }

    const lesson = await getVideoById(videoId);
    if (!lesson) {
      return NextResponse.json(
        { error: "Selected therapy lesson was not found." },
        { status: 404 }
      );
    }

    let practiceSamples: SceneSample[] = [];
    const rawSamples = formData.get("sceneSamples");
    if (typeof rawSamples === "string" && rawSamples.trim()) {
      try {
        const parsed = JSON.parse(rawSamples);
        if (Array.isArray(parsed)) {
          practiceSamples = parsed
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
        practiceSamples = [];
      }
    }

    const id = `pr-${randomUUID().slice(0, 10)}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const storedFileName = await savePracticeVideoFile(id, file.name, bytes);

    const comparison = comparePracticeWithLesson({
      lesson,
      practiceDuration: duration,
      practiceSamples,
    });

    const now = new Date().toISOString();
    const submission: PracticeSubmission = {
      id,
      videoId: lesson.id,
      videoTitle: lesson.title,
      learnerName,
      notes,
      fileName: file.name,
      mimeType: file.type || "video/webm",
      fileSize: file.size,
      duration,
      storedFileName,
      posterDataUrl,
      overallRating: comparison.overallRating,
      overallScore: comparison.overallScore,
      chapterRatings: comparison.chapterRatings,
      reviewedByAdmin: false,
      createdAt: now,
      updatedAt: now,
    };

    await createPracticeSubmission(submission);
    return NextResponse.json({ submission }, { status: 201 });
  } catch (error) {
    console.error("Practice upload/comparison failed:", error);
    return NextResponse.json(
      { error: "Failed to save and compare practice video." },
      { status: 500 }
    );
  }
}
