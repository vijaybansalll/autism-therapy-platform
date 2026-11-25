import { NextResponse } from 'next/server';
import { ensureSeeded } from '@/db/seed';
import { queryAll } from '@/db/client';

export async function GET() {
  await ensureSeeded();
  const plans = queryAll<{
    id: string;
    code: string;
    name: string;
    description: string;
    price_aud_cents: number;
    billing_interval: string;
    features_json: string;
    includes_live_sessions: number;
    includes_ai_assistant: number;
    includes_practice_review: number;
    max_children: number;
  }>(
    `SELECT id, code, name, description, price_aud_cents, billing_interval, features_json,
            includes_live_sessions, includes_ai_assistant, includes_practice_review, max_children
     FROM subscription_plans WHERE active = 1 ORDER BY price_aud_cents ASC`
  );

  return NextResponse.json({
    plans: plans.map((p) => ({
      ...p,
      features: JSON.parse(p.features_json || '[]') as string[],
    })),
  });
}
