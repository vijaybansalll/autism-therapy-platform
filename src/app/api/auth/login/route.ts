import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { queryOne } from '@/db/client';
import {
  createSessionToken,
  setSessionCookie,
  verifyPassword,
} from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import type { UserRole } from '@/lib/types';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  await ensureSeeded();
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Valid email and password are required.' }, { status: 400 });
    }

    const emailLower = parsed.data.email.trim().toLowerCase();
    const user = queryOne<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: UserRole;
      status: string;
    }>(
      `SELECT id, email, password_hash, full_name, role, status FROM users WHERE email = ?`,
      emailLower
    );

    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }
    if (user.status !== 'active') {
      return NextResponse.json({ error: 'Account is suspended. Contact administrator.' }, { status: 403 });
    }

    const ok = await verifyPassword(parsed.data.password, user.password_hash);
    if (!ok) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const token = await createSessionToken({
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
    });
    await setSessionCookie(token);

    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'auth.login_succeeded',
      entityType: 'users',
      entityId: user.id,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Sign in failed.' }, { status: 500 });
  }
}
