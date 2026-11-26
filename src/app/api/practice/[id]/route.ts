import { NextResponse } from "next/server";
import { z } from "zod";
import { scoreToRatingTier } from "@/lib/practice-comparator";
import {
  deletePracticeSubmission,
  getPracticeSubmissionById,
  updatePracticeSubmission,
} from "@/lib/practice-store";

export const runtime = "nodejs";

const ratingTierSchema = z.enum(["poor", "average", "good", "excellent"]);

const patchSchema = z.object({
  adminNote: z.string().max(500).optional(),
  chapterRatings: z
    .array(
      z.object({
        chapterId: z.string(),
        rating: ratingTierSchema,
        feedback: z.string().optional(),
      })
    )
    .optional(),
});

const TIER_TO_SCORE = {
  poor: 35,
  average: 58,
  good: 78,
  excellent: 94,
} as const;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const submission = await getPracticeSubmissionById(id);
  if (!submission) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }
  return NextResponse.json({ submission });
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
        { error: "Invalid rating update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await updatePracticeSubmission(id, (curr) => {
      const nextChapterRatings = curr.chapterRatings.map((cr) => {
        const override = parsed.data.chapterRatings?.find(
          (item) => item.chapterId === cr.chapterId
        );
        if (!override) return cr;
        return {
          ...cr,
          rating: override.rating,
          matchScore: TIER_TO_SCORE[override.rating],
          feedback: override.feedback?.trim() || cr.feedback,
        };
      });

      const overallScore =
        nextChapterRatings.length > 0
          ? Math.round(
              nextChapterRatings.reduce((sum, item) => sum + item.matchScore, 0) /
                nextChapterRatings.length
            )
          : curr.overallScore;

      return {
        ...curr,
        chapterRatings: nextChapterRatings,
        overallScore,
        overallRating: scoreToRatingTier(overallScore),
        reviewedByAdmin: true,
        adminNote:
          parsed.data.adminNote !== undefined
            ? parsed.data.adminNote
            : curr.adminNote,
        updatedAt: new Date().toISOString(),
      };
    });

    if (!updated) {
      return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    }

    return NextResponse.json({ submission: updated });
  } catch (error) {
    console.error("Failed to update practice submission:", error);
    return NextResponse.json(
      { error: "Failed to update practice submission" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = await deletePracticeSubmission(id);
  if (!deleted) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
