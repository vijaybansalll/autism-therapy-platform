import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryOne, withTransaction } from '@/db/client';
import { getParentEntitlements, getSessionUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const webhookSchema = z.object({
  eventId: z.string().min(1),
  type: z.enum(['checkout.session.completed', 'invoice.payment_failed', 'customer.subscription.deleted']),
  data: z.object({
    subscriptionId: z.string().min(1),
    userId: z.string().optional(),
    planId: z.string().optional(),
    amountAudCents: z.number().int().nonnegative().optional(),
  }),
});

export async function POST(req: Request) {
  await ensureSeeded();
  try {
    const body = await req.json();
    const parsed = webhookSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid Stripe webhook payload.' }, { status: 400 });
    }

    const { eventId, type, data } = parsed.data;
    const sub = queryOne<{
      id: string;
      user_id: string;
      plan_id: string;
    }>(`SELECT id, user_id, plan_id FROM subscriptions WHERE id = ?`, data.subscriptionId);

    if (!sub) {
      return NextResponse.json({ error: 'Subscription not found.' }, { status: 404 });
    }

    // If called from browser sandbox, verify session matches or webhook secret header matches
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const sigHeader = req.headers.get('stripe-signature');
    const sessionUser = await getSessionUser();
    if (webhookSecret && sigHeader !== webhookSecret && sessionUser?.id !== sub.user_id && sessionUser?.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized webhook signature.' }, { status: 401 });
    }

    if (type === 'checkout.session.completed') {
      const plan = queryOne<{ price_aud_cents: number; code: string }>(
        `SELECT price_aud_cents, code FROM subscription_plans WHERE id = ?`,
        sub.plan_id
      );
      const amount = data.amountAudCents ?? plan?.price_aud_cents ?? 0;
      const invoiceNumber = `KP-AU-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      withTransaction(() => {
        // Cancel prior active subscriptions for this user before activating the new tier
        executeSql(
          `UPDATE subscriptions SET status = 'cancelled' WHERE user_id = ? AND id != ? AND status = 'active'`,
          sub.user_id,
          sub.id
        );
        executeSql(
          `UPDATE subscriptions
           SET status = 'active',
               current_period_start = datetime('now'),
               current_period_end = datetime('now', '+30 days')
           WHERE id = ?`,
          sub.id
        );
        executeSql(
          `INSERT INTO payments (id, subscription_id, user_id, amount_aud_cents, currency, status, stripe_event_id, invoice_number)
           VALUES (?, ?, ?, ?, 'AUD', 'succeeded', ?, ?)`,
          crypto.randomUUID(),
          sub.id,
          sub.user_id,
          amount,
          eventId,
          invoiceNumber
        );
      });

      logAudit({
        actorUserId: sub.user_id,
        actorRole: 'system_webhook',
        action: 'billing.subscription_activated',
        entityType: 'subscriptions',
        entityId: sub.id,
        metadata: { eventId, invoiceNumber, amountAudCents: amount, planCode: plan?.code },
      });

      return NextResponse.json({
        received: true,
        status: 'active',
        invoiceNumber,
        entitlements: getParentEntitlements(sub.user_id),
      });
    }

    if (type === 'customer.subscription.deleted') {
      executeSql(`UPDATE subscriptions SET status = 'cancelled' WHERE id = ?`, sub.id);
      logAudit({
        actorUserId: sub.user_id,
        actorRole: 'system_webhook',
        action: 'billing.subscription_cancelled',
        entityType: 'subscriptions',
        entityId: sub.id,
        metadata: { eventId },
      });
      return NextResponse.json({ received: true, status: 'cancelled' });
    }

    executeSql(`UPDATE subscriptions SET status = 'past_due' WHERE id = ?`, sub.id);
    return NextResponse.json({ received: true, status: 'past_due' });
  } catch (err) {
    console.error('Webhook error:', err);
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 });
  }
}
