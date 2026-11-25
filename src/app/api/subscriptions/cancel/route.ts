import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryOne } from '@/db/client';
import { requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { createNotification } from '@/lib/notifications';

const cancelSchema = z.object({
  subscriptionId: z.string().min(1),
  cancelAtPeriodEnd: z.boolean().default(true),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['parent', 'admin', 'super_admin']);
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = cancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid cancellation request.' }, { status: 400 });
  }

  const sub = queryOne<{ id: string; user_id: string; status: string }>(
    `SELECT id, user_id, status FROM subscriptions WHERE id = ?`,
    parsed.data.subscriptionId
  );
  if (!sub || (auth.user.role === 'parent' && sub.user_id !== auth.user.id)) {
    return NextResponse.json({ error: 'Subscription not found.' }, { status: 404 });
  }

  executeSql(
    `UPDATE subscriptions SET cancel_at_period_end = ? WHERE id = ?`,
    parsed.data.cancelAtPeriodEnd ? 1 : 0,
    sub.id
  );

  createNotification({
    userId: sub.user_id,
    category: 'billing',
    title: parsed.data.cancelAtPeriodEnd ? 'Subscription renewal paused' : 'Subscription renewal resumed',
    body: parsed.data.cancelAtPeriodEnd
      ? 'Your plan remains active until the end of the current billing period.'
      : 'Auto-renewal has been re-enabled for your subscription.',
    linkHref: '/parent/billing',
  });

  logAudit({
    actorUserId: auth.user.id,
    actorRole: auth.user.role,
    action: parsed.data.cancelAtPeriodEnd ? 'billing.renewal_cancelled' : 'billing.renewal_resumed',
    entityType: 'subscriptions',
    entityId: sub.id,
  });

  return NextResponse.json({ ok: true, cancelAtPeriodEnd: parsed.data.cancelAtPeriodEnd });
}
