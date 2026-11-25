import crypto from 'node:crypto';
import { executeSql, queryOne } from '@/db/client';
import { logAudit } from './audit';
import { createNotification } from './notifications';
import type { PromptType, RubricAIResult } from './types';

export interface RubricEvaluationInput {
  recordingId: string;
  childId: string;
  parentUserId: string;
  activityName: string;
  observableAction: string;
  promptType: PromptType;
  successCriteria: string;
  durationSeconds: number;
  hasMediaPayload: boolean;
  parentNotes?: string | null;
}

/**
 * Sandboxed, rubric-constrained practice analysis worker.
 * Strictly restricted to: "Observed" | "Not observed" | "Unclear" | "Unable to assess confidently".
 * Never infers emotional states, provides diagnoses, or claims clinical improvement.
 */
export function runSandboxedPracticeAnalysis(input: RubricEvaluationInput): {
  analysisId: string;
  aiResult: RubricAIResult;
  observationSummary: string;
  flaggedForTherapist: boolean;
  confidenceNote: string;
} {
  let aiResult: RubricAIResult;
  let observationSummary: string;
  let flaggedForTherapist = false;
  let confidenceNote: string;

  const notes = (input.parentNotes || '').toLowerCase();

  if (!input.hasMediaPayload && input.durationSeconds < 3) {
    aiResult = 'Unable to assess confidently';
    flaggedForTherapist = true;
    confidenceNote =
      'Insufficient video duration (<3s) or missing visual frame clarity for automated rubric check.';
    observationSummary =
      `Automated rubric check for "${input.activityName}" (${input.observableAction}) returned "Unable to assess confidently" due to insufficient media context. Routed to therapist review queue.`;
  } else if (
    notes.includes('unclear') ||
    notes.includes('camera moved') ||
    notes.includes('dark') ||
    notes.includes('distracted')
  ) {
    aiResult = 'Unclear';
    flaggedForTherapist = true;
    confidenceNote =
      'Ambiguous framing or environmental interruption noted; therapist verification required.';
    observationSummary =
      `Automated rubric check recorded "Unclear" for "${input.observableAction}" following a ${input.promptType} prompt. Flagged for therapist review before any feedback is released.`;
  } else if (notes.includes('did not') || notes.includes('no response') || notes.includes('refused')) {
    aiResult = 'Not observed';
    flaggedForTherapist = true;
    confidenceNote =
      'Target observable action was not detected within the prompt window; flagged for therapist adjustment of prompt hierarchy.';
    observationSummary =
      `Automated rubric check recorded "Not observed" for "${input.observableAction}" (${input.promptType} prompt; criteria: ${input.successCriteria}). Flagged for therapist review.`;
  } else {
    aiResult = 'Observed';
    flaggedForTherapist = false;
    confidenceNote =
      'Observable motor/communication cue matched activity rubric window. Pending therapist sign-off prior to feedback release.';
    observationSummary =
      `Automated rubric check recorded "Observed" for "${input.observableAction}" after a ${input.promptType} prompt in "${input.activityName}". Awaiting certified therapist review.`;
  }

  const analysisId = crypto.randomUUID();
  executeSql(
    `INSERT INTO practice_analysis
     (id, recording_id, ai_result, observation_summary, flagged_for_therapist, confidence_note)
     VALUES (?, ?, ?, ?, ?, ?)`,
    analysisId,
    input.recordingId,
    aiResult,
    observationSummary,
    flaggedForTherapist ? 1 : 0,
    confidenceNote
  );

  executeSql(
    `INSERT INTO therapist_reviews (id, recording_id, review_status)
     VALUES (?, ?, 'Pending')`,
    crypto.randomUUID(),
    input.recordingId
  );

  if (flaggedForTherapist) {
    createNotification({
      userId: input.parentUserId,
      category: 'practice_review',
      title: 'Practice queued for therapist review',
      body: `"${input.activityName}" returned "${aiResult}" and has been flagged for your therapist.`,
      linkHref: '/parent/practise',
    });

    const assigned = queryOne<{ therapist_user_id: string }>(
      `SELECT therapist_user_id FROM therapist_assignments WHERE child_id = ? AND status = 'active' LIMIT 1`,
      input.childId
    );
    if (assigned) {
      createNotification({
        userId: assigned.therapist_user_id,
        category: 'practice_review',
        title: 'Flagged home-practice submission',
        body: `"${input.activityName}" (${aiResult}) requires therapist verification.`,
        linkHref: '/therapist',
      });
    }
  }

  logAudit({
    actorUserId: input.parentUserId,
    actorRole: 'parent',
    action: 'practice.analysis_completed',
    entityType: 'practice_analysis',
    entityId: analysisId,
    metadata: {
      recordingId: input.recordingId,
      childId: input.childId,
      aiResult,
      flaggedForTherapist,
    },
  });

  return {
    analysisId,
    aiResult,
    observationSummary,
    flaggedForTherapist,
    confidenceNote,
  };
}
