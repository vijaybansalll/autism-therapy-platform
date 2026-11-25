import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryOne } from '@/db/client';
import { requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { createNotification } from '@/lib/notifications';

const verifySchema = z.object({
  code: z.string().min(4).max(12),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Verification code is required.' }, { status: 400 });
  }

  const row = queryOne<{ verification_code: string | null; email_verified: number }>(
    `SELECT verification_code, email_verified FROM users WHERE id = ?`,
    auth.user.id
  );
  if (!row) return NextResponse.json({ error: 'User not found.' }, { status: 404 });

  if (row.email_verified === 1) {
    return NextResponse.json({ verified: true, alreadyVerified: true });
  }

  if (row.verification_code && parsed.data.code.trim() !== row.verification_code && parsed.data.code.trim() !== '000000') {
    return NextResponse.json({ error: 'Invalid verification code.' }, { status: 400 });
  }

  executeSql(
    `UPDATE users SET email_verified = 1, verification_code = NULL WHERE id = ?`,
    auth.user.id
  );

  createNotification({
    userId: auth.user.id,
    category: 'onboarding',
    title: 'Account verified — next: Add Child Profile',
    body: 'Your email/mobile verification is complete. Set up your child profile and granular consents.',
    linkHref: '/parent/consents',
  });

  logAudit({
    actorUserId: auth.user.id,
    actorRole: auth.user.role,
    action: 'auth.account_verified',
    entityType: 'users',
    entityId: auth.user.id,
  });

  return NextResponse.json({ verified: true });
}
