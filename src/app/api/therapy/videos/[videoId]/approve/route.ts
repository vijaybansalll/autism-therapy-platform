import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryOne } from '@/db/client';
import { requireAuth } from '@/lib/auth';
import { indexApprovedVideoKnowledge } from '@/lib/knowledge-index';
import { logAudit } from '@/lib/audit';
import { canClinicallyApproveVideo } from '@/lib/types';

const approveSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  clinicalNotes: z.string().min(3).max(500),
  summary: z.string().optional(),
  transcript: z.string().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ videoId: string }> }
) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  // PDF Page 7 Governance: Content managers and non-clinical admins CANNOT clinically approve videos.
  if (!canClinicallyApproveVideo(user.role)) {
    return NextResponse.json(
      {
        error:
          'Forbidden: Only an authorised Therapist (or Super Admin) may clinically approve therapy content. Content Managers may upload/edit drafts only.',
      },
      { status: 403 }
    );
  }

  const { videoId } = await context.params;
  const existing = queryOne<{ id: string; title: string }>(
    `SELECT id, title FROM therapy_videos WHERE id = ?`,
    videoId
  );
  if (!existing) {
    return NextResponse.json({ error: 'Video not found.' }, { status: 404 });
  }

  const body = await req.json();
  const parsed = approveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Clinical decision and notes are required.' }, { status: 400 });
  }

  const { decision, clinicalNotes, summary, transcript } = parsed.data;

  executeSql(
    `UPDATE therapy_videos
     SET clinical_status = ?,
         clinical_notes = ?,
         summary = COALESCE(?, summary),
         transcript = COALESCE(?, transcript),
         approved_by = ?,
         approved_at = CASE WHEN ? = 'approved' THEN datetime('now') ELSE NULL END
     WHERE id = ?`,
    decision,
    clinicalNotes.trim(),
    summary?.trim() || null,
    transcript?.trim() || null,
    user.id,
    decision,
    videoId
  );

  let chunksIndexed = 0;
  if (decision === 'approved') {
    chunksIndexed = indexApprovedVideoKnowledge(videoId);
  } else {
    executeSql(`DELETE FROM video_knowledge WHERE video_id = ?`, videoId);
  }

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: decision === 'approved' ? 'video.clinically_approved' : 'video.clinically_rejected',
    entityType: 'therapy_videos',
    entityId: videoId,
    metadata: { title: existing.title, chunksIndexed, clinicalNotes },
  });

  return NextResponse.json({
    videoId,
    clinicalStatus: decision,
    chunksIndexed,
  });
}
