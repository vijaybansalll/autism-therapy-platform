import type {
  Breakpoint,
  Chapter,
  SceneSample,
  SubscriptionTier,
  TherapyFaq,
  VideoAnalysis,
  VideoCaptionCue,
} from "@/shared/types/domain";
import { formatTimestamp, titleFromFileName } from "@/shared/utils/format";
import {
  isGeminiConfigured,
  parseDataUrlToInlineImage,
  requestGeminiJson,
  type GeminiInlineContent,
} from "@/server/ai/gemini-client";
import { requestOpenAiJson } from "@/server/ai/openai-client";
import { retrieveRelevantKnowledge } from "@/server/ai/rag-engine";

interface AnalyzeInput {
  title: string;
  description: string;
  category: string;
  subscriptionType?: SubscriptionTier;
  targetAge?: string;
  therapyGoal?: string;
  fileName: string;
  duration: number;
  width: number;
  height: number;
  sceneSamples: SceneSample[];
}

interface ChapterBlueprint {
  title: string;
  focus: string;
  keyPoints: string[];
  breakpointLabels: string[];
}

const THERAPY_STEP_BLUEPRINTS: ChapterBlueprint[] = [
  {
    title: "Calm Setup & Visual Cue",
    focus:
      "Creates a low-distraction environment and establishes eye-level visual attention.",
    keyPoints: [
      "Prepare calm seating and clear visual cue",
      "Wait for steady joint attention before prompting",
    ],
    breakpointLabels: ["Sensory readiness cue", "Eye-contact anchor"],
  },
  {
    title: "Therapist Modeling Step",
    focus:
      "Demonstrates the target autism therapy skill slowly with clear gestures.",
    keyPoints: [
      "Model action slowly with concise verbal cue",
      "Keep visual materials centered and predictable",
    ],
    breakpointLabels: ["Modeling start", "Gesture highlight"],
  },
  {
    title: "Guided Prompt & Wait Time",
    focus:
      "Gives the child calm 3–5 second processing time before offering gentle guidance.",
    keyPoints: [
      "Deliver one clear prompt at a time",
      "Allow 3–5s calm processing pause",
    ],
    breakpointLabels: ["Prompt delivery", "Wait-time pause"],
  },
  {
    title: "Child Response & Reinforcement",
    focus:
      "Celebrates child attempt immediately with warm, specific positive reinforcement.",
    keyPoints: [
      "Reward effort immediately with praise or preferred cue",
      "Keep tone encouraging and sensory-friendly",
    ],
    breakpointLabels: ["Response window", "Positive reinforcement"],
  },
  {
    title: "Guided Repetition & Generalization",
    focus:
      "Repeats the therapy step calmly to build confidence and consistency.",
    keyPoints: [
      "Repeat with minimal prompt fading",
      "Maintain calm, predictable rhythm",
    ],
    breakpointLabels: ["Repetition cue", "Prompt fade"],
  },
  {
    title: "Calm Wrap-Up & Transition",
    focus:
      "Signals lesson completion clearly and transitions smoothly to the next activity.",
    keyPoints: [
      "Give clear visual finish cue",
      "Transition calmly to rest or play",
    ],
    breakpointLabels: ["Completion cue", "Transition marker"],
  },
];

const STOP_WORDS = new Set([
  "this",
  "that",
  "with",
  "from",
  "your",
  "about",
  "video",
  "upload",
  "step",
  "steps",
  "into",
  "have",
  "will",
]);

function cleanTopicFromTitle(title: string, fileName: string): string {
  const source = title.trim() || titleFromFileName(fileName);
  return source.replace(/\s+/g, " ").trim();
}

