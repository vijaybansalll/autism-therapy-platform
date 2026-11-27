import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeVideoContent } from "@/lib/video-analyzer";
import {
  deleteVideoRecord,
  getVideoById,
  updateVideoRecord,
} from "@/lib/video-store";

export const runtime = "nodejs";

const breakpointSchema = z.object({
  id: z.string(),
  timestamp: z.number().min(0),
  label: z.string().min(1),
  note: z.string(),
});

const chapterSchema = z.object({
  id: z.string(),
  index: z.number().int().min(1),
  title: z.string().min(1),
  summary: z.string(),
  startTime: z.number().min(0),
  endTime: z.number().min(0),
  keyPoints: z.array(z.string()),
  breakpoints: z.array(breakpointSchema),
  sceneScore: z.number().min(0).max(1),
  thumbnailDataUrl: z.string().optional(),
});

const faqSchema = z.object({
  id: z.string(),
  question: z.string().min(1),
  answer: z.string().min(1),
});

const patchSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  category: z.string().optional(),
  subscriptionType: z
    .enum(["basic", "intermediate", "advance", "ultra"])
    .optional(),
  targetAge: z.string().optional(),
  therapyGoal: z.string().optional(),
  faqs: z.array(faqSchema).optional(),
  published: z.boolean().optional(),
  scheduledPublishAt: z.string().nullable().optional(),
  chapters: z.array(chapterSchema).optional(),
  action: z.enum(["reanalyze"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const video = await getVideoById(id);
  if (!video) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }
  return NextResponse.json({ video });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await getVideoById(id);
    if (!existing) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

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

    return NextResponse.json({ video: updated });
  } catch (error) {
    console.error("Failed to update video:", error);
    return NextResponse.json({ error: "Failed to update video" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = await deleteVideoRecord(id);
  if (!deleted) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
