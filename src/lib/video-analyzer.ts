import type {
  Breakpoint,
  Chapter,
  SceneSample,
  SubscriptionTier,
  TherapyFaq,
  VideoAnalysis,
} from "./types";
import { formatTimestamp } from "./utils";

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
    focus: "Creates a low-distraction environment and establishes eye-level visual attention.",
    keyPoints: [
      "Prepare calm seating and clear visual cue",
      "Wait for steady joint attention before prompting",
    ],
    breakpointLabels: ["Sensory readiness cue", "Eye-contact anchor"],
  },
  {
    title: "Therapist Modeling Step",
    focus: "Demonstrates the target autism therapy skill slowly with clear gestures.",
    keyPoints: [
      "Model action slowly with concise verbal cue",
      "Keep visual materials centered and predictable",
    ],
    breakpointLabels: ["Modeling start", "Gesture highlight"],
  },
  {
    title: "Guided Prompt & Wait Time",
    focus: "Gives the child calm 3–5 second processing time before offering gentle guidance.",
    keyPoints: [
      "Deliver one clear prompt at a time",
      "Allow 3–5s calm processing pause",
    ],
    breakpointLabels: ["Prompt delivery", "Wait-time pause"],
  },
  {
    title: "Child Response & Reinforcement",
    focus: "Celebrates child attempt immediately with warm, specific positive reinforcement.",
    keyPoints: [
      "Reward effort immediately with praise or preferred cue",
      "Keep tone encouraging and sensory-friendly",
    ],
    breakpointLabels: ["Response window", "Positive reinforcement"],
  },
  {
    title: "Guided Repetition & Generalization",
    focus: "Repeats the therapy step calmly to build confidence and consistency.",
    keyPoints: [
      "Repeat with minimal prompt fading",
      "Maintain calm, predictable rhythm",
    ],
    breakpointLabels: ["Repetition cue", "Prompt fade"],
  },
  {
    title: "Calm Wrap-Up & Transition",
    focus: "Signals lesson completion clearly and transitions smoothly to the next activity.",
    keyPoints: [
      "Give clear visual finish cue",
      "Transition calmly to rest or play",
    ],
    breakpointLabels: ["Completion cue", "Transition marker"],
  },
];

