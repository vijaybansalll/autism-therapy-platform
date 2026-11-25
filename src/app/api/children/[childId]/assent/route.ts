import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql } from '@/db/client';
import { canAccessChild, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const assentSchema = z.object({
  assentStatus: z.enum([
    'explained_and_assented',
    'parent_assisted_assent',
    'too_young_guardian_only',
  ]),
  assentNotes: z.string().max(400).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ childId: string }> }
) {
  await ensureSeeded();
  const auth = await requireAuth(['parent', 'admin', 'super_admin']);
  if (auth.error) return auth.error;
  const { childId } = await context.params;

  if (!canAccessChild(auth.user, childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = assentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid child assent payload.' }, { status: 400 });
  }

  executeSql(
    `UPDATE child_profiles SET assent_status = ?, assent_notes = COALESCE(?, assent_notes) WHERE id = ?`,
    parsed.data.assentStatus,
    parsed.data.assentNotes?.trim() ?? null,
    childId
  );

  logAudit({
    actorUserId: auth.user.id,
    actorRole: auth.user.role,
    action: 'child.assent_updated',
    entityType: 'child_profiles',
    entityId: childId,
    metadata: { assentStatus: parsed.data.assentStatus },
  });

  return NextResponse.json({ ok: true, assentStatus: parsed.data.assentStatus });
}
