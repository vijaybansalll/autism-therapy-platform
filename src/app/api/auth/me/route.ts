import { NextResponse } from 'next/server';
import { ensureSeeded } from '@/db/seed';
import { queryAll, queryOne } from '@/db/client';
import {
  getChildConsentMap,
  getParentEntitlements,
  getSessionUser,
} from '@/lib/auth';

export async function GET() {
  await ensureSeeded();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null });
  }

  if (user.role === 'parent') {
    const entitlements = getParentEntitlements(user.id);
    const parentProfile = queryOne<{
      state_territory: string;
      postcode: string | null;
      ndis_participant_number: string | null;
    }>(
      `SELECT state_territory, postcode, ndis_participant_number FROM parent_profiles WHERE user_id = ?`,
      user.id
    );

    const children = queryAll<{
      id: string;
      first_name: string;
      age_years: number;
      relationship: string;
      communication_style: string;
      sensory_preferences: string;
      support_goals: string;
      created_at: string;
    }>(
      `SELECT id, first_name, age_years, relationship, communication_style, sensory_preferences, support_goals, created_at
       FROM child_profiles WHERE parent_user_id = ? ORDER BY created_at ASC`,
      user.id
    ).map((c) => ({
      ...c,
      consents: getChildConsentMap(c.id),
    }));

    return NextResponse.json({
      user,
      parentProfile: parentProfile ?? null,
      entitlements,
      children,
    });
  }

  if (user.role === 'therapist') {
    const therapistProfile = queryOne<{
      ahpra_registration: string;
      specialty: string;
      bio: string;
      state_territory: string;
    }>(
      `SELECT ahpra_registration, specialty, bio, state_territory FROM therapists WHERE user_id = ?`,
      user.id
    );
    return NextResponse.json({ user, therapistProfile: therapistProfile ?? null });
  }

  return NextResponse.json({ user });
}