function deriveTopics(
  title: string,
  description: string,
  category: string
): string[] {
  const raw = `${title} ${description} ${category}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));

  const unique: string[] = [];
  for (const word of raw) {
    const formatted = word.charAt(0).toUpperCase() + word.slice(1);
    if (!unique.includes(formatted)) unique.push(formatted);
    if (unique.length >= 4) break;
  }

  return unique.length > 0
    ? unique
    : ["Joint Attention", "Guided Prompting", "Positive Reinforcement"];
}

function pickChapterBoundaries(
  duration: number,
  samples: SceneSample[]
): number[] {
  const safeDuration = Math.max(4, Math.round(duration * 10) / 10);
  const desiredCount =
    safeDuration < 20 ? 3 : safeDuration < 50 ? 4 : safeDuration < 120 ? 5 : 6;

  if (samples.length < 4) {
    const boundaries = [0];
    for (let i = 1; i < desiredCount; i++) {
      boundaries.push(Number(((safeDuration * i) / desiredCount).toFixed(1)));
    }
    boundaries.push(safeDuration);
    return boundaries;
  }

  const minGap = Math.max(2.5, safeDuration / (desiredCount * 1.45));
  const sortedPeaks = [...samples]
    .filter(
      (s) => s.timestamp > minGap * 0.7 && s.timestamp < safeDuration - minGap * 0.7
    )
    .sort((a, b) => b.deltaScore - a.deltaScore);

  const selected: number[] = [];
  for (const peak of sortedPeaks) {
    if (selected.length >= desiredCount - 1) break;
    const tooClose = selected.some((t) => Math.abs(t - peak.timestamp) < minGap);
    if (!tooClose) {
      selected.push(Number(peak.timestamp.toFixed(1)));
    }
  }

  let safety = 0;
  while (selected.length < desiredCount - 1 && safety < 20) {
    safety++;
    const allPoints = [0, ...[...selected].sort((a, b) => a - b), safeDuration];
    let widestStart = 0;
    let widestGap = 0;
    for (let i = 0; i < allPoints.length - 1; i++) {
      const gap = allPoints[i + 1] - allPoints[i];
      if (gap > widestGap) {
        widestGap = gap;
        widestStart = allPoints[i];
      }
    }
    if (widestGap < 2) break;
    selected.push(Number((widestStart + widestGap / 2).toFixed(1)));
  }

  return [0, ...selected.sort((a, b) => a - b), safeDuration];
}

function findClosestSample(
  samples: SceneSample[],
  targetTime: number
): SceneSample | undefined {
  if (samples.length === 0) return undefined;
  return samples.reduce((best, item) =>
    Math.abs(item.timestamp - targetTime) < Math.abs(best.timestamp - targetTime)
      ? item
      : best
  );
}

export function buildDeterministicVideoAnalysis(input: AnalyzeInput): {
  chapters: Chapter[];
  analysis: VideoAnalysis;
  faqs: TherapyFaq[];
} {
  const safeDuration = Math.max(4, input.duration || 30);
  const boundaries = pickChapterBoundaries(safeDuration, input.sceneSamples);
  const topicLabel = cleanTopicFromTitle(input.title, input.fileName);

  const chapters: Chapter[] = [];
  let totalBreakpoints = 0;

  for (let i = 0; i < boundaries.length - 1; i++) {
    const startTime = boundaries[i];
    const endTime = boundaries[i + 1];
    const blueprint =
      THERAPY_STEP_BLUEPRINTS[i % THERAPY_STEP_BLUEPRINTS.length];

    const segmentSamples = input.sceneSamples.filter(
      (s) => s.timestamp >= startTime && s.timestamp <= endTime
    );

    const midTime = Number(((startTime + endTime) / 2).toFixed(1));
    const anchorSample =
      segmentSamples.find((s) => s.thumbnailDataUrl) ??
      findClosestSample(
        input.sceneSamples,
        startTime + Math.min(2, (endTime - startTime) * 0.25)
      );

    const maxDelta = segmentSamples.reduce(
      (max, s) => Math.max(max, s.deltaScore),
      0.28
    );

    const candidateTimes: number[] = [startTime];
    const sortedSegPeaks = [...segmentSamples]
      .filter((s) => s.timestamp > startTime + 1 && s.timestamp < endTime - 1)
      .sort((a, b) => b.deltaScore - a.deltaScore);

    if (sortedSegPeaks.length > 0) {
      candidateTimes.push(Number(sortedSegPeaks[0].timestamp.toFixed(1)));
    } else if (endTime - startTime >= 6) {
      candidateTimes.push(midTime);
    }

    const breakpoints: Breakpoint[] = candidateTimes.map((ts, bpIdx) => ({
      id: `bp-${i + 1}-${bpIdx + 1}`,
      timestamp: ts,
      label:
        bpIdx === 0
          ? blueprint.breakpointLabels[0]
          : blueprint.breakpointLabels[1] ?? "Therapy cue",
      note: `${blueprint.title} (${formatTimestamp(ts)})`,
    }));

    totalBreakpoints += breakpoints.length;

    chapters.push({
      id: `ch-${i + 1}`,
      index: i + 1,
      title: blueprint.title,
      summary: `${blueprint.focus} (${formatTimestamp(startTime)} – ${formatTimestamp(endTime)} in "${topicLabel}")`,
      startTime,
      endTime,
      keyPoints: blueprint.keyPoints,
      breakpoints,
      sceneScore: Number(Math.min(0.99, Math.max(0.22, maxDelta)).toFixed(2)),
      thumbnailDataUrl: anchorSample?.thumbnailDataUrl,
    });
  }

  const sceneChangesDetected = input.sceneSamples.filter(
    (s) => s.deltaScore >= 0.14
  ).length;

  const captions = buildFallbackCaptions(chapters, safeDuration);

  const analysis: VideoAnalysis = {
    overview:
      input.description.trim() ||
      `Autism therapy lesson "${topicLabel}" segmented into ${chapters.length} steps and ${totalBreakpoints} breakpoints.`,
    detectedTopics: deriveTopics(input.title, input.description, input.category),
    pacing: "Calm Child-Paced Therapy",
    totalBreakpoints,
    sceneChangesDetected: Math.max(sceneChangesDetected, chapters.length - 1),
    analysisMethod: "scene-telemetry-engine",
    analyzedAt: new Date().toISOString(),
    captions,
  };

  const tierLabel = (input.subscriptionType ?? "basic").replace(/^[a-z]/, (c) =>
    c.toUpperCase()
  );
  const ageText = input.targetAge?.trim() || "children aged 3–10";
  const goalText =
    input.therapyGoal?.trim() ||
    input.description.trim() ||
    `building consistent ${input.category.toLowerCase()} skills`;
  const firstStep = chapters[0];
  const midStep = chapters[Math.min(1, chapters.length - 1)];

  const lastStep = chapters[chapters.length - 1];

  const faqs: TherapyFaq[] = [
    {
      id: "faq-1",
      question: `What is the main therapy goal of "${topicLabel}"?`,
      answer: `${input.description.trim() || `This ${input.category} session focuses on ${goalText}.`} It is designed for ${ageText} and structured across ${chapters.length} guided steps (${formatTimestamp(input.duration)} total).`,
    },
    {
      id: "faq-2",
      question: "How should a parent or caregiver prepare before starting Step 1?",
      answer: firstStep
        ? `Begin at ${formatTimestamp(firstStep.startTime)} (${firstStep.title}): ${firstStep.summary} ${firstStep.keyPoints.join(". ")}.`
        : "Prepare a quiet, low-distraction space and keep visual cues visible at eye level.",
    },
    {
      id: "faq-3",
      question:
        "What should I do if the learner pauses or misses a prompt during practice?",
      answer: midStep
        ? `Allow 3–5 seconds of calm wait time before repeating the cue, as shown around ${formatTimestamp(midStep.startTime)} (${midStep.title}). Offer gentle physical or visual guidance rather than rushing to the next step.`
        : "Wait 3–5 seconds silently after giving one clear prompt, then model the action calmly once more.",
    },
    {
      id: "faq-4",
      question: `Which subscription plan includes "${topicLabel}" and how often should we practice?`,
      answer: `This therapy is included on the ${tierLabel} plan and above. Practicing 1–2 short sessions daily alongside the live practice webcam helps reinforce consistency.`,
    },
    {
      id: "faq-5",
      question: `What key video breakpoints should I watch closely in "${topicLabel}"?`,
      answer: `Follow the ${analysis.totalBreakpoints} marked breakpoints across ${chapters.length} steps—starting with ${firstStep ? `${firstStep.title} (${formatTimestamp(firstStep.startTime)})` : "Step 1"} through ${lastStep ? `${lastStep.title} (${formatTimestamp(lastStep.startTime)})` : "the closing reinforcement"}—pausing at each cue so the child can respond.`,
    },
    {
      id: "faq-6",
      question: "How can I use webcam practice comparison to help my child improve?",
      answer: `Enable webcam practice before pressing Play so breakpoints are captured alongside the therapy video. Afterward, review the comparison percentage and improvement points inside AI Support to repeat any low-scoring step.`,
    },
  ];

  return { chapters, analysis, faqs };
}

function finalizeFaqList(
  aiFaqs: Array<{ question?: string; answer?: string }> | undefined,
  fallbackFaqs: TherapyFaq[]
): TherapyFaq[] {
  const seenQuestions = new Set<string>();
  const collected: TherapyFaq[] = [];

  for (const item of aiFaqs ?? []) {
    const q = item.question?.trim();
    const a = item.answer?.trim();
    if (!q || !a) continue;
    const key = q.toLowerCase();
    if (seenQuestions.has(key)) continue;
    seenQuestions.add(key);
    collected.push({
      id: `faq-${collected.length + 1}`,
      question: q,
      answer: a,
    });
    if (collected.length >= 10) break;
  }

  for (const fb of fallbackFaqs) {
    if (collected.length >= 5) break;
    const key = fb.question.trim().toLowerCase();
    if (seenQuestions.has(key)) continue;
    seenQuestions.add(key);
    collected.push({
      id: `faq-${collected.length + 1}`,
      question: fb.question,
      answer: fb.answer,
    });
  }

  return collected;
}

interface AiBreakpointDraft {
  timestamp?: number;
  label?: string;
  note?: string;
}

interface AiChapterDraft {
  index?: number;
  title?: string;
  summary?: string;
  startTime?: number;
  endTime?: number;
  keyPoints?: string[];
  breakpoints?: AiBreakpointDraft[];
}

function pickRepresentativeFrames(
  samples: SceneSample[],
  maxFrames = 8
): SceneSample[] {
  const withThumbs = samples
    .filter((s) => Boolean(s.thumbnailDataUrl))
    .sort((a, b) => a.timestamp - b.timestamp);

  if (withThumbs.length <= maxFrames) return withThumbs;

  const picked: SceneSample[] = [];
  for (let i = 0; i < maxFrames; i++) {
    const idx = Math.round((i * (withThumbs.length - 1)) / (maxFrames - 1));
    const item = withThumbs[idx];
    if (item && !picked.includes(item)) {
      picked.push(item);
    }
  }
  return picked;
}

/**
 * Normalizes AI/RAG-generated chapters and breakpoints so timestamps remain
 * contiguous within [0, duration] and carry scene telemetry + thumbnails.
 */
export function normalizeAiChapters(params: {
  aiChapters: AiChapterDraft[] | undefined;
  duration: number;
  sceneSamples: SceneSample[];
  fallbackChapters: Chapter[];
}): Chapter[] {
  const { aiChapters, duration, sceneSamples, fallbackChapters } = params;
  const safeDuration = Number(Math.max(4, duration || 30).toFixed(1));

  const validDrafts = (aiChapters ?? [])
    .filter((c) => Boolean(c.title?.trim()))
    .slice(0, 8);

  if (validDrafts.length === 0) return fallbackChapters;

  const sortedDrafts = [...validDrafts].sort((a, b) => {
    const at =
      typeof a.startTime === "number" && Number.isFinite(a.startTime)
        ? a.startTime
        : a.index ?? 0;
    const bt =
      typeof b.startTime === "number" && Number.isFinite(b.startTime)
        ? b.startTime
        : b.index ?? 0;
    return at - bt;
  });

  const count = sortedDrafts.length;
  const minSpan = Math.min(1.5, safeDuration / (count * 1.5));
  const starts: number[] = [0];

  for (let i = 1; i < count; i++) {
    const prevStart = starts[i - 1];
    const remainingSlots = count - i;
    const maxAllowed = Number((safeDuration - remainingSlots * minSpan).toFixed(1));
    const candidateRaw = sortedDrafts[i].startTime;
    const evenFallback = Number(
      (
        prevStart +
        (safeDuration - prevStart) / (remainingSlots + 1)
      ).toFixed(1)
    );

    const nextStart =
      typeof candidateRaw === "number" &&
      Number.isFinite(candidateRaw) &&
      candidateRaw >= prevStart + minSpan &&
      candidateRaw <= maxAllowed
        ? Number(candidateRaw.toFixed(1))
        : Math.max(Number((prevStart + minSpan).toFixed(1)), evenFallback);

    starts.push(Math.min(maxAllowed, nextStart));
  }

  return sortedDrafts.map((draft, idx) => {
    const startTime = starts[idx];
    const endTime = idx === count - 1 ? safeDuration : starts[idx + 1];
    const chIndex = idx + 1;
    const cleanedTitle = draft
      .title!.trim()
      .replace(/^step\s+\d+\s*[:\-–.]\s*/i, "")
      .trim();
    const title = (cleanedTitle || draft.title!.trim()).slice(0, 180);
    const fb = fallbackChapters[Math.min(idx, fallbackChapters.length - 1)];

    const segmentSamples = sceneSamples.filter(
      (s) => s.timestamp >= startTime && s.timestamp <= endTime
    );
    const anchorSample =
      segmentSamples.find((s) => s.thumbnailDataUrl) ??
      findClosestSample(
        sceneSamples,
        startTime + Math.min(2, (endTime - startTime) * 0.25)
      );
    const maxDelta = segmentSamples.reduce(
      (max, s) => Math.max(max, s.deltaScore),
      fb?.sceneScore ?? 0.3
    );

    const maxBpTime = Math.max(startTime, Number((endTime - 0.1).toFixed(1)));
    const normalizedBps: Breakpoint[] = [];
    for (const rawBp of (draft.breakpoints ?? []).slice(0, 4)) {
      const bpLabel = rawBp.label?.trim();
      if (!bpLabel) continue;
      const rawTs =
        typeof rawBp.timestamp === "number" && Number.isFinite(rawBp.timestamp)
          ? rawBp.timestamp
          : startTime;
      const clampedTs = Number(
        Math.max(startTime, Math.min(maxBpTime, rawTs)).toFixed(1)
      );
      if (normalizedBps.some((b) => Math.abs(b.timestamp - clampedTs) < 0.6)) {
        continue;
      }
      normalizedBps.push({
        id: `bp-${chIndex}-${normalizedBps.length + 1}`,
        timestamp: clampedTs,
        label: bpLabel.slice(0, 140),
        note:
          rawBp.note?.trim().slice(0, 460) ||
          `${bpLabel} (${formatTimestamp(clampedTs)})`,
      });
    }

    normalizedBps.sort((a, b) => a.timestamp - b.timestamp);
    if (normalizedBps.length === 0) {
      normalizedBps.push({
        id: `bp-${chIndex}-1`,
        timestamp: startTime,
        label: `${title} Cue`.slice(0, 140),
        note: `${title} (${formatTimestamp(startTime)})`,
      });
    }

    const cleanKeyPoints = (draft.keyPoints ?? [])
      .map((kp) => kp.trim())
      .filter(Boolean)
      .slice(0, 4);

    return {
      id: `ch-${chIndex}`,
      index: chIndex,
      title,
      summary:
        draft.summary?.trim().slice(0, 1400) ||
        fb?.summary ||
        `Practice ${title} calmly between ${formatTimestamp(startTime)} and ${formatTimestamp(endTime)}.`,
      startTime,
      endTime,
      keyPoints:
        cleanKeyPoints.length > 0 ? cleanKeyPoints : fb?.keyPoints ?? [title],
      breakpoints: normalizedBps,
      sceneScore: Number(Math.min(0.99, Math.max(0.22, maxDelta)).toFixed(2)),
      thumbnailDataUrl: anchorSample?.thumbnailDataUrl ?? fb?.thumbnailDataUrl,
    };
  });
}

interface AiCaptionDraft {
  startTime?: number;
  endTime?: number;
  text?: string;
}

function buildFallbackCaptions(
  chapters: Chapter[],
  duration: number
): VideoCaptionCue[] {
  const safeDuration = Number(Math.max(4, duration || 30).toFixed(1));
  const cues: VideoCaptionCue[] = [];

  for (const ch of chapters) {
    const chStart = Number(Math.max(0, ch.startTime).toFixed(1));
    const chEnd = Number(Math.min(safeDuration, Math.max(chStart + 1, ch.endTime)).toFixed(1));
    const span = chEnd - chStart;
    const subCount = span >= 7 && ch.keyPoints.length > 0 ? 2 : 1;

    for (let i = 0; i < subCount; i++) {
      const startTime = Number((chStart + (span * i) / subCount).toFixed(1));
      const endTime = Number(
        Math.min(safeDuration, chStart + (span * (i + 1)) / subCount).toFixed(1)
      );
      if (endTime <= startTime) continue;
      const text =
        i === 0
          ? `${ch.title}: ${ch.keyPoints[0] ?? ch.summary}`
          : ch.keyPoints[1] ?? ch.breakpoints[0]?.note ?? ch.summary;
      cues.push({
        id: `cap-${cues.length + 1}`,
        startTime,
        endTime,
        text: text.trim().slice(0, 200),
      });
    }
  }

  return cues;
}

export function normalizeAiCaptions(params: {
  aiCaptions: AiCaptionDraft[] | undefined;
  duration: number;
  chapters: Chapter[];
}): VideoCaptionCue[] {
  const { aiCaptions, duration, chapters } = params;
  const safeDuration = Number(Math.max(4, duration || 30).toFixed(1));

  const cleaned = (aiCaptions ?? [])
    .filter((c) => Boolean(c.text?.trim()))
    .map((c, idx) => ({
      startTime:
        typeof c.startTime === "number" && Number.isFinite(c.startTime)
          ? c.startTime
          : idx * 3,
      endTime:
        typeof c.endTime === "number" && Number.isFinite(c.endTime)
          ? c.endTime
          : (idx + 1) * 3,
      text: c.text!.trim().slice(0, 220),
    }))
    .sort((a, b) => a.startTime - b.startTime)
    .slice(0, 40);

  if (cleaned.length === 0) {
    return buildFallbackCaptions(chapters, safeDuration);
  }

  const normalized: VideoCaptionCue[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const curr = cleaned[i];
    const prevEnd = normalized[normalized.length - 1]?.endTime ?? 0;
    const startTime = Number(
      Math.max(prevEnd, Math.min(safeDuration - 0.5, curr.startTime)).toFixed(1)
    );
    const nextStart = cleaned[i + 1]?.startTime;
    const rawEnd = Math.max(startTime + 0.8, curr.endTime);
    const boundedEnd =
      typeof nextStart === "number" && nextStart > startTime + 0.6
        ? Math.min(rawEnd, nextStart)
        : rawEnd;
    const endTime = Number(
      Math.min(safeDuration, Math.max(startTime + 0.5, boundedEnd)).toFixed(1)
    );
    if (endTime <= startTime) continue;

    normalized.push({
      id: `cap-${normalized.length + 1}`,
      startTime,
      endTime,
      text: curr.text,
    });
  }

  return normalized.length > 0
    ? normalized
    : buildFallbackCaptions(chapters, safeDuration);
}

export async function analyzeVideoContent(input: AnalyzeInput): Promise<{
  chapters: Chapter[];
  analysis: VideoAnalysis;
  faqs: TherapyFaq[];
}> {
  const base = buildDeterministicVideoAnalysis(input);

  const relatedKnowledge = await retrieveRelevantKnowledge({
    query: `${input.title} ${input.category} ${input.therapyGoal ?? ""} ${input.description}`,
    topK: 6,
  }).catch(() => []);

  const safeDuration = Number(Math.max(4, input.duration || 30).toFixed(1));
  const analysisRequestPayload = {
    title: input.title,
    description: input.description,
    category: input.category,
    subscriptionType: input.subscriptionType ?? "basic",
    targetAge: input.targetAge ?? "",
    therapyGoal: input.therapyGoal ?? "",
    durationSeconds: safeDuration,
    recommendedChapterCount: safeDuration < 20 ? "3-4" : safeDuration < 60 ? "4-5" : "5-6",
    relatedTherapyKnowledgeRAG: relatedKnowledge.map((m) => ({
      lesson: m.chunk.videoTitle,
      sourceType: m.chunk.sourceType,
      timestamp: m.chunk.timestamp,
      title: m.chunk.title,
      content: m.chunk.content,
    })),
    sceneTimeline: input.sceneSamples.map((s) => ({
      timestamp: Number(s.timestamp.toFixed(1)),
      motionDelta: Number(s.deltaScore.toFixed(2)),
      ...(typeof s.audioEnergy === "number"
        ? { audioEnergy: Number(s.audioEnergy.toFixed(2)) }
        : {}),
    })),
  };

  type AnalyzedAiResponse = {
    overview?: string;
    pacing?: string;
    detectedTopics?: string[];
    chapters?: AiChapterDraft[];
    captions?: AiCaptionDraft[];
    faqs?: Array<{
      question?: string;
      answer?: string;
    }>;
  };

  let parsed: AnalyzedAiResponse | null = null;

  if (isGeminiConfigured()) {
    const frameSamples = pickRepresentativeFrames(input.sceneSamples, 8);
    const promptText = `Analyze this autism therapy video using the timestamped visual frames, scene motion/audio timeline, metadata, and retrieved RAG therapy knowledge.

Your job is to GENERATE directly from the video content and RAG context:
1) overview, pacing, and 2-4 detectedTopics
2) 3 to 6 sequential chapters covering 0 to ${safeDuration} seconds, each with accurate startTime, endTime, specific title, summary, 2-3 keyPoints, AND 1 to 3 exact breakpoints inside [startTime, endTime] (each breakpoint with timestamp, concise cue label, and parent coaching note)
3) Time-synced closed captions (captions) covering 0 to ${safeDuration} seconds in 2.5–5s subtitle segments with clear, parent-friendly spoken/visual narration cues
4) 5 to 10 (aim for 6-8) practical caregiver FAQ questions and answers grounded in those chapters, breakpoints, captions, and RAG guidance.

