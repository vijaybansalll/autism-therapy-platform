import { NextResponse } from "next/server";
import { scoreToRatingTier } from "@/shared/constants/ratings";
import { practicePatchSchema } from "@/shared/validation/schemas";
import { apiError, parseSafeId, readJsonBody } from "@/server/http/api-response";
import {
  deletePracticeSubmission,
  getPracticeSubmissionById,
  updatePracticeSubmission,
} from "@/server/storage/practice.store";

export const runtime = "nodejs";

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
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid submission ID", 400);

    const submission = await getPracticeSubmissionById(id);
    if (!submission) return apiError("Submission not found", 404);
    return NextResponse.json({ submission });
  } catch (error) {
    console.error("Failed to fetch practice submission:", error);
    return apiError("Failed to load practice submission.", 500);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid submission ID", 400);

    const bodyResult = await readJsonBody(request);
    if (!bodyResult.ok) return bodyResult.response;

    const parsed = practicePatchSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return apiError("Invalid rating update", 400, parsed.error.flatten());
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

    if (!updated) return apiError("Submission not found", 404);
    return NextResponse.json({ submission: updated });
  } catch (error) {
    console.error("Failed to update practice submission:", error);
    return apiError("Failed to update practice submission", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid submission ID", 400);

    const deleted = await deletePracticeSubmission(id);
    if (!deleted) return apiError("Submission not found", 404);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete practice submission:", error);
    return apiError("Failed to delete practice submission.", 500);
  }
}
