import { NextResponse } from 'next/server';
import { ensureSeeded } from '@/db/seed';
import { queryOne } from '@/db/client';
import {
  canAccessChild,
  getParentEntitlements,
  hasChildConsent,
  requireAuth,
} from '@/lib/auth';
import { createSignedMediaToken } from '@/lib/signed-url';

export async function GET(
  req: Request,
  context: { params: Promise<{ videoId: string }> }
) {
  await ensureSeeded();
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;
  const { videoId } = await context.params;
  const { searchParams } = new URL(req.url);
  const childId = searchParams.get('childId');

  const video = queryOne<{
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
  }>(`SELECT * FROM therapy_videos WHERE id = ?`, videoId);

  if (!video) {
    return NextResponse.json({ error: 'Video not found.' }, { status: 404 });
  }

  if (user.role === 'parent') {
    if (video.clinical_status !== 'approved') {
      return NextResponse.json({ error: 'Video is not clinically approved for release.' }, { status: 403 });
    }
    const entitlements = getParentEntitlements(user.id);
    if (!entitlements.hasActiveSubscription) {
      return NextResponse.json(
        { error: 'An active subscription is required to stream therapy videos.' },
        { status: 403 }
      );
    }
    if (childId) {
      if (!canAccessChild(user, childId)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      if (!hasChildConsent(childId, 'therapy_services')) {
        return NextResponse.json(
          { error: 'Core Therapy Services consent must be granted for this child.' },
          { status: 403 }
        );
      }
    }
  }

  const playbackToken = createSignedMediaToken('therapy_video', video.id, user.id, 600);

  return NextResponse.json({
    video: {
      ...video,
      chapters: JSON.parse(video.chapters_json || '[]'),
      faqs: JSON.parse(video.faqs_json || '[]'),
    },
    signedPlaybackToken: playbackToken,
  });
}
