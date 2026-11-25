import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { queryAll, queryOne } from '@/db/client';
import { isAdminRole, type ConsentType, type SessionUser, type UserRole } from './types';

const COOKIE_NAME = 'kp_session';

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || 'kinderpath-au-dev-secret-change-in-production-32bytes';
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.FORCE_HTTPS_COOKIES === 'true',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getSecretKey());
    const userId = payload.sub;
    if (!userId) return null;

    const row = queryOne<{
      id: string;
      email: string;
      full_name: string;
      role: UserRole;
      phone: string | null;
      email_verified: number;
      status: string;
      created_at: string;
    }>(
      `SELECT id, email, full_name, role, phone, email_verified, status, created_at
       FROM users WHERE id = ?`,
      userId
    );

    if (!row || row.status !== 'active') return null;

    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      phone: row.phone,
      verifiedAt: row.email_verified ? row.created_at : null,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(allowedRoles?: UserRole[]): Promise<
  | { user: SessionUser; error?: never }
  | { user?: never; error: Response }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      error: Response.json(
        { error: 'Authentication required. Please sign in.' },
        { status: 401 }
      ),
    };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      error: Response.json(
        { error: 'Forbidden: insufficient role permissions.' },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export function canAccessChild(user: SessionUser, childId: string): boolean {
  if (isAdminRole(user.role)) return true;
  if (user.role === 'parent') {
    const child = queryOne<{ id: string }>(
      `SELECT id FROM child_profiles WHERE id = ? AND parent_user_id = ?`,
      childId,
      user.id
    );
    return Boolean(child);
  }
  if (user.role === 'therapist') {
    const assignment = queryOne<{ id: string }>(
      `SELECT id FROM therapist_assignments
       WHERE child_id = ? AND therapist_user_id = ? AND status = 'active'`,
      childId,
      user.id
    );
    return Boolean(assignment);
  }
  return false;
}

export function getChildConsentMap(childId: string): Record<ConsentType, boolean> {
  const rows = queryAll<{ consent_type: ConsentType; granted: number }>(
    `SELECT consent_type, granted FROM guardian_consents WHERE child_id = ?`,
    childId
  );
  const map: Record<ConsentType, boolean> = {
    therapy_services: false,
    ai_processing: false,
    voice_interactions: false,
    camera_access: false,
    recording_storage: false,
    data_sharing: false,
  };
  for (const r of rows) {
    map[r.consent_type] = r.granted === 1;
  }
  return map;
}

export function hasChildConsent(childId: string, consentType: ConsentType): boolean {
  const row = queryOne<{ granted: number }>(
    `SELECT granted FROM guardian_consents WHERE child_id = ? AND consent_type = ?`,
    childId,
    consentType
  );
  return row?.granted === 1;
}

export interface UserEntitlements {
  hasActiveSubscription: boolean;
  planCode: string | null;
  planName: string | null;
  includesAiAssistant: boolean;
  includesLiveSessions: boolean;
  includesPracticeReview: boolean;
  maxChildren: number;
}

export function getParentEntitlements(parentUserId: string): UserEntitlements {
  const row = queryOne<{
    code: string;
    name: string;
    includes_ai_assistant: number;
    includes_live_sessions: number;
    includes_practice_review: number;
    max_children: number;
  }>(
    `SELECT sp.code, sp.name, sp.includes_ai_assistant, sp.includes_live_sessions,
            sp.includes_practice_review, sp.max_children
     FROM subscriptions s
     JOIN subscription_plans sp ON sp.id = s.plan_id
     WHERE s.user_id = ? AND s.status = 'active'
     ORDER BY s.created_at DESC
     LIMIT 1`,
    parentUserId
  );

  if (!row) {
    return {
      hasActiveSubscription: false,
      planCode: null,
      planName: null,
      includesAiAssistant: false,
      includesLiveSessions: false,
      includesPracticeReview: false,
      maxChildren: 0,
    };
  }

  return {
    hasActiveSubscription: true,
    planCode: row.code,
    planName: row.name,
    includesAiAssistant: row.includes_ai_assistant === 1,
    includesLiveSessions: row.includes_live_sessions === 1,
    includesPracticeReview: row.includes_practice_review === 1,
    maxChildren: row.max_children,
  };
}
