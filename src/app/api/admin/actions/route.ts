import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryOne, withTransaction } from '@/db/client';
import { requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const adminActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('update_user'),
    userId: z.string().min(1),
    role: z.enum(['parent', 'therapist', 'content_manager', 'admin', 'super_admin']),
    status: z.enum(['active', 'suspended']),
  }),
  z.object({
    action: z.literal('assign_therapist'),
    childId: z.string().min(1),
    therapistUserId: z.string().min(1),
  }),
  z.object({
    action: z.literal('update_plan_price'),
    planId: z.string().min(1),
    priceAudCents: z.coerce.number().int().min(0),
    active: z.boolean(),
  }),
  z.object({
    action: z.literal('update_setting'),
    key: z.string().min(1),
    value: z.string().min(1),
  }),
  z.object({
    action: z.literal('run_retention_purge'),
  }),
]);

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['admin', 'super_admin']);
  if (auth.error) return auth.error;
  const { user } = auth;

  const body = await req.json();
  const parsed = adminActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid admin action payload.' }, { status: 400 });
  }

  const data = parsed.data;

  if (data.action === 'update_user') {
    if (data.role === 'super_admin' && user.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only a Super Admin can assign the super_admin role.' },
        { status: 403 }
      );
    }
    executeSql(
      `UPDATE users SET role = ?, status = ? WHERE id = ?`,
      data.role,
      data.status,
      data.userId
    );
    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'admin.user_updated',
      entityType: 'users',
      entityId: data.userId,
      metadata: { role: data.role, status: data.status },
    });
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'assign_therapist') {
    const therapist = queryOne<{ id: string }>(
      `SELECT id FROM users WHERE id = ? AND role = 'therapist'`,
      data.therapistUserId
    );
    if (!therapist) {
      return NextResponse.json({ error: 'Selected user is not a therapist.' }, { status: 400 });
    }
    withTransaction(() => {
      executeSql(
        `UPDATE therapist_assignments SET status = 'inactive' WHERE child_id = ?`,
        data.childId
      );
      executeSql(
        `INSERT INTO therapist_assignments (id, therapist_user_id, child_id, assigned_by, status)
         VALUES (?, ?, ?, ?, 'active')
         ON CONFLICT(therapist_user_id, child_id) DO UPDATE SET status = 'active', assigned_by = excluded.assigned_by, assigned_at = datetime('now')`,
        crypto.randomUUID(),
        data.therapistUserId,
        data.childId,
        user.id
      );
    });
    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'admin.therapist_assigned',
      entityType: 'therapist_assignments',
      entityId: data.childId,
      metadata: { therapistUserId: data.therapistUserId },
    });
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'update_plan_price') {
    executeSql(
      `UPDATE subscription_plans SET price_aud_cents = ?, active = ? WHERE id = ?`,
      data.priceAudCents,
      data.active ? 1 : 0,
      data.planId
    );
    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'admin.plan_updated',
      entityType: 'subscription_plans',
      entityId: data.planId,
      metadata: { priceAudCents: data.priceAudCents, active: data.active },
    });
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'update_setting') {
    executeSql(
      `INSERT INTO platform_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
      data.key,
      data.value
    );
    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'admin.setting_updated',
      entityType: 'platform_settings',
      entityId: data.key,
      metadata: { value: data.value },
    });
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'run_retention_purge') {
    const expired = executeSql(
      `DELETE FROM practice_recordings WHERE datetime(retention_expires_at) <= datetime('now')`
    );
    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'admin.retention_purge_executed',
      entityType: 'practice_recordings',
      metadata: { deletedExpiredRecordings: expired.changes },
    });
    return NextResponse.json({ ok: true, deletedExpiredRecordings: expired.changes });
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
}