Metadata, Timeline & RAG Knowledge:
${JSON.stringify(analysisRequestPayload)}`;

    const geminiParts: GeminiInlineContent[] = [{ type: "text", text: promptText }];
    for (const frame of frameSamples) {
      const inlineImg = frame.thumbnailDataUrl
        ? parseDataUrlToInlineImage(frame.thumbnailDataUrl)
        : null;
      if (!inlineImg) continue;
      geminiParts.push({
        type: "text",
        text: `Video frame at ${formatTimestamp(frame.timestamp)} (${frame.timestamp.toFixed(1)}s, motionDelta=${frame.deltaScore.toFixed(2)}):`,
      });
      geminiParts.push(inlineImg);
    }

    const geminiInput: string | GeminiInlineContent[] =
      geminiParts.length > 1 ? geminiParts : promptText;

    parsed = await requestGeminiJson<AnalyzedAiResponse>({
      systemInstruction:
        "You are an expert autism therapy video analyst using Multimodal Vision + RAG. Inspect every timestamped video frame and scene motion peak to dynamically segment the lesson into sequential Chapters and exact Breakpoints (with real timestamps, specific action cue labels, and supportive caregiver notes), generate timed closed Captions covering 0..durationSeconds, and generate 5 to 10 (aim for 6-8) caregiver FAQ questions grounded in the video content and retrieved RAG examples.",
      input: geminiInput,
      temperature: 0.3,
      schema: {
        type: "object",
        properties: {
          overview: { type: "string" },
          pacing: { type: "string" },
          detectedTopics: {
            type: "array",
            items: { type: "string" },
          },
          chapters: {
            type: "array",
            items: {
              type: "object",
              properties: {
                index: { type: "integer" },
                title: { type: "string" },
                summary: { type: "string" },
                startTime: { type: "number" },
                endTime: { type: "number" },
                keyPoints: {
                  type: "array",
                  items: { type: "string" },
                },
                breakpoints: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      timestamp: { type: "number" },
                      label: { type: "string" },
                      note: { type: "string" },
                    },
                    required: ["timestamp", "label", "note"],
                  },
                },
              },
              required: [
                "index",
                "title",
                "summary",
                "startTime",
                "endTime",
                "keyPoints",
                "breakpoints",
              ],
            },
          },
          captions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                startTime: { type: "number" },
                endTime: { type: "number" },
                text: { type: "string" },
              },
              required: ["startTime", "endTime", "text"],
            },
          },
          faqs: {
            type: "array",
            items: {
              type: "object",
              properties: {
                question: { type: "string" },
                answer: { type: "string" },
              },
              required: ["question", "answer"],
            },
          },
        },
        required: [
          "overview",
          "pacing",
          "detectedTopics",
          "chapters",
          "captions",
          "faqs",
        ],
      },
    });
  }

  if (!parsed) {
    parsed = await requestOpenAiJson<AnalyzedAiResponse>({
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content:
            "You structure child autism therapy videos using RAG knowledge and scene telemetry. Return JSON: { overview, pacing, detectedTopics: string[], chapters: [{ index, title, summary, startTime, endTime, keyPoints: string[], breakpoints: [{ timestamp, label, note }] }], captions: [{ startTime, endTime, text }], faqs: [{ question, answer }] } generating dynamic Chapters + Breakpoints + timed Captions covering 0..durationSeconds and 5 to 10 (target 6-8) caregiver FAQs.",
        },
        {
          role: "user",
          content: JSON.stringify(analysisRequestPayload),
        },
      ],
    });
  }

  if (!parsed) return base;

  const generatedChapters = normalizeAiChapters({
    aiChapters: parsed.chapters,
    duration: safeDuration,
    sceneSamples: input.sceneSamples,
    fallbackChapters: base.chapters,
  });

  const generatedCaptions = normalizeAiCaptions({
    aiCaptions: parsed.captions,
    duration: safeDuration,
    chapters: generatedChapters,
  });

  const totalBreakpoints = generatedChapters.reduce(
    (sum, ch) => sum + ch.breakpoints.length,
    0
  );

  const enhancedFaqs = finalizeFaqList(parsed.faqs, base.faqs);

  return {
    chapters: generatedChapters,
    analysis: {
      ...base.analysis,
      overview: parsed.overview?.trim() || base.analysis.overview,
      pacing: parsed.pacing?.trim() || base.analysis.pacing,
      totalBreakpoints,
      detectedTopics:
        Array.isArray(parsed.detectedTopics) && parsed.detectedTopics.length > 0
          ? parsed.detectedTopics.slice(0, 4)
          : base.analysis.detectedTopics,
      analysisMethod: "multimodal-ai",
      captions: generatedCaptions,
    },
    faqs: enhancedFaqs,
  };
}
