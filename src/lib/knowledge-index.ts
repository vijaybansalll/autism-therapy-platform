import crypto from 'node:crypto';
import { executeSql, queryOne, withTransaction } from '@/db/client';
import type { VideoChapter, VideoFAQ } from './types';

/**
 * Indexes an approved therapy video into `video_knowledge`.
 * Strictly refuses indexing unless clinical_status === 'approved'.
 */
export function indexApprovedVideoKnowledge(videoId: string): number {
  const video = queryOne<{
    id: string;
    title: string;
    clinical_status: string;
    transcript: string;
    chapters_json: string;
    faqs_json: string;
    duration_seconds: number;
  }>(
    `SELECT id, title, clinical_status, transcript, chapters_json, faqs_json, duration_seconds
     FROM therapy_videos WHERE id = ?`,
    videoId
  );

  if (!video || video.clinical_status !== 'approved') {
    throw new Error('Cannot index video knowledge before explicit clinical approval.');
  }

  const chapters = JSON.parse(video.chapters_json || '[]') as VideoChapter[];
  const faqs = JSON.parse(video.faqs_json || '[]') as VideoFAQ[];
  const lines = video.transcript
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let inserted = 0;

  withTransaction(() => {
    executeSql(`DELETE FROM video_knowledge WHERE video_id = ?`, videoId);

    lines.forEach((line, idx) => {
      const startSec = chapters[idx]?.timeSec ?? Math.floor((idx * video.duration_seconds) / Math.max(1, lines.length));
      const endSec =
        chapters[idx + 1]?.timeSec ??
        Math.min(video.duration_seconds, startSec + 60);
      executeSql(
        `INSERT INTO video_knowledge (id, video_id, chunk_index, start_sec, end_sec, content, source_type)
         VALUES (?, ?, ?, ?, ?, ?, 'transcript')`,
        crypto.randomUUID(),
        videoId,
        idx,
        startSec,
        endSec,
        line
      );
      inserted++;
    });

    faqs.forEach((faq, idx) => {
      executeSql(
        `INSERT INTO video_knowledge (id, video_id, chunk_index, start_sec, end_sec, content, source_type)
         VALUES (?, ?, ?, ?, ?, ?, 'faq')`,
        crypto.randomUUID(),
        videoId,
        lines.length + idx,
        0,
        video.duration_seconds,
        `FAQ: ${faq.question} — ${faq.answer}`
      );
      inserted++;
    });
  });

  return inserted;
}
