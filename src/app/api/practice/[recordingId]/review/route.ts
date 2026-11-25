import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryOne } from '@/db/client';
import { canAccessChild, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const reviewSchema = z.object({
  reviewStatus: z.enum(['Reviewed', 'Feedback Released']),
  clinicalFeedback: z.string().min(5).max(1500),
  nextStepRecommendation: z.string().min(3).max(800),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ recordingId: string }> }
) {
  await ensureSeeded();
  const auth = await requireAuth(['therapist', 'admin']);
  if (auth.error) return auth.error;
  const { user } = auth;
  const { recordingId } = await context.params;

  const rec = queryOne<{ id: string; child_id: string }>(
    `SELECT id, child_id FROM practice_recordings WHERE id = ?`,
    recordingId
  );
  if (!rec) {
    return NextResponse.json({ error: 'Practice recording not found.' }, { status: 404 });
  }
  if (!canAccessChild(user, rec.child_id)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Clinical feedback and next step are required.' }, { status: 400 });
  }

  const { reviewStatus, clinicalFeedback, nextStepRecommendation } = parsed.data;

  executeSql(
    `UPDATE therapist_reviews
     SET therapist_user_id = ?,
         review_status = ?,
         clinical_feedback = ?,
         next_step_recommendation = ?,
         reviewed_at = datetime('now'),
         released_at = CASE WHEN ? = 'Feedback Released' THEN datetime('now') ELSE released_at END
     WHERE recording_id = ?`,
    user.id,
    reviewStatus,
    clinicalFeedback.trim(),
    nextStepRecommendation.trim(),
    reviewStatus,
    recordingId
  );

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action:
      reviewStatus === 'Feedback Released'
        ? 'practice.feedback_released'
        : 'practice.reviewed',
    entityType: 'therapist_reviews',
    entityId: recordingId,
    metadata: { childId: rec.child_id, reviewStatus },
  });

  return NextResponse.json({ recordingId, reviewStatus });
}
