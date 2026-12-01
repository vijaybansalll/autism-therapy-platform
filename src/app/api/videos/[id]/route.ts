import { NextResponse } from "next/server";
import { videoPatchSchema } from "@/shared/validation/schemas";
import {
  indexVideoForRag,
  removeVideoFromRag,
} from "@/server/ai/rag-engine";
import { analyzeVideoContent } from "@/server/ai/video-analyzer";
import { apiError, parseSafeId, readJsonBody } from "@/server/http/api-response";
import {
  deleteVideoRecord,
  getVideoById,
  updateVideoRecord,
} from "@/server/storage/videos.store";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid video ID", 400);

    const video = await getVideoById(id);
    if (!video) return apiError("Video not found", 404);
    return NextResponse.json({ video });
  } catch (error) {
    console.error("Failed to fetch video:", error);
    return apiError("Failed to load video.", 500);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid video ID", 400);

    const bodyResult = await readJsonBody(request);
    if (!bodyResult.ok) return bodyResult.response;

    const parsed = videoPatchSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return apiError("Invalid update payload", 400, parsed.error.flatten());
    }

    const existing = await getVideoById(id);
    if (!existing) return apiError("Video not found", 404);

    const data = parsed.data;
    let nextChapters = data.chapters ?? existing.chapters;
    let nextAnalysis = existing.analysis;
    let nextFaqs = data.faqs ?? existing.faqs;

    if (data.action === "reanalyze") {
      const reanalyzed = await analyzeVideoContent({
        title: data.title ?? existing.title,
        description: data.description ?? existing.description,
        category: data.category ?? existing.category,
        subscriptionType: data.subscriptionType ?? existing.subscriptionType,
        targetAge: data.targetAge ?? existing.targetAge,
        therapyGoal: data.therapyGoal ?? existing.therapyGoal,
        fileName: existing.fileName,
        duration: existing.duration,
        width: existing.width,
        height: existing.height,
        sceneSamples: existing.sceneSamples,
      });
      nextChapters = reanalyzed.chapters;
      nextAnalysis = reanalyzed.analysis;
      nextFaqs = reanalyzed.faqs;
    } else if (data.chapters) {
      const totalBreakpoints = data.chapters.reduce(
        (sum, c) => sum + c.breakpoints.length,
        0
      );
      nextAnalysis = {
        ...existing.analysis,
        totalBreakpoints,
      };
    }

    const updated = await updateVideoRecord(id, (curr) => {
      const nextPublished = data.published ?? curr.published;
      const nextScheduled =
        data.scheduledPublishAt === null
          ? undefined
          : data.scheduledPublishAt !== undefined
            ? data.scheduledPublishAt
            : data.published === true
              ? undefined
              : curr.scheduledPublishAt;

      return {
        ...curr,
        title: data.title ?? curr.title,
        description: data.description ?? curr.description,
        category: data.category ?? curr.category,
        subscriptionType: data.subscriptionType ?? curr.subscriptionType,
        targetAge: data.targetAge ?? curr.targetAge,
        therapyGoal: data.therapyGoal ?? curr.therapyGoal,
        faqs: nextFaqs,
        published: nextPublished,
        scheduledPublishAt: nextScheduled,
        chapters: nextChapters,
        analysis: nextAnalysis,
        updatedAt: new Date().toISOString(),
      };
    });

    if (updated) {
      await indexVideoForRag(updated).catch((err) => {
        console.warn("RAG indexing skipped on update:", err);
      });
    }

    return NextResponse.json({ video: updated });
  } catch (error) {
    console.error("Failed to update video:", error);
    return apiError("Failed to update video", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid video ID", 400);

    const deleted = await deleteVideoRecord(id);
    if (!deleted) return apiError("Video not found", 404);
    await removeVideoFromRag(id).catch((err) => {
      console.warn("RAG cleanup skipped on delete:", err);
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete video:", error);
    return apiError("Failed to delete video.", 500);
  }
}
