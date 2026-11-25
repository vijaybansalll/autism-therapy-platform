import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryOne, withTransaction } from '@/db/client';
import {
  createSessionToken,
  hashPassword,
  setSessionCookie,
} from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(2),
  phone: z.string().optional(),
  stateTerritory: z.enum(['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT']).default('VIC'),
  postcode: z.string().optional(),
  ndisParticipantNumber: z.string().optional(),
  acceptTerms: z.literal(true),
  acceptPrivacy: z.literal(true),
});

export async function POST(req: Request) {
  await ensureSeeded();
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid registration details. Ensure Terms & Privacy Notice are accepted.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const emailLower = parsed.data.email.trim().toLowerCase();
    const existing = queryOne<{ id: string }>(`SELECT id FROM users WHERE email = ?`, emailLower);
    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409 }
      );
    }

    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(parsed.data.password);
    const verificationCode = String(Math.floor(100000 + Math.random() * 900000));

    withTransaction(() => {
      executeSql(
        `INSERT INTO users (id, email, password_hash, full_name, phone, role, email_verified, verification_code, terms_accepted_at, privacy_accepted_at)
         VALUES (?, ?, ?, ?, ?, 'parent', 0, ?, datetime('now'), datetime('now'))`,
        userId,
        emailLower,
        passwordHash,
        parsed.data.fullName.trim(),
        parsed.data.phone?.trim() || null,
        verificationCode
      );

      executeSql(
        `INSERT INTO parent_profiles (id, user_id, state_territory, postcode, ndis_participant_number)
         VALUES (?, ?, ?, ?, ?)`,
        crypto.randomUUID(),
        userId,
        parsed.data.stateTerritory,
        parsed.data.postcode?.trim() || null,
        parsed.data.ndisParticipantNumber?.trim() || null
      );
    });

    logAudit({
      actorUserId: userId,
      actorRole: 'parent',
      action: 'auth.parent_registered',
      entityType: 'users',
      entityId: userId,
      metadata: {
        stateTerritory: parsed.data.stateTerritory,
        privacyVersion: 'v1.2-AU-APP',
      },
    });

    const token = await createSessionToken({
      id: userId,
      email: emailLower,
      fullName: parsed.data.fullName.trim(),
      role: 'parent',
    });
    await setSessionCookie(token);

    return NextResponse.json({
      user: {
        id: userId,
        email: emailLower,
        fullName: parsed.data.fullName.trim(),
        role: 'parent',
        emailVerified: false,
      },
      sandboxVerificationCode: verificationCode,
    }, { status: 201 });
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ error: 'Registration failed.' }, { status: 500 });
  }
}
