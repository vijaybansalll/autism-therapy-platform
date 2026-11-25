import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryAll, queryOne, withTransaction } from '@/db/client';
import { getChildConsentMap, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { CONSENT_CATALOG, isAdminRole } from '@/lib/types';

const createChildSchema = z.object({
  firstName: z.string().min(1).max(60),
  ageYears: z.coerce.number().int().min(1).max(18),
  relationship: z.string().min(2).max(80),
  communicationStyle: z.string().min(2).max(300),
  sensoryPreferences: z.string().min(2).max(300),
  supportGoals: z.string().min(2).max(400),
  assentStatus: z
    .enum(['explained_and_assented', 'parent_assisted_assent', 'too_young_guardian_only'])
    .default('parent_assisted_assent'),
  assentNotes: z.string().max(400).optional(),
});

export async function GET() {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  let rows: {
    id: string;
    parent_user_id: string;
    first_name: string;
    age_years: number;
    relationship: string;
    communication_style: string;
    sensory_preferences: string;
    support_goals: string;
    assent_status: string;
    assent_notes: string;
    created_at: string;
    parent_name?: string;
  }[] = [];

  if (user.role === 'parent') {
    rows = queryAll(
      `SELECT id, parent_user_id, first_name, age_years, relationship, communication_style,
              sensory_preferences, support_goals, assent_status, assent_notes, created_at
       FROM child_profiles WHERE parent_user_id = ? ORDER BY created_at ASC`,
      user.id
    );
  } else if (user.role === 'therapist') {
    rows = queryAll(
      `SELECT cp.id, cp.parent_user_id, cp.first_name, cp.age_years, cp.relationship,
              cp.communication_style, cp.sensory_preferences, cp.support_goals, cp.assent_status, cp.assent_notes, cp.created_at,
              u.full_name AS parent_name
       FROM child_profiles cp
       JOIN therapist_assignments ta ON ta.child_id = cp.id
       JOIN users u ON u.id = cp.parent_user_id
       WHERE ta.therapist_user_id = ? AND ta.status = 'active'
       ORDER BY cp.created_at ASC`,
      user.id
    );
  } else if (isAdminRole(user.role)) {
    rows = queryAll(
      `SELECT cp.id, cp.parent_user_id, cp.first_name, cp.age_years, cp.relationship,
              cp.communication_style, cp.sensory_preferences, cp.support_goals, cp.assent_status, cp.assent_notes, cp.created_at,
              u.full_name AS parent_name
       FROM child_profiles cp
       JOIN users u ON u.id = cp.parent_user_id
       ORDER BY cp.created_at DESC`
    );
  } else {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const enriched = rows.map((child) => {
    const therapist = queryOne<{
      full_name: string;
      specialty: string;
      availability_summary: string;
      user_id: string;
    }>(
      `SELECT u.full_name, t.specialty, t.availability_summary, u.id AS user_id
       FROM therapist_assignments ta
       JOIN users u ON u.id = ta.therapist_user_id
       LEFT JOIN therapists t ON t.user_id = u.id
       WHERE ta.child_id = ? AND ta.status = 'active' LIMIT 1`,
      child.id
    );
    return {
      ...child,
      consents: getChildConsentMap(child.id),
      assignedTherapist: therapist ?? null,
    };
  });

  return NextResponse.json({ children: enriched });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['parent', 'admin', 'super_admin']);
  if (auth.error) return auth.error;
  const { user } = auth;

  try {
    const body = await req.json();
    const parsed = createChildSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete all child profile fields.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const childId = crypto.randomUUID();
    const primaryTherapist = queryOne<{ user_id: string }>(
      `SELECT user_id FROM therapists WHERE active = 1 ORDER BY created_at ASC LIMIT 1`
    );

    withTransaction(() => {
      executeSql(
        `INSERT INTO child_profiles
         (id, parent_user_id, first_name, age_years, relationship, communication_style, sensory_preferences, support_goals, assent_status, assent_notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        childId,
        user.id,
        parsed.data.firstName.trim(),
        parsed.data.ageYears,
        parsed.data.relationship.trim(),
        parsed.data.communicationStyle.trim(),
        parsed.data.sensoryPreferences.trim(),
        parsed.data.supportGoals.trim(),
        parsed.data.assentStatus,
        parsed.data.assentNotes?.trim() || ''
      );

      for (const item of CONSENT_CATALOG) {
        executeSql(
          `INSERT INTO guardian_consents (id, child_id, parent_user_id, consent_type, granted, version)
           VALUES (?, ?, ?, ?, 0, 'v1.2-AU-APP')`,
          crypto.randomUUID(),
          childId,
          user.id,
          item.type
        );
      }

      if (primaryTherapist) {
        executeSql(
          `INSERT INTO therapist_assignments (id, therapist_user_id, child_id, assigned_by, status)
           VALUES (?, ?, ?, ?, 'active')`,
          crypto.randomUUID(),
          primaryTherapist.user_id,
          childId,
          user.id
        );

        const approvedVideos = queryAll<{ id: string }>(
          `SELECT id FROM therapy_videos WHERE clinical_status = 'approved' LIMIT 3`
        );
        executeSql(
          `INSERT INTO therapy_programmes (id, child_id, therapist_user_id, title, goal_area, description, video_ids_json, status)
           VALUES (?, ?, ?, ?, 'Communication & Regulation', ?, ?, 'active')`,
          crypto.randomUUID(),
          childId,
          primaryTherapist.user_id,
          `${parsed.data.firstName.trim()}'s Starter Pathway`,
          `Initial parent-coaching pathway aligned to goals: ${parsed.data.supportGoals.trim()}`,
          JSON.stringify(approvedVideos.map((v) => v.id))
        );
      }
    });

    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'child.profile_created',
      entityType: 'child_profiles',
      entityId: childId,
      metadata: {
        firstName: parsed.data.firstName,
        ageYears: parsed.data.ageYears,
        assentStatus: parsed.data.assentStatus,
      },
    });

    return NextResponse.json(
      {
        child: {
          id: childId,
          first_name: parsed.data.firstName.trim(),
          age_years: parsed.data.ageYears,
          consents: getChildConsentMap(childId),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Create child error:', err);
    return NextResponse.json({ error: 'Unable to create child profile.' }, { status: 500 });
  }
}
