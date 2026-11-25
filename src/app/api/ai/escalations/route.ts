import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryAll, queryOne } from '@/db/client';
import { canAccessChild, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const resolveSchema = z.object({
  escalationId: z.string().min(1),
  therapistResponse: z.string().min(5).max(1500),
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

  let escalations = [];
  if (user.role === 'parent') {
    escalations = queryAll(
      `SELECT ae.*, cp.first_name AS child_name, tv.title AS video_title, u.full_name AS therapist_name
       FROM ai_escalations ae
       JOIN child_profiles cp ON cp.id = ae.child_id
       LEFT JOIN therapy_videos tv ON tv.id = ae.video_id
       LEFT JOIN users u ON u.id = ae.therapist_user_id
       WHERE ae.parent_user_id = ? ${childId ? 'AND ae.child_id = ?' : ''}
       ORDER BY ae.created_at DESC`,
      ...(childId ? [user.id, childId] : [user.id])
    );
  } else if (user.role === 'therapist') {
    escalations = queryAll(
      `SELECT ae.*, cp.first_name AS child_name, tv.title AS video_title, p.full_name AS parent_name
       FROM ai_escalations ae
       JOIN child_profiles cp ON cp.id = ae.child_id
       JOIN therapist_assignments ta ON ta.child_id = cp.id
       JOIN users p ON p.id = ae.parent_user_id
       LEFT JOIN therapy_videos tv ON tv.id = ae.video_id
       WHERE ta.therapist_user_id = ? AND ta.status = 'active'
       ORDER BY CASE WHEN ae.status = 'open' THEN 0 ELSE 1 END, ae.created_at DESC`,
      user.id
    );
  } else {
    escalations = queryAll(
      `SELECT ae.*, cp.first_name AS child_name, tv.title AS video_title, p.full_name AS parent_name
       FROM ai_escalations ae
       JOIN child_profiles cp ON cp.id = ae.child_id
       JOIN users p ON p.id = ae.parent_user_id
       LEFT JOIN therapy_videos tv ON tv.id = ae.video_id
       ORDER BY ae.created_at DESC`
    );
  }

  return NextResponse.json({ escalations });
}

export async function PATCH(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['therapist', 'admin']);
  if (auth.error) return auth.error;
  const { user } = auth;

  const body = await req.json();
  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Therapist clinical response is required.' }, { status: 400 });
  }

  const esc = queryOne<{ id: string; child_id: string }>(
    `SELECT id, child_id FROM ai_escalations WHERE id = ?`,
    parsed.data.escalationId
  );
  if (!esc) {
    return NextResponse.json({ error: 'Escalation not found.' }, { status: 404 });
  }
  if (!canAccessChild(user, esc.child_id)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  executeSql(
    `UPDATE ai_escalations
     SET status = 'resolved',
         therapist_user_id = ?,
         therapist_response = ?,
         resolved_at = datetime('now')
     WHERE id = ?`,
    user.id,
    parsed.data.therapistResponse.trim(),
    esc.id
  );

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'ai.escalation_resolved',
    entityType: 'ai_escalations',
    entityId: esc.id,
    metadata: { childId: esc.child_id },
  });

  return NextResponse.json({ id: esc.id, status: 'resolved' });
}
