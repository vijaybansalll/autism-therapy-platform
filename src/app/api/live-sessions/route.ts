import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryAll, queryOne } from '@/db/client';
import {
  canAccessChild,
  getParentEntitlements,
  hasChildConsent,
  requireAuth,
} from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const bookSessionSchema = z.object({
  childId: z.string().min(1),
  title: z.string().min(3).max(120),
  scheduledAt: z.string().min(5),
  durationMinutes: z.coerce.number().int().min(15).max(90).default(45),
});

const updateSessionSchema = z.object({
  sessionId: z.string().min(1),
  status: z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']).optional(),
  attendanceStatus: z.enum(['pending', 'attended', 'missed']).optional(),
  sessionNotes: z.string().max(1500).optional(),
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

  let sessions = [];
  if (user.role === 'parent') {
    sessions = queryAll(
      `SELECT ls.*, cp.first_name AS child_name, u.full_name AS therapist_name, t.ahpra_registration
       FROM live_sessions ls
       JOIN child_profiles cp ON cp.id = ls.child_id
       JOIN users u ON u.id = ls.therapist_user_id
       LEFT JOIN therapists t ON t.user_id = u.id
       WHERE ls.parent_user_id = ? ${childId ? 'AND ls.child_id = ?' : ''}
       ORDER BY ls.scheduled_at DESC`,
      ...(childId ? [user.id, childId] : [user.id])
    );
  } else if (user.role === 'therapist') {
    sessions = queryAll(
      `SELECT ls.*, cp.first_name AS child_name, p.full_name AS parent_name
       FROM live_sessions ls
       JOIN child_profiles cp ON cp.id = ls.child_id
       JOIN users p ON p.id = ls.parent_user_id
       WHERE ls.therapist_user_id = ?
       ORDER BY ls.scheduled_at DESC`,
      user.id
    );
  } else {
    sessions = queryAll(
      `SELECT ls.*, cp.first_name AS child_name, u.full_name AS therapist_name, p.full_name AS parent_name
       FROM live_sessions ls
       JOIN child_profiles cp ON cp.id = ls.child_id
       JOIN users u ON u.id = ls.therapist_user_id
       JOIN users p ON p.id = ls.parent_user_id
       ORDER BY ls.scheduled_at DESC`
    );
  }

  return NextResponse.json({ sessions });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['parent', 'therapist', 'admin']);
  if (auth.error) return auth.error;
  const { user } = auth;

  const body = await req.json();
  const parsed = bookSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid session booking payload.' }, { status: 400 });
  }

  const { childId, title, scheduledAt, durationMinutes } = parsed.data;
  if (!canAccessChild(user, childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const child = queryOne<{ parent_user_id: string }>(
    `SELECT parent_user_id FROM child_profiles WHERE id = ?`,
    childId
  );
  if (!child) {
    return NextResponse.json({ error: 'Child not found.' }, { status: 404 });
  }

  if (user.role === 'parent') {
    const entitlements = getParentEntitlements(user.id);
    if (!entitlements.hasActiveSubscription || !entitlements.includesLiveSessions) {
      return NextResponse.json(
        { error: 'Live telehealth sessions require the Guided Care or Comprehensive Family plan.' },
        { status: 403 }
      );
    }
    if (!hasChildConsent(childId, 'therapy_services')) {
      return NextResponse.json(
        { error: 'Core Therapy Services consent is required to book sessions.' },
        { status: 403 }
      );
    }
  }

  const assignment = queryOne<{ therapist_user_id: string }>(
    `SELECT therapist_user_id FROM therapist_assignments WHERE child_id = ? AND status = 'active' LIMIT 1`,
    childId
  );
  if (!assignment) {
    return NextResponse.json({ error: 'No therapist assigned to this child yet.' }, { status: 400 });
  }

  const sessionId = crypto.randomUUID();
  const roomName = `kp-room-${childId.slice(0, 6)}-${crypto.randomBytes(3).toString('hex')}`;

  executeSql(
    `INSERT INTO live_sessions (id, child_id, therapist_user_id, parent_user_id, title, scheduled_at, duration_minutes, livekit_room_name, status, attendance_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', 'pending')`,
    sessionId,
    childId,
    assignment.therapist_user_id,
    child.parent_user_id,
    title.trim(),
    scheduledAt,
    durationMinutes,
    roomName
  );

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'live_session.booked',
    entityType: 'live_sessions',
    entityId: sessionId,
    metadata: { childId, scheduledAt, roomName },
  });

  return NextResponse.json({ id: sessionId, roomName, status: 'scheduled' }, { status: 201 });
}

export async function PATCH(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const body = await req.json();
  const parsed = updateSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid session update.' }, { status: 400 });
  }

  const session = queryOne<{ id: string; child_id: string }>(
    `SELECT id, child_id FROM live_sessions WHERE id = ?`,
    parsed.data.sessionId
  );
  if (!session || !canAccessChild(user, session.child_id)) {
    return NextResponse.json({ error: 'Session not found or forbidden.' }, { status: 404 });
  }

  executeSql(
    `UPDATE live_sessions
     SET status = COALESCE(?, status),
         attendance_status = COALESCE(?, attendance_status),
         session_notes = COALESCE(?, session_notes)
     WHERE id = ?`,
    parsed.data.status ?? null,
    parsed.data.attendanceStatus ?? null,
    user.role !== 'parent' ? (parsed.data.sessionNotes ?? null) : null,
    session.id
  );

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'live_session.updated',
    entityType: 'live_sessions',
    entityId: session.id,
    metadata: parsed.data,
  });

  return NextResponse.json({ ok: true, id: session.id });
}
