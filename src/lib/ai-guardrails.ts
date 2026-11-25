import crypto from 'node:crypto';
import { executeSql, queryAll, queryOne } from '@/db/client';
import { logAudit } from './audit';
import { createNotification } from './notifications';
import type { VideoChapter, VideoFAQ } from './types';

export interface GroundedChunk {
  id: string;
  videoId: string;
  videoTitle: string;
  startSec: number;
  endSec: number;
  content: string;
  sourceType: string;
  score: number;
}

export interface AiQueryResult {
  conversationId: string;
  answer: string;
  citations: {
    chunkId: string;
    videoId: string;
    videoTitle: string;
    startSec: number;
    timestampLabel: string;
    sourceType: string;
    excerpt: string;
  }[];
  escalated: boolean;
  escalationId: string | null;
  safetyReason: string | null;
  activeVideoTitle: string | null;
  capturedTimestampSec: number;
}

const CLINICAL_BOUNDARY_PATTERNS: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\b(diagnos(e|is|ing)|does (he|she|they|my child) have|level (1|2|3)|autism spectrum test|assess(ment)? score|severity)\b/i,
    reason: 'Diagnostic inquiry — strictly restricted to qualified Australian clinicians.',
  },
  {
    pattern: /\b(medic(ation|ine)|risperidone|melatonin|dosage|prescrib(e|ing)|supplement|cbd oil)\b/i,
    reason: 'Medical or pharmacological inquiry — outside parent-coaching scope.',
  },
  {
    pattern: /\b(cure|will (he|she|they) ever (talk|speak|be normal)|prognosis|predict|guarantee improvement)\b/i,
    reason: 'Clinical prognosis or outcome prediction — barred by clinical safety guardrails.',
  },
  {
    pattern: /\b(self[- ]harm|suicid|hurt(ing)? (himself|herself|themselves|me)|crisis|emergency|seizure|aggressive biting)\b/i,
    reason: 'Safety or acute behavioural concern — requires immediate therapist review (or 000 in emergencies).',
  },
];

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'when',
  'how', 'why', 'can', 'does', 'should', 'child', 'video', 'about', 'into',
  'are', 'was', 'were', 'will', 'would', 'could', 'there', 'their', 'they',
]);

export function retrieveApprovedKnowledge(params: {
  question: string;
  videoId?: string | null;
  videoTimestampSec: number;
}): GroundedChunk[] {
  const tokens = tokenize(params.question);

  const rows = queryAll<{
    id: string;
    video_id: string;
    video_title: string;
    start_sec: number;
    end_sec: number;
    content: string;
    source_type: string;
  }>(
    `SELECT vk.id, vk.video_id, tv.title AS video_title, vk.start_sec, vk.end_sec, vk.content, vk.source_type
     FROM video_knowledge vk
     JOIN therapy_videos tv ON tv.id = vk.video_id
     WHERE tv.clinical_status = 'approved'`
  );

  const scored: GroundedChunk[] = rows.map((row) => {
    const haystack = `${row.video_title} ${row.content}`.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 2;
    }
    if (params.videoId && row.video_id === params.videoId) {
      score += 3;
      const mid = (row.start_sec + row.end_sec) / 2;
      const distance = Math.abs(mid - params.videoTimestampSec);
      if (params.videoTimestampSec >= row.start_sec && params.videoTimestampSec <= row.end_sec) {
        score += 4;
      } else if (distance <= 45) {
        score += 2;
      }
    }
    return {
      id: row.id,
      videoId: row.video_id,
      videoTitle: row.video_title,
      startSec: row.start_sec,
      endSec: row.end_sec,
      content: row.content,
      sourceType: row.source_type,
      score,
    };
  });

  return scored
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

async function synthesizeWithOptionalOpenAI(params: {
  question: string;
  chunks: GroundedChunk[];
  programmeContext: string;
  activeVideoTitle: string | null;
  timestampSec: number;
}): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  try {
    const contextText = params.chunks
      .map(
        (c, i) =>
          `[Source ${i + 1}: "${c.videoTitle}" @ ${formatSeconds(c.startSec)}-${formatSeconds(c.endSec)} (${c.sourceType})]\n${c.content}`
      )
      .join('\n\n');

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.1,
        max_tokens: 320,
        messages: [
          {
            role: 'system',
            content:
              'You are a parent-coaching assistant on an Australian autism therapy platform. Answer STRICTLY using the provided clinically approved sources and programme context. Never diagnose, never prescribe, never invent clinical instructions, and never predict outcomes. Cite the video title and timestamp.',
          },
          {
            role: 'user',
            content: `Active Video: ${params.activeVideoTitle ?? 'None'} at ${formatSeconds(params.timestampSec)}\nChild Programme Context: ${params.programmeContext}\n\nApproved Knowledge Sources:\n${contextText}\n\nParent Question: ${params.question}`,
          },
        ],
      }),
    });

    if (!res.ok) return null;
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return json.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

