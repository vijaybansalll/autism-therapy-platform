import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryOne } from '@/db/client';
import { hashPassword } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const recoverSchema = z.object({
  email: z.string().email(),
  newPassword: z.string().min(8).optional(),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const body = await req.json();
  const parsed = recoverSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid email is required.' }, { status: 400 });
  }

  const emailLower = parsed.data.email.trim().toLowerCase();
  const user = queryOne<{ id: string; role: string }>(
    `SELECT id, role FROM users WHERE email = ?`,
    emailLower
  );

  // If newPassword provided (sandbox recovery confirmation), update hash
  if (user && parsed.data.newPassword) {
    const hash = await hashPassword(parsed.data.newPassword);
    executeSql(`UPDATE users SET password_hash = ? WHERE id = ?`, hash, user.id);
    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'auth.password_recovered',
      entityType: 'users',
      entityId: user.id,
    });
    return NextResponse.json({
      ok: true,
      message: 'Password has been updated. You can now sign in with your new password.',
    });
  }

  return NextResponse.json({
    ok: true,
    message:
      'If an account exists for that email, a verification link has been issued (sandbox: enter a new password below to complete reset).',
  });
}
