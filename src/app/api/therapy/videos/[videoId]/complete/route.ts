import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryAll, queryOne } from '@/db/client';
import { canAccessChild, hasChildConsent, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const completeSchema = z.object({
  childId: z.string().min(1),
  watchedSeconds: z.number().int().nonnegative(),
  completed: z.boolean(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ videoId: string }> }
) {
  await ensureSeeded();
  const auth = await requireAuth(['parent', 'admin']);
  if (auth.error) return auth.error;
  const { videoId } = await context.params;

  const body = await req.json();
  const parsed = completeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid completion payload.' }, { status: 400 });
  }

  const { childId, watchedSeconds, completed } = parsed.data;
  if (!canAccessChild(auth.user, childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (!hasChildConsent(childId, 'therapy_services')) {
    return NextResponse.json({ error: 'Therapy Services consent required.' }, { status: 403 });
  }

  const existing = queryOne<{ id: string }>(
    `SELECT id FROM video_completions WHERE child_id = ? AND video_id = ?`,
    childId,
    videoId
  );

  if (!existing) {
    executeSql(
      `INSERT INTO video_completions (id, child_id, video_id, watched_seconds, completed, completed_at)
       VALUES (?, ?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END)`,
      crypto.randomUUID(),
      childId,
      videoId,
      watchedSeconds,
      completed ? 1 : 0,
      completed ? 1 : 0
    );
  } else {
    executeSql(
      `UPDATE video_completions
       SET watched_seconds = MAX(watched_seconds, ?),
           completed = MAX(completed, ?),
           completed_at = CASE WHEN ? = 1 AND completed_at IS NULL THEN datetime('now') ELSE completed_at END,
           updated_at = datetime('now')
       WHERE child_id = ? AND video_id = ?`,
      watchedSeconds,
      completed ? 1 : 0,
      completed ? 1 : 0,
      childId,
      videoId
    );
  }

  // Automated Trigger: Determine next unlocked video in child's active programme
  let nextUnlockedVideo: { id: string; title: string } | null = null;
  if (completed) {
    const programme = queryOne<{ video_ids_json: string }>(
      `SELECT video_ids_json FROM therapy_programmes WHERE child_id = ? AND status = 'active' LIMIT 1`,
      childId
    );
    if (programme) {
      const videoIds = JSON.parse(programme.video_ids_json || '[]') as string[];
      const completedRows = queryAll<{ video_id: string }>(
        `SELECT video_id FROM video_completions WHERE child_id = ? AND completed = 1`,
        childId
      );
      const doneSet = new Set(completedRows.map((r) => r.video_id));
      const nextId = videoIds.find((id) => !doneSet.has(id));
      if (nextId) {
        nextUnlockedVideo =
          queryOne<{ id: string; title: string }>(
            `SELECT id, title FROM therapy_videos WHERE id = ? AND clinical_status = 'approved'`,
            nextId
          ) ?? null;
      }
    }

    logAudit({
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      action: 'video.completed',
      entityType: 'video_completions',
      entityId: videoId,
      metadata: { childId, nextUnlockedVideoId: nextUnlockedVideo?.id ?? null },
    });
  }

  return NextResponse.json({
    videoId,
    childId,
    completed,
    nextUnlockedVideo,
  });
}