export async function processGroundedAiQuery(params: {
  parentUserId: string;
  childId: string;
  videoId?: string | null;
  videoTimestampSec: number;
  inputMode: 'text' | 'voice';
  question: string;
}): Promise<AiQueryResult> {
  const activeVideo = params.videoId
    ? queryOne<{
        id: string;
        title: string;
        clinical_status: string;
        chapters_json: string;
        faqs_json: string;
      }>(
        `SELECT id, title, clinical_status, chapters_json, faqs_json FROM therapy_videos WHERE id = ?`,
        params.videoId
      )
    : undefined;

  const assignedTherapist = queryOne<{ therapist_user_id: string }>(
    `SELECT therapist_user_id FROM therapist_assignments
     WHERE child_id = ? AND status = 'active' LIMIT 1`,
    params.childId
  );

  const programmes = queryAll<{ title: string; goal_area: string; description: string }>(
    `SELECT title, goal_area, description FROM therapy_programmes
     WHERE child_id = ? AND status = 'active'`,
    params.childId
  );
  const programmeContext =
    programmes.length > 0
      ? programmes.map((p) => `${p.title} (${p.goal_area}): ${p.description}`).join('; ')
      : 'General foundation programme';

  const boundaryMatch = CLINICAL_BOUNDARY_PATTERNS.find((b) =>
    b.pattern.test(params.question)
  );

  let escalated = false;
  let safetyReason: string | null = null;
  let answer = '';
  let usedChunks: GroundedChunk[] = [];

  if (boundaryMatch) {
    escalated = true;
    safetyReason = boundaryMatch.reason;
    answer =
      `I cannot answer clinical diagnostic, medical, prognostic, or safety-critical questions (${boundaryMatch.reason}). ` +
      `To keep your child safe and comply with Australian clinical governance, I have created a priority escalation note for your child's assigned therapist to review and respond directly.` +
      (/\b(crisis|emergency|self[- ]harm|hurt|seizure)\b/i.test(params.question)
        ? ' If anyone is in immediate danger in Australia, please call 000 right away.'
        : '');
  } else {
    const chunks = retrieveApprovedKnowledge({
      question: params.question,
      videoId: params.videoId,
      videoTimestampSec: params.videoTimestampSec,
    });

    const qTokens = tokenize(params.question);
    const relevantChunks = chunks.filter((c) => {
      const text = `${c.videoTitle} ${c.content}`.toLowerCase();
      return qTokens.some((t) => text.includes(t));
    });

    if (relevantChunks.length === 0) {
      escalated = true;
      safetyReason =
        'Query falls outside clinically approved video transcripts and therapist FAQs.';
      answer =
        `I could not find clinically approved guidance for that question in our verified video transcripts or your child's active programme. ` +
        `Rather than guessing or inventing instructions, I have escalated your question (including the active video context at ${formatSeconds(
          params.videoTimestampSec
        )}) to your assigned therapist for personalised clinical advice.`;
    } else {
      usedChunks = relevantChunks;
      const openAiAnswer = await synthesizeWithOptionalOpenAI({
        question: params.question,
        chunks: usedChunks,
        programmeContext,
        activeVideoTitle: activeVideo?.title ?? null,
        timestampSec: params.videoTimestampSec,
      });

      if (openAiAnswer) {
        answer = openAiAnswer;
      } else {
        const primary = usedChunks[0];
        const secondary = usedChunks[1];
        const tsLabel = `${formatSeconds(primary.startSec)}–${formatSeconds(primary.endSec)}`;
        let chapterNote = '';
        if (activeVideo && activeVideo.clinical_status === 'approved') {
          const chapters = JSON.parse(activeVideo.chapters_json || '[]') as VideoChapter[];
          const matchingChapter = chapters.find(
            (ch) => Math.abs(ch.timeSec - params.videoTimestampSec) <= 60
          );
          if (matchingChapter) {
            chapterNote = ` (Near chapter "${matchingChapter.title}" at ${formatSeconds(
              matchingChapter.timeSec
            )})`;
          }
        }
        answer =
          `Based strictly on our clinically approved resource **"${primary.videoTitle}"** (${tsLabel}${chapterNote}):\n\n` +
          `${primary.content}` +
          (secondary
            ? `\n\n**Related approved guidance** (*${secondary.videoTitle}* @ ${formatSeconds(
                secondary.startSec
              )}): ${secondary.content}`
            : '') +
          `\n\n*Programme alignment:* ${programmeContext}.`;
      }
    }
  }

  const conversationId = crypto.randomUUID();
  executeSql(
    `INSERT INTO ai_conversations
     (id, child_id, parent_user_id, video_id, video_timestamp_sec, input_mode, question, answer, grounded_chunk_ids_json, escalated, safety_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    conversationId,
    params.childId,
    params.parentUserId,
    params.videoId ?? null,
    Math.max(0, Math.floor(params.videoTimestampSec)),
    params.inputMode,
    params.question,
    answer,
    JSON.stringify(usedChunks.map((c) => c.id)),
    escalated ? 1 : 0,
    safetyReason
  );

  let escalationId: string | null = null;
  if (escalated) {
    escalationId = crypto.randomUUID();
    executeSql(
      `INSERT INTO ai_escalations
       (id, conversation_id, child_id, therapist_user_id, parent_user_id, video_id, video_timestamp_sec, question, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
      escalationId,
      conversationId,
      params.childId,
      assignedTherapist?.therapist_user_id ?? null,
      params.parentUserId,
      params.videoId ?? null,
      Math.max(0, Math.floor(params.videoTimestampSec)),
      params.question,
      safetyReason ?? 'Requires therapist review'
    );

    createNotification({
      userId: params.parentUserId,
      category: 'ai_escalation',
      title: 'Question routed to your therapist',
      body: 'Your question required human clinical judgement and has been sent to your assigned therapist.',
      linkHref: '/parent/progress',
    });

    if (assignedTherapist?.therapist_user_id) {
      createNotification({
        userId: assignedTherapist.therapist_user_id,
        category: 'ai_escalation',
        title: 'New AI safety escalation',
        body: `Parent query escalated: "${params.question.slice(0, 90)}"`,
        linkHref: '/therapist',
      });
    }

    logAudit({
      actorUserId: params.parentUserId,
      actorRole: 'parent',
      action: 'ai.escalation_created',
      entityType: 'ai_escalations',
      entityId: escalationId,
      metadata: {
        childId: params.childId,
        videoId: params.videoId ?? null,
        timestampSec: params.videoTimestampSec,
        reason: safetyReason,
      },
    });
  }

  logAudit({
    actorUserId: params.parentUserId,
    actorRole: 'parent',
    action: 'ai.query_processed',
    entityType: 'ai_conversations',
    entityId: conversationId,
    metadata: {
      childId: params.childId,
      inputMode: params.inputMode,
      escalated,
      groundedChunkCount: usedChunks.length,
    },
  });

  return {
    conversationId,
    answer,
    citations: usedChunks.map((c) => ({
      chunkId: c.id,
      videoId: c.videoId,
      videoTitle: c.videoTitle,
      startSec: c.startSec,
      timestampLabel: `${formatSeconds(c.startSec)}–${formatSeconds(c.endSec)}`,
      sourceType: c.sourceType,
      excerpt: c.content.slice(0, 140) + (c.content.length > 140 ? '…' : ''),
    })),
    escalated,
    escalationId,
    safetyReason,
    activeVideoTitle: activeVideo?.title ?? null,
    capturedTimestampSec: params.videoTimestampSec,
  };
}

