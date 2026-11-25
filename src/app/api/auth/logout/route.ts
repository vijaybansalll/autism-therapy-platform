import { NextResponse } from 'next/server';
import { clearSessionCookie, getSessionUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

export async function POST() {
  const user = await getSessionUser();
  if (user) {
    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'auth.logout',
      entityType: 'users',
      entityId: user.id,
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
