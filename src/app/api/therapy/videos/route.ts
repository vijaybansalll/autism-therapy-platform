import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSeeded } from '@/db/seed';
import { executeSql, queryAll } from '@/db/client';
import { requireAuth } from '@/lib/auth';
import { generateDraftVideoPreparation } from '@/lib/ai-guardrails';
import { logAudit } from '@/lib/audit';

const uploadVideoSchema = z.object({
  title: z.string().min(3).max(120),
  category: z.string().min(2).max(60),
  targetAudience: z.string().min(2).max(120),
  durationSeconds: z.coerce.number().int().min(30).max(3600).default(150),
  rawNotes: z.string().optional(),
});

export async function GET(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { searchParams } = new URL(req.url);
  const childId = searchParams.get('childId');

  // Parents only ever see clinically approved videos!
  const whereClause =
    user.role === 'parent' ? `WHERE tv.clinical_status = 'approved'` : '';

  const videos = queryAll<{
    id: string;
    title: string;
    category: string;
    target_audience: string;
    duration_seconds: number;
    mux_asset_id: string;
    playback_key: string;
    summary: string;
    transcript: string;
    chapters_json: string;
    faqs_json: string;
    clinical_status: string;
    approved_at: string | null;
    clinical_notes: string | null;
    created_at: string;
    knowledge_chunks: number;
  }>(
    `SELECT tv.*,
            (SELECT COUNT(*) FROM video_knowledge vk WHERE vk.video_id = tv.id) AS knowledge_chunks
     FROM therapy_videos tv
     ${whereClause}
     ORDER BY tv.created_at DESC`
  );

  let completionMap: Record<string, { watched_seconds: number; completed: number }> = {};
  if (childId) {
    const completions = queryAll<{
      video_id: string;
      watched_seconds: number;
      completed: number;
    }>(
      `SELECT video_id, watched_seconds, completed FROM video_completions WHERE child_id = ?`,
      childId
    );
    for (const c of completions) {
      completionMap[c.video_id] = {
        watched_seconds: c.watched_seconds,
        completed: c.completed,
      };
    }
  }

  return NextResponse.json({
    videos: videos.map((v) => ({
      ...v,
      chapters: JSON.parse(v.chapters_json || '[]'),
      faqs: JSON.parse(v.faqs_json || '[]'),
      completion: completionMap[v.id] ?? { watched_seconds: 0, completed: 0 },
    })),
  });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const auth = await requireAuth(['therapist', 'admin']);
  if (auth.error) return auth.error;
  const { user } = auth;

  const body = await req.json();
  const parsed = uploadVideoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid video upload metadata.', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { title, category, targetAudience, durationSeconds, rawNotes } = parsed.data;
  const videoId = crypto.randomUUID();
  const muxAssetId = `mux_asset_${crypto.randomBytes(5).toString('hex')}`;
  const playbackKey = `vid_${crypto.randomBytes(4).toString('hex')}`;

  // Step 2 of Video Publishing Flow: Automated Preparation (Draft Transcript, Summary, Chapters, FAQs)
  // NOT indexed into video_knowledge until explicit therapist clinical approval!
  const prep = generateDraftVideoPreparation({
    title,
    category,
    targetAudience,
    durationSeconds,
    rawNotes,
  });

  executeSql(
    `INSERT INTO therapy_videos
     (id, title, category, target_audience, duration_seconds, mux_asset_id, playback_key, summary, transcript, chapters_json, faqs_json, clinical_status, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?)`,
    videoId,
    title.trim(),
    category.trim(),
    targetAudience.trim(),
    durationSeconds,
    muxAssetId,
    playbackKey,
    prep.summary,
    prep.transcript,
    JSON.stringify(prep.chapters),
    JSON.stringify(prep.faqs),
    user.id
  );

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'video.uploaded_and_prepared',
    entityType: 'therapy_videos',
    entityId: videoId,
    metadata: { title, clinicalStatus: 'pending_review', indexedInRag: false },
  });

  return NextResponse.json(
    {
      videoId,
      clinicalStatus: 'pending_review',
      indexedInRag: false,
      preparation: prep,
    },
    { status: 201 }
  );
}