function cleanTopicFromTitle(title: string, fileName: string): string {
  const source = title.trim() || fileName.replace(/\.[^/.]+$/, "");
  return source.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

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

function deriveTopics(title: string, description: string, category: string): string[] {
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

function pickChapterBoundaries(duration: number, samples: SceneSample[]): number[] {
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
    .filter((s) => s.timestamp > minGap * 0.7 && s.timestamp < safeDuration - minGap * 0.7)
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

function findClosestSample(samples: SceneSample[], targetTime: number): SceneSample | undefined {
  if (samples.length === 0) return undefined;
  return samples.reduce((best, item) =>
    Math.abs(item.timestamp - targetTime) < Math.abs(best.timestamp - targetTime)
      ? item
      : best
  );
}

function buildDeterministicChapters(input: AnalyzeInput): {
  chapters: Chapter[];
  analysis: VideoAnalysis;
} {
  const safeDuration = Math.max(4, input.duration || 30);
  const boundaries = pickChapterBoundaries(safeDuration, input.sceneSamples);
  const topicLabel = cleanTopicFromTitle(input.title, input.fileName);

  const chapters: Chapter[] = [];
  let totalBreakpoints = 0;

  for (let i = 0; i < boundaries.length - 1; i++) {
    const startTime = boundaries[i];
    const endTime = boundaries[i + 1];
    const blueprint = THERAPY_STEP_BLUEPRINTS[i % THERAPY_STEP_BLUEPRINTS.length];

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

    const breakpoints: Breakpoint[] = candidateTimes.map((ts, bpIdx) => {
      const label =
        bpIdx === 0
          ? blueprint.breakpointLabels[0]
          : blueprint.breakpointLabels[1] ?? "Therapy cue";
      return {
        id: `bp-${i + 1}-${bpIdx + 1}`,
        timestamp: ts,
        label,
        note: `${blueprint.title} (${formatTimestamp(ts)})`,
      };
    });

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
  };

  return { chapters, analysis };
}

function buildDeterministicFaqs(
  input: AnalyzeInput,
  chapters: Chapter[]
): TherapyFaq[] {
  const topic = cleanTopicFromTitle(input.title, input.fileName);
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

  return [
    {
      id: "faq-1",
      question: `What is the main goal of "${topic}"?`,
      answer: `${input.description.trim() || `This ${input.category} session focuses on ${goalText}.`} It is designed for ${ageText} and structured across ${chapters.length} guided steps (${formatTimestamp(input.duration)} total).`,
    },
    {
      id: "faq-2",
      question: `How should a parent or caregiver prepare before starting Step 1?`,
      answer: firstStep
        ? `Begin at ${formatTimestamp(firstStep.startTime)} (${firstStep.title}): ${firstStep.summary} ${firstStep.keyPoints.join(". ")}.`
        : `Prepare a quiet, low-distraction space and keep visual cues visible at eye level.`,
    },
    {
      id: "faq-3",
      question: `What should I do if the learner pauses or misses a prompt during practice?`,
      answer: midStep
        ? `Allow 3–5 seconds of calm wait time before repeating the cue, as shown around ${formatTimestamp(midStep.startTime)} (${midStep.title}). Offer gentle physical or visual guidance rather than rushing to the next step.`
        : `Wait 3–5 seconds silently after giving one clear prompt, then model the action calmly once more.`,
    },
    {
      id: "faq-4",
      question: `Which subscription plan includes "${topic}" and how often should we practice?`,
      answer: `This therapy is included on the ${tierLabel} plan and above. Practicing 1–2 short sessions daily alongside the live practice webcam helps reinforce consistency.`,
    },
  ];
}

async function tryEnhanceWithOpenAI(
  input: AnalyzeInput,
  base: { chapters: Chapter[]; analysis: VideoAnalysis; faqs: TherapyFaq[] }
): Promise<{
  chapters: Chapter[];
  analysis: VideoAnalysis;
  faqs: TherapyFaq[];
} | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const prompt = {
      title: input.title,
      description: input.description,
      category: input.category,
      subscriptionType: input.subscriptionType ?? "basic",
      targetAge: input.targetAge ?? "",
      therapyGoal: input.therapyGoal ?? "",
      durationSeconds: input.duration,
      chapters: base.chapters.map((c) => ({
        index: c.index,
        startTime: c.startTime,
        endTime: c.endTime,
        sceneScore: c.sceneScore,
      })),
    };

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You structure child autism therapy videos into clear parent/child practice chapters and accurate caregiver FAQs. Return JSON: { overview: string, detectedTopics: string[], chapters: [{ index: number, title: string, summary: string, keyPoints: string[] }], faqs: [{ question: string, answer: string }] } with 4-5 helpful FAQs grounded in the provided therapy details and timestamps.",
          },
          {
            role: "user",
            content: JSON.stringify(prompt),
          },
        ],
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;

    const parsed = JSON.parse(content) as {
      overview?: string;
      detectedTopics?: string[];
      chapters?: Array<{
        index: number;
        title?: string;
        summary?: string;
        keyPoints?: string[];
      }>;
      faqs?: Array<{
        question?: string;
        answer?: string;
      }>;
    };

    const enhancedChapters = base.chapters.map((ch) => {
      const match = parsed.chapters?.find((item) => item.index === ch.index);
      if (!match) return ch;
      return {
        ...ch,
        title: match.title?.trim() || ch.title,
        summary: match.summary?.trim() || ch.summary,
        keyPoints:
          Array.isArray(match.keyPoints) && match.keyPoints.length > 0
            ? match.keyPoints.slice(0, 3)
            : ch.keyPoints,
      };
    });

    const enhancedFaqs: TherapyFaq[] =
      Array.isArray(parsed.faqs) && parsed.faqs.length > 0
        ? parsed.faqs
            .filter((f) => f.question?.trim() && f.answer?.trim())
            .slice(0, 6)
            .map((f, idx) => ({
              id: `faq-${idx + 1}`,
              question: f.question!.trim(),
              answer: f.answer!.trim(),
            }))
        : base.faqs;

    return {
      chapters: enhancedChapters,
      analysis: {
        ...base.analysis,
        overview: parsed.overview?.trim() || base.analysis.overview,
        detectedTopics:
          Array.isArray(parsed.detectedTopics) && parsed.detectedTopics.length > 0
            ? parsed.detectedTopics.slice(0, 4)
            : base.analysis.detectedTopics,
        analysisMethod: "multimodal-ai",
      },
      faqs: enhancedFaqs.length > 0 ? enhancedFaqs : base.faqs,
    };
  } catch {
    return null;
  }
}

export async function analyzeVideoContent(input: AnalyzeInput): Promise<{
  chapters: Chapter[];
  analysis: VideoAnalysis;
  faqs: TherapyFaq[];
}> {
  const { chapters, analysis } = buildDeterministicChapters(input);
  const faqs = buildDeterministicFaqs(input, chapters);
  const base = { chapters, analysis, faqs };
  const aiEnhanced = await tryEnhanceWithOpenAI(input, base);
  return aiEnhanced ?? base;
}
