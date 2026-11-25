import { NextResponse } from 'next/server';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryAll } from '@/db/client';
import { requireAuth } from '@/lib/auth';

export async function GET() {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const notifications = queryAll(
    `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`,
    auth.user.id
  );
  return NextResponse.json({ notifications });
}

export async function PATCH() {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  executeSql(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`, auth.user.id);
  return NextResponse.json({ ok: true });
}
