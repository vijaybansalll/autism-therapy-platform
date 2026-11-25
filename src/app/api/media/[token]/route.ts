import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { ensureSeeded } from '@/db/seed';
import { getMediaRoot, queryOne } from '@/db/client';
import { canAccessChild, getSessionUser } from '@/lib/auth';
import { verifySignedMediaToken } from '@/lib/signed-url';

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  await ensureSeeded();
  const { token } = await context.params;
  const payload = verifySignedMediaToken(token);
  if (!payload) {
    return NextResponse.json({ error: 'Signed media token is invalid or expired.' }, { status: 401 });
  }

  const user = await getSessionUser();
  if (!user || user.id !== payload.userId) {
    return NextResponse.json({ error: 'Forbidden: token does not match active session.' }, { status: 403 });
  }

  if (payload.kind === 'practice_recording') {
    const rec = queryOne<{ child_id: string; storage_key: string | null; mime_type: string | null }>(
      `SELECT child_id, storage_key, mime_type FROM practice_recordings WHERE id = ?`,
      payload.resourceId
    );
    if (!rec || !rec.storage_key || !canAccessChild(user, rec.child_id)) {
      return NextResponse.json({ error: 'Media not found or access denied.' }, { status: 404 });
    }
    const filePath = path.join(getMediaRoot(), path.basename(rec.storage_key));
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Private media file not found.' }, { status: 404 });
    }
    const bytes = fs.readFileSync(filePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': rec.mime_type || 'video/webm',
        'Cache-Control': 'private, no-store, max-age=0',
      },
    });
  }

  return NextResponse.json({
    ok: true,
    kind: payload.kind,
    resourceId: payload.resourceId,
    expiresAt: payload.exp,
  });
}
