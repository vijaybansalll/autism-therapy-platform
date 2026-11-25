import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryAll } from '@/db/client';
import { canAccessChild, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const createProgrammeSchema = z.object({
  childId: z.string().min(1),
  title: z.string().min(3).max(120),
  goalArea: z.string().min(2).max(80),
  description: z.string().min(5).max(500),
  videoIds: z.array(z.string()).min(1),
});

export async function GET(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { searchParams } = new URL(req.url);
  const childId = searchParams.get('childId');

  if (childId && !canAccessChild(user, childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let programmes: {
    id: string;
    child_id: string;
    child_name: string;
    therapist_user_id: string;
    therapist_name: string;
    title: string;
    goal_area: string;
    description: string;
    video_ids_json: string;
    status: string;
    created_at: string;
  }[] = [];

  if (childId) {
    programmes = queryAll(
      `SELECT tp.*, cp.first_name AS child_name, u.full_name AS therapist_name
       FROM therapy_programmes tp
       JOIN child_profiles cp ON cp.id = tp.child_id
       JOIN users u ON u.id = tp.therapist_user_id
       WHERE tp.child_id = ?
       ORDER BY tp.created_at DESC`,
      childId
    );
  } else if (user.role === 'parent') {
    programmes = queryAll(
      `SELECT tp.*, cp.first_name AS child_name, u.full_name AS therapist_name
       FROM therapy_programmes tp
       JOIN child_profiles cp ON cp.id = tp.child_id
       JOIN users u ON u.id = tp.therapist_user_id
       WHERE cp.parent_user_id = ?
       ORDER BY tp.created_at DESC`,
      user.id
    );
  } else if (user.role === 'therapist') {
    programmes = queryAll(
      `SELECT tp.*, cp.first_name AS child_name, u.full_name AS therapist_name
       FROM therapy_programmes tp
       JOIN child_profiles cp ON cp.id = tp.child_id
       JOIN therapist_assignments ta ON ta.child_id = cp.id
       JOIN users u ON u.id = tp.therapist_user_id
       WHERE ta.therapist_user_id = ? AND ta.status = 'active'
       ORDER BY tp.created_at DESC`,
      user.id
    );
  } else {
    programmes = queryAll(
      `SELECT tp.*, cp.first_name AS child_name, u.full_name AS therapist_name
       FROM therapy_programmes tp
       JOIN child_profiles cp ON cp.id = tp.child_id
       JOIN users u ON u.id = tp.therapist_user_id
       ORDER BY tp.created_at DESC`
    );
  }

  return NextResponse.json({
    programmes: programmes.map((p) => ({
      ...p,
      videoIds: JSON.parse(p.video_ids_json || '[]') as string[],
    })),
  });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['therapist', 'admin']);
  if (auth.error) return auth.error;
  const { user } = auth;

  const body = await req.json();
  const parsed = createProgrammeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid programme payload.' }, { status: 400 });
  }

  const { childId, title, goalArea, description, videoIds } = parsed.data;
  if (!canAccessChild(user, childId)) {
    return NextResponse.json({ error: 'Child is not assigned to your caseload.' }, { status: 403 });
  }

  const id = crypto.randomUUID();
  executeSql(
    `INSERT INTO therapy_programmes (id, child_id, therapist_user_id, title, goal_area, description, video_ids_json, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
    id,
    childId,
    user.id,
    title.trim(),
    goalArea.trim(),
    description.trim(),
    JSON.stringify(videoIds)
  );

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'programme.created',
    entityType: 'therapy_programmes',
    entityId: id,
    metadata: { childId, title, videoCount: videoIds.length },
  });

  return NextResponse.json({ id, title, childId }, { status: 201 });
}
