import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { queryAll } from '@/db/client';
import {
  canAccessChild,
  getParentEntitlements,
  hasChildConsent,
  requireAuth,
} from '@/lib/auth';
import { processGroundedAiQuery } from '@/lib/ai-guardrails';

const askSchema = z.object({
  childId: z.string().min(1),
  videoId: z.string().optional().nullable(),
  videoTimestampSec: z.number().nonnegative().default(0),
  inputMode: z.enum(['text', 'voice']).default('text'),
  question: z.string().min(2).max(1000),
});

export async function GET(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { searchParams } = new URL(req.url);
  const childId = searchParams.get('childId');
  if (!childId || !canAccessChild(auth.user, childId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const history = queryAll(
    `SELECT ac.*, tv.title AS video_title
     FROM ai_conversations ac
     LEFT JOIN therapy_videos tv ON tv.id = ac.video_id
     WHERE ac.child_id = ?
     ORDER BY ac.created_at DESC
     LIMIT 25`,
    childId
  );

  return NextResponse.json({ history });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['parent', 'admin']);
  if (auth.error) return auth.error;
  const { user } = auth;

  const body = await req.json();
  const parsed = askSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please enter a valid question.' }, { status: 400 });
  }

  const { childId, videoId, videoTimestampSec, inputMode, question } = parsed.data;
  if (!canAccessChild(user, childId)) {
    return NextResponse.json({ error: 'Forbidden: child profile access denied.' }, { status: 403 });
  }

  if (user.role === 'parent') {
    const entitlements = getParentEntitlements(user.id);
    if (!entitlements.hasActiveSubscription || !entitlements.includesAiAssistant) {
      return NextResponse.json(
        { error: 'An active subscription plan with AI Assistant access is required.' },
        { status: 403 }
      );
    }
    if (!hasChildConsent(childId, 'ai_processing')) {
      return NextResponse.json(
        { error: 'AI Assistant consent (ai_processing) is currently withdrawn for this child. Re-enable it in Consents to continue.' },
        { status: 403 }
      );
    }
    if (inputMode === 'voice' && !hasChildConsent(childId, 'voice_interactions')) {
      return NextResponse.json(
        { error: 'Voice Interactions consent (voice_interactions) is not granted for this child.' },
        { status: 403 }
      );
    }
  }

  const result = await processGroundedAiQuery({
    parentUserId: user.id,
    childId,
    videoId: videoId ?? null,
    videoTimestampSec,
    inputMode,
    question: question.trim(),
  });

  return NextResponse.json(result);
}
