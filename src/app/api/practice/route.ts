import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, getMediaRoot, queryAll, queryOne } from '@/db/client';
import {
  canAccessChild,
  getParentEntitlements,
  hasChildConsent,
  requireAuth,
} from '@/lib/auth';
import { createSignedMediaToken } from '@/lib/signed-url';
import { runSandboxedPracticeAnalysis } from '@/lib/practice-analyzer';
import { logAudit } from '@/lib/audit';

const practiceSubmitSchema = z.object({
  childId: z.string().min(1),
  videoId: z.string().optional().nullable(),
  mode: z.enum(['live_supported', 'record_and_review']),
  activityName: z.string().min(2).max(120),
  observableAction: z.string().min(2).max(200),
  promptType: z.enum(['verbal', 'visual', 'gesture']),
  successCriteria: z.string().min(2).max(250),
  durationSeconds: z.coerce.number().int().nonnegative().max(1800).default(15),
  parentNotes: z.string().max(600).optional().nullable(),
  cameraInitiatedByParent: z.boolean().default(true),
  mediaBase64: z.string().optional().nullable(),
  mimeType: z.string().optional().nullable(),
});

export async function GET(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;
  const { searchParams } = new URL(req.url);
  const childId = searchParams.get('childId');

  if (childId && !canAccessChild(user, childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let rows: {
    id: string;
    child_id: string;
    child_name: string;
    parent_user_id: string;
    video_id: string | null;
    mode: string;
    activity_name: string;
    observable_action: string;
    prompt_type: string;
    success_criteria: string;
    storage_key: string | null;
    mime_type: string | null;
    duration_seconds: number;
    parent_notes: string | null;
    retention_expires_at: string;
    created_at: string;
    ai_result: string;
    observation_summary: string;
    flagged_for_therapist: number;
    confidence_note: string;
    review_status: string;
    clinical_feedback: string | null;
    next_step_recommendation: string | null;
    reviewed_at: string | null;
    released_at: string | null;
  }[] = [];

  const baseSelect = `
    SELECT pr.*, cp.first_name AS child_name,
           pa.ai_result, pa.observation_summary, pa.flagged_for_therapist, pa.confidence_note,
           tr.review_status, tr.clinical_feedback, tr.next_step_recommendation, tr.reviewed_at, tr.released_at
    FROM practice_recordings pr
    JOIN child_profiles cp ON cp.id = pr.child_id
    LEFT JOIN practice_analysis pa ON pa.recording_id = pr.id
    LEFT JOIN therapist_reviews tr ON tr.recording_id = pr.id
  `;

  if (user.role === 'parent') {
    rows = queryAll(
      `${baseSelect} WHERE pr.parent_user_id = ? ${childId ? 'AND pr.child_id = ?' : ''} ORDER BY pr.created_at DESC`,
      ...(childId ? [user.id, childId] : [user.id])
    );
  } else if (user.role === 'therapist') {
    rows = queryAll(
      `${baseSelect}
       JOIN therapist_assignments ta ON ta.child_id = pr.child_id
       WHERE ta.therapist_user_id = ? AND ta.status = 'active' ${childId ? 'AND pr.child_id = ?' : ''}
       ORDER BY CASE WHEN tr.review_status = 'Pending' THEN 0 ELSE 1 END, pr.created_at DESC`,
      ...(childId ? [user.id, childId] : [user.id])
    );
  } else {
    rows = queryAll(
      `${baseSelect} ${childId ? 'WHERE pr.child_id = ?' : ''} ORDER BY pr.created_at DESC`,
      ...(childId ? [childId] : [])
    );
  }

  const recordings = rows.map((r) => ({
    ...r,
    signedMediaUrl: r.storage_key
      ? `/api/media/${createSignedMediaToken('practice_recording', r.id, user.id, 300)}`
      : null,
  }));

  return NextResponse.json({ recordings });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['parent', 'admin']);
  if (auth.error) return auth.error;
  const { user } = auth;

  const body = await req.json();
  const parsed = practiceSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid practice recording submission.', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (!canAccessChild(user, data.childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!data.cameraInitiatedByParent) {
    return NextResponse.json(
      { error: 'Camera/microphone activation must be explicitly initiated by the parent.' },
      { status: 400 }
    );
  }

  if (user.role === 'parent') {
    const entitlements = getParentEntitlements(user.id);
    if (!entitlements.hasActiveSubscription) {
      return NextResponse.json({ error: 'Active subscription required.' }, { status: 403 });
    }
    if (!hasChildConsent(data.childId, 'camera_access')) {
      return NextResponse.json(
        { error: 'Camera Access consent (camera_access) must be granted in Consents before starting camera practice.' },
        { status: 403 }
      );
    }
    if (data.mediaBase64 && !hasChildConsent(data.childId, 'recording_storage')) {
      return NextResponse.json(
        { error: 'Private Practice Recording Storage consent (recording_storage) is required to upload recordings.' },
        { status: 403 }
      );
    }
  }

  const recordingId = crypto.randomUUID();
  let storageKey: string | null = null;
  let hasMediaPayload = false;

  if (data.mediaBase64) {
    const cleanBase64 = data.mediaBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length > 15 * 1024 * 1024) {
      return NextResponse.json({ error: 'Recording exceeds 15MB upload limit.' }, { status: 413 });
    }
    storageKey = `${recordingId}.webm`;
    const filePath = path.join(getMediaRoot(), storageKey);
    fs.writeFileSync(filePath, buffer);
    hasMediaPayload = buffer.length > 0;
  }

  const retentionSetting = queryOne<{ value: string }>(
    `SELECT value FROM platform_settings WHERE key = 'retention_days_recordings'`
  );
  const retentionDays = Number(retentionSetting?.value || '90') || 90;

  executeSql(
    `INSERT INTO practice_recordings
     (id, child_id, parent_user_id, video_id, mode, activity_name, observable_action, prompt_type, success_criteria, storage_key, mime_type, duration_seconds, parent_notes, retention_expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+' || ? || ' days'))`,
    recordingId,
    data.childId,
    user.id,
    data.videoId ?? null,
    data.mode,
    data.activityName.trim(),
    data.observableAction.trim(),
    data.promptType,
    data.successCriteria.trim(),
    storageKey,
    data.mimeType ?? (storageKey ? 'video/webm' : null),
    data.durationSeconds,
    data.parentNotes?.trim() || null,
    retentionDays
  );

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'practice.recording_submitted',
    entityType: 'practice_recordings',
    entityId: recordingId,
    metadata: { childId: data.childId, mode: data.mode, hasMediaFile: Boolean(storageKey) },
  });

  // Trigger isolated rubric-constrained practice analysis worker
  const analysis = runSandboxedPracticeAnalysis({
    recordingId,
    childId: data.childId,
    parentUserId: user.id,
    activityName: data.activityName.trim(),
    observableAction: data.observableAction.trim(),
    promptType: data.promptType,
    successCriteria: data.successCriteria.trim(),
    durationSeconds: data.durationSeconds,
    hasMediaPayload,
    parentNotes: data.parentNotes,
  });

  return NextResponse.json(
    {
      recordingId,
      analysis,
      signedMediaUrl: storageKey
        ? `/api/media/${createSignedMediaToken('practice_recording', recordingId, user.id, 300)}`
        : null,
    },
    { status: 201 }
  );
}