export function generateDraftVideoPreparation(params: {
  title: string;
  category: string;
  targetAudience: string;
  durationSeconds: number;
  rawNotes?: string;
}): {
  summary: string;
  transcript: string;
  chapters: VideoChapter[];
  faqs: VideoFAQ[];
} {
  const third = Math.max(20, Math.floor(params.durationSeconds / 3));
  const summary =
    `Therapist-led home coaching module on "${params.title}" (${params.category}) designed for ${params.targetAudience}. ` +
    (params.rawNotes ? `Focus notes: ${params.rawNotes}` : 'Covers calm environment setup, clear prompting, and positive reinforcement.');

  const chapters: VideoChapter[] = [
    {
      timeSec: 0,
      title: 'Calm Setup & Sensory Readiness',
      summary: 'Preparing a quiet, low-distraction tabletop or floor space with visual supports ready.',
    },
    {
      timeSec: third,
      title: 'Step-by-Step Modelling & Prompting',
      summary: `Demonstrating ${params.category.toLowerCase()} cues with a 5-second pause before gentle gestural support.`,
    },
    {
      timeSec: third * 2,
      title: 'Natural Reinforcement & Wrap-Up',
      summary: 'Celebrating effort immediately with specific praise and transitioning smoothly to play.',
    },
  ];

  const transcript =
    `[0:00] Welcome parents and carers. In this session on ${params.title}, we start by preparing a calm, predictable environment with minimal background noise.\n` +
    `[${formatSeconds(third)}] Place the two visual cards or objects at eye level. Give one clear, short cue and wait quietly for five full seconds so your child has processing time.\n` +
    `[${formatSeconds(third * 2)}] Whenever your child attempts the observable step—even with a gentle point or gaze—acknowledge their effort warmly right away and keep practice brief (3 to 5 minutes).`;

  const faqs: VideoFAQ[] = [
    {
      question: `How long should we practise "${params.title}" at home?`,
      answer:
        'Keep each home practice block short and positive—around 3 to 5 minutes once or twice daily when your child is rested and regulated.',
    },
    {
      question: 'What if my child walks away or seems overwhelmed?',
      answer:
        'Pause the activity immediately without pressure, validate their sensory needs, and try again later with fewer materials or a simpler prompt.',
    },
  ];

  return { summary, transcript, chapters, faqs };
}
