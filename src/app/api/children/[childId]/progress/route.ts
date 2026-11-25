import { NextResponse } from 'next/server';
import { ensureSeeded } from '@/db/seed';
import { queryAll } from '@/db/client';
import { canAccessChild, requireAuth } from '@/lib/auth';

export async function GET(
  _req: Request,
  context: { params: Promise<{ childId: string }> }
) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { childId } = await context.params;

  if (!canAccessChild(auth.user, childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Certified Therapist Evaluations (strictly segregated from automated AI observations)
  const therapistReviews = queryAll<{
    recording_id: string;
    activity_name: string;
    observable_action: string;
    review_status: string;
    clinical_feedback: string | null;
    next_step_recommendation: string | null;
    released_at: string | null;
    therapist_name: string | null;
  }>(
    `SELECT pr.id AS recording_id, pr.activity_name, pr.observable_action,
            tr.review_status, tr.clinical_feedback, tr.next_step_recommendation,
            tr.released_at, u.full_name AS therapist_name
     FROM therapist_reviews tr
     JOIN practice_recordings pr ON pr.id = tr.recording_id
     LEFT JOIN users u ON u.id = tr.therapist_user_id
     WHERE pr.child_id = ? AND tr.review_status = 'Feedback Released'
     ORDER BY tr.released_at DESC`,
    childId
  );

  const sessionNotes = queryAll<{
    id: string;
    title: string;
    scheduled_at: string;
    attendance_status: string;
    session_notes: string | null;
    therapist_name: string;
  }>(
    `SELECT ls.id, ls.title, ls.scheduled_at, ls.attendance_status, ls.session_notes,
            u.full_name AS therapist_name
     FROM live_sessions ls
     JOIN users u ON u.id = ls.therapist_user_id
     WHERE ls.child_id = ? AND ls.status = 'completed' AND ls.session_notes IS NOT NULL
     ORDER BY ls.scheduled_at DESC`,
    childId
  );

  const resolvedEscalations = queryAll<{
    id: string;
    question: string;
    therapist_response: string | null;
    resolved_at: string | null;
    therapist_name: string | null;
  }>(
    `SELECT ae.id, ae.question, ae.therapist_response, ae.resolved_at, u.full_name AS therapist_name
     FROM ai_escalations ae
     LEFT JOIN users u ON u.id = ae.therapist_user_id
     WHERE ae.child_id = ? AND ae.status = 'resolved'
     ORDER BY ae.resolved_at DESC`,
    childId
  );

  // Automated System Observations (strictly non-diagnostic)
  const videoCompletions = queryAll<{
    video_id: string;
    title: string;
    category: string;
    duration_seconds: number;
    watched_seconds: number;
    completed: number;
    completed_at: string | null;
  }>(
    `SELECT tv.id AS video_id, tv.title, tv.category, tv.duration_seconds,
            COALESCE(vc.watched_seconds, 0) AS watched_seconds,
            COALESCE(vc.completed, 0) AS completed,
            vc.completed_at
     FROM therapy_videos tv
     LEFT JOIN video_completions vc ON vc.video_id = tv.id AND vc.child_id = ?
     WHERE tv.clinical_status = 'approved'
     ORDER BY tv.created_at ASC`,
    childId
  );

  const automatedObservations = queryAll<{
    recording_id: string;
    activity_name: string;
    observable_action: string;
    prompt_type: string;
    ai_result: string;
    observation_summary: string;
    flagged_for_therapist: number;
    review_status: string;
    processed_at: string;
  }>(
    `SELECT pr.id AS recording_id, pr.activity_name, pr.observable_action, pr.prompt_type,
            pa.ai_result, pa.observation_summary, pa.flagged_for_therapist,
            tr.review_status, pa.processed_at
     FROM practice_recordings pr
     JOIN practice_analysis pa ON pa.recording_id = pr.id
     JOIN therapist_reviews tr ON tr.recording_id = pr.id
     WHERE pr.child_id = ?
     ORDER BY pa.processed_at DESC`,
    childId
  );

  return NextResponse.json({
    childId,
    certifiedTherapistEvaluations: {
      practiceFeedback: therapistReviews,
      liveSessionNotes: sessionNotes,
      escalationResponses: resolvedEscalations,
    },
    automatedSystemObservations: {
      videoProgress: videoCompletions,
      practiceRubricLogs: automatedObservations,
    },
  });
}
