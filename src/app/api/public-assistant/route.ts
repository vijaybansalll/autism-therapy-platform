import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { queryAll } from '@/db/client';

const publicAskSchema = z.object({
  question: z.string().min(2).max(400),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const body = await req.json();
  const parsed = publicAskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please enter a platform question.' }, { status: 400 });
  }

  const q = parsed.data.question.toLowerCase();

  if (/\b(diagnos|medic|prescrib|cure|self[- ]harm|emergency|prognos)\b/i.test(q)) {
    return NextResponse.json({
      answer:
        'This public assistant only answers general platform questions (plans, privacy, consent, and how the service works). For clinical advice or child-specific questions, please register to connect with an AHPRA-registered therapist (or call 000 in an emergency).',
    });
  }

  const plans = queryAll<{ name: string; price_aud_cents: number }>(
    `SELECT name, price_aud_cents FROM subscription_plans WHERE active = 1 ORDER BY price_aud_cents ASC`
  );

  if (/\b(price|cost|plan|subscri|ndis|aud|pay|billing|cancel)\b/.test(q)) {
    const planList = plans
      .map((p) => `${p.name} ($${(p.price_aud_cents / 100).toFixed(0)} AUD/mo)`)
      .join(', ');
    return NextResponse.json({
      answer: `We offer three Australian plans: ${planList}. Every payment generates an itemised AUD tax invoice suitable for NDIS self-managed or plan-managed claiming, and you can cancel renewal anytime from your Billing page.`,
    });
  }

  if (/\b(privacy|consent|camera|mic|record|data|withdraw|australia|app)\b/.test(q)) {
    return NextResponse.json({
      answer:
        'KinderPath AU is designed around the Australian Privacy Act (APPs) with Sydney (ap-southeast-2) data residency. You control 6 independent consents (therapy, AI text, voice, camera, private storage, and therapist sharing) and can withdraw any optional consent at any time. Cameras and microphones never activate silently.',
    });
  }

  if (/\b(video|ai|therapist|live|telehealth|how.*work)\b/.test(q)) {
    return NextResponse.json({
      answer:
        'All therapy videos are reviewed and clinically approved by an Australian-registered therapist before parents can watch them or before the AI assistant can cite them. Guided Care and Comprehensive plans also include LiveKit telehealth sessions and therapist review of home-practice activities.',
    });
  }

  return NextResponse.json({
    answer:
      'KinderPath Australia guides families through a 9-step journey: Register, Add Child Profile, Set Granular Consents, Subscribe, and access therapist-approved videos, grounded voice/text AI coaching, live telehealth sessions, and separated therapist progress reviews. Ask about plans, NDIS invoices, consent, or clinical safety!',
  });
}
