import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryAll } from '@/db/client';
import { canAccessChild, getChildConsentMap, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { CONSENT_CATALOG, type ConsentType } from '@/lib/types';

const consentUpdateSchema = z.object({
  consentType: z.enum([
    'therapy_services',
    'ai_processing',
    'voice_interactions',
    'camera_access',
    'recording_storage',
    'data_sharing',
  ]),
  granted: z.boolean(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ childId: string }> }
) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { childId } = await context.params;

  if (!canAccessChild(auth.user, childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const rows = queryAll<{
    consent_type: ConsentType;
    granted: number;
    version: string;
    granted_at: string | null;
    withdrawn_at: string | null;
    updated_at: string;
  }>(
    `SELECT consent_type, granted, version, granted_at, withdrawn_at, updated_at
     FROM guardian_consents WHERE child_id = ?`,
    childId
  );

  return NextResponse.json({
    childId,
    consents: getChildConsentMap(childId),
    records: rows,
    catalog: CONSENT_CATALOG,
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ childId: string }> }
) {
  await ensureSeeded();
  const auth = await requireAuth(['parent', 'admin']);
  if (auth.error) return auth.error;
  const { childId } = await context.params;

  if (!canAccessChild(auth.user, childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = consentUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid consent payload.' }, { status: 400 });
  }

  const { consentType, granted } = parsed.data;
  const nowClause = granted ? `granted_at = datetime('now'), withdrawn_at = NULL` : `withdrawn_at = datetime('now')`;

  const existing = queryAll<{ id: string }>(
    `SELECT id FROM guardian_consents WHERE child_id = ? AND consent_type = ?`,
    childId,
    consentType
  );

  if (existing.length === 0) {
    executeSql(
      `INSERT INTO guardian_consents (id, child_id, parent_user_id, consent_type, granted, version, ${
        granted ? 'granted_at' : 'withdrawn_at'
      }) VALUES (?, ?, ?, ?, ?, 'v1.2-AU-APP', datetime('now'))`,
      crypto.randomUUID(),
      childId,
      auth.user.id,
      consentType,
      granted ? 1 : 0
    );
  } else {
    executeSql(
      `UPDATE guardian_consents
       SET granted = ?, version = 'v1.2-AU-APP', ${nowClause}, updated_at = datetime('now')
       WHERE child_id = ? AND consent_type = ?`,
      granted ? 1 : 0,
      childId,
      consentType
    );
  }

  // Automated trigger: instantly logs consent grant/withdrawal and toggles feature access
  logAudit({
    actorUserId: auth.user.id,
    actorRole: auth.user.role,
    action: granted ? 'consent.granted' : 'consent.withdrawn',
    entityType: 'guardian_consents',
    entityId: childId,
    metadata: {
      consentType,
      granted,
      version: 'v1.2-AU-APP',
    },
  });

  return NextResponse.json({
    childId,
    consentType,
    granted,
    consents: getChildConsentMap(childId),
  });
}
