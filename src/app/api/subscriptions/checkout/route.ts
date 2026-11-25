import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryAll, queryOne } from '@/db/client';
import { getParentEntitlements, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const checkoutSchema = z.object({
  planId: z.string().min(1),
});

export async function GET() {
  await ensureSeeded();
  const auth = await requireAuth(['parent', 'admin']);
  if (auth.error) return auth.error;

  const entitlements = getParentEntitlements(auth.user.id);
  const subscriptions = queryAll(
    `SELECT s.*, sp.name AS plan_name, sp.code AS plan_code, sp.price_aud_cents
     FROM subscriptions s
     JOIN subscription_plans sp ON sp.id = s.plan_id
     WHERE s.user_id = ?
     ORDER BY s.created_at DESC`,
    auth.user.id
  );
  const payments = queryAll(
    `SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC`,
    auth.user.id
  );

  return NextResponse.json({ entitlements, subscriptions, payments });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['parent']);
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid planId is required.' }, { status: 400 });
  }

  const plan = queryOne<{
    id: string;
    code: string;
    name: string;
    price_aud_cents: number;
  }>(
    `SELECT id, code, name, price_aud_cents FROM subscription_plans WHERE id = ? AND active = 1`,
    parsed.data.planId
  );

  if (!plan) {
    return NextResponse.json({ error: 'Subscription plan not found.' }, { status: 404 });
  }

  const subscriptionId = crypto.randomUUID();
  const stripeSubId = `sub_au_${crypto.randomBytes(6).toString('hex')}`;
  const stripeCustomerId = `cus_au_${auth.user.id.slice(0, 8)}`;

  executeSql(
    `INSERT INTO subscriptions (id, user_id, plan_id, status, stripe_customer_id, stripe_subscription_id)
     VALUES (?, ?, ?, 'pending', ?, ?)`,
    subscriptionId,
    auth.user.id,
    plan.id,
    stripeCustomerId,
    stripeSubId
  );

  logAudit({
    actorUserId: auth.user.id,
    actorRole: 'parent',
    action: 'billing.checkout_initiated',
    entityType: 'subscriptions',
    entityId: subscriptionId,
    metadata: { planId: plan.id, planCode: plan.code, amountAudCents: plan.price_aud_cents },
  });

  // Return checkout session info to be confirmed via /api/webhooks/stripe
  return NextResponse.json({
    checkoutSessionId: `cs_au_${crypto.randomBytes(8).toString('hex')}`,
    subscriptionId,
    plan,
    webhookPayload: {
      eventId: `evt_au_${crypto.randomBytes(6).toString('hex')}`,
      type: 'checkout.session.completed',
      data: {
        subscriptionId,
        userId: auth.user.id,
        planId: plan.id,
        amountAudCents: plan.price_aud_cents,
      },
    },
  });
}
