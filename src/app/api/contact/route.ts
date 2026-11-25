import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql } from '@/db/client';
import { logAudit } from '@/lib/audit';

const contactSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  stateTerritory: z.enum(['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT']).default('VIC'),
  topic: z.string().min(2).max(80),
  message: z.string().min(5).max(1500),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const body = await req.json();
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please complete all contact fields.' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  executeSql(
    `INSERT INTO contact_enquiries (id, full_name, email, state_territory, topic, message)
     VALUES (?, ?, ?, ?, ?, ?)`,
    id,
    parsed.data.fullName.trim(),
    parsed.data.email.trim().toLowerCase(),
    parsed.data.stateTerritory,
    parsed.data.topic.trim(),
    parsed.data.message.trim()
  );

  logAudit({
    actorRole: 'public_visitor',
    action: 'public.contact_submitted',
    entityType: 'contact_enquiries',
    entityId: id,
    metadata: { stateTerritory: parsed.data.stateTerritory, topic: parsed.data.topic },
  });

  return NextResponse.json({
    id,
    message: 'Thank you! Our Australian parent support team will respond within 1 business day.',
  }, { status: 201 });
}
