import { createHash } from "node:crypto";
import type { VideoRecord } from "@/shared/types/domain";
import { formatTimestamp } from "@/shared/utils/format";
import {
  embedTextWithGemini,
  isGeminiConfigured,
} from "@/server/ai/gemini-client";
import { getServerEnv } from "@/server/config/env";
import { JsonFileStore } from "@/server/storage/json-store";
import { getIndexFilePath } from "@/server/storage/paths";

export type RagSourceType = "overview" | "chapter" | "faq" | "caption";

export interface RagChunkRecord {
  id: string;
  videoId: string;
  videoTitle: string;
  category: string;
  sourceType: RagSourceType;
  chapterId?: string;
  chapterIndex?: number;
  timestamp: number;
  title: string;
  content: string;
  contentHash: string;
  embeddingModel: string;
  embedding: number[];
  updatedAt: string;
}

export interface RagChunkMatch {
  chunk: RagChunkRecord;
  score: number;
}

interface RagIndexFile {
  chunks: RagChunkRecord[];
}

const ragStore = new JsonFileStore<RagIndexFile>({
  getFilePath: () => getIndexFilePath("rag-index.json"),
  createDefault: () => ({ chunks: [] }),
  normalize: (raw) => {
    const obj = raw as { chunks?: unknown };
    return {
      chunks: Array.isArray(obj?.chunks) ? (obj.chunks as RagChunkRecord[]) : [],
    };
  },
});

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "what",
  "when",
  "where",
  "which",
  "how",
  "can",
  "does",
  "into",
  "about",
  "your",
  "their",
  "they",
  "are",
  "was",
  "were",
  "will",
  "have",
  "has",
]);

function hashContent(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

function lexicalScore(queryTokens: string[], docText: string): number {
  if (queryTokens.length === 0) return 0;
  const haystack = docText.toLowerCase();
  let hits = 0;
  for (const token of queryTokens) {
    if (haystack.includes(token)) hits += 1;
  }
  return hits / queryTokens.length;
}

export function buildRagChunksForVideo(
  video: VideoRecord
): Array<Omit<RagChunkRecord, "embedding" | "embeddingModel" | "updatedAt">> {
  const chunks: Array<
    Omit<RagChunkRecord, "embedding" | "embeddingModel" | "updatedAt">
  > = [];

  const overviewText = [
    `Lesson: ${video.title}`,
    `Category: ${video.category}`,
    video.targetAge ? `Target Age: ${video.targetAge}` : "",
    video.therapyGoal ? `Therapy Goal: ${video.therapyGoal}` : "",
    video.description ? `Description: ${video.description}` : "",
    video.analysis?.overview ? `Overview: ${video.analysis.overview}` : "",
    video.analysis?.detectedTopics?.length
      ? `Topics: ${video.analysis.detectedTopics.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join(" | ");

  chunks.push({
    id: `${video.id}::overview`,
    videoId: video.id,
    videoTitle: video.title,
    category: video.category,
    sourceType: "overview",
    timestamp: 0,
    title: `${video.title} — Overview`,
    content: overviewText,
    contentHash: hashContent(overviewText),
  });

  for (const ch of video.chapters) {
    const bpText = ch.breakpoints
      .map(
        (b) =>
          `[${formatTimestamp(b.timestamp)}] ${b.label}${b.note ? ` (${b.note})` : ""}`
      )
      .join("; ");
    const content = [
      `Step ${ch.index}: ${ch.title} (${formatTimestamp(ch.startTime)}–${formatTimestamp(ch.endTime)})`,
      ch.summary,
      ch.keyPoints.length > 0 ? `Key cues: ${ch.keyPoints.join("; ")}` : "",
      bpText ? `Breakpoints: ${bpText}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    chunks.push({
      id: `${video.id}::chapter::${ch.id}`,
      videoId: video.id,
      videoTitle: video.title,
      category: video.category,
      sourceType: "chapter",
      chapterId: ch.id,
      chapterIndex: ch.index,
      timestamp: ch.startTime,
      title: `Step ${ch.index}: ${ch.title}`,
      content,
      contentHash: hashContent(content),
    });
  }

  for (const faq of video.faqs ?? []) {
    const content = `Q: ${faq.question} | A: ${faq.answer}`;
    chunks.push({
      id: `${video.id}::faq::${faq.id}`,
      videoId: video.id,
      videoTitle: video.title,
      category: video.category,
      sourceType: "faq",
      timestamp: 0,
      title: faq.question,
      content,
      contentHash: hashContent(content),
    });
  }

  const captions = video.analysis?.captions ?? [];
  if (captions.length > 0) {
    // Group caption cues into concise ~15s windows so vector search retrieves surrounding speech/context
    const windowSec = 15;
    let bucket: typeof captions = [];
    let bucketIndex = 1;
    const flushBucket = () => {
      if (bucket.length === 0) return;
      const start = bucket[0].startTime;
      const end = bucket[bucket.length - 1].endTime;
      const matchingChapter =
        video.chapters.find((c) => start >= c.startTime && start < c.endTime) ??
        video.chapters[0];
      const transcriptText = bucket
        .map((c) => `[${formatTimestamp(c.startTime)}] ${c.text}`)
        .join(" ");
      const content = `Video Captions (${formatTimestamp(start)}–${formatTimestamp(end)}): ${transcriptText}`;

      chunks.push({
        id: `${video.id}::caption::${bucketIndex}`,
        videoId: video.id,
        videoTitle: video.title,
        category: video.category,
        sourceType: "caption",
        chapterId: matchingChapter?.id,
        chapterIndex: matchingChapter?.index,
        timestamp: start,
        title: `Captions ${formatTimestamp(start)}–${formatTimestamp(end)}`,
        content,
        contentHash: hashContent(content),
      });
      bucketIndex += 1;
      bucket = [];
    };

    for (const cue of captions) {
      if (bucket.length > 0 && cue.startTime - bucket[0].startTime >= windowSec) {
        flushBucket();
      }
      bucket.push(cue);
    }
    flushBucket();
  }

  return chunks;
}

export async function indexVideoForRag(
  video: VideoRecord
): Promise<RagChunkRecord[]> {
  const drafts = buildRagChunksForVideo(video);
  const { geminiEmbeddingModel } = getServerEnv();
  const useGemini = isGeminiConfigured();

  const existingState = await ragStore.read();
  const existingById = new Map(
    existingState.chunks.map((c) => [c.id, c])
  );

  const now = new Date().toISOString();
  const nextVideoChunks = await Promise.all(
    drafts.map(async (draft): Promise<RagChunkRecord> => {
      const existing = existingById.get(draft.id);
      const sameContent =
        existing &&
        existing.contentHash === draft.contentHash &&
        existing.embeddingModel ===
          (useGemini ? geminiEmbeddingModel : "lexical") &&
        (!useGemini || existing.embedding.length > 0);

      if (sameContent && existing) {
        return existing;
      }

      const embedding = useGemini
        ? (await embedTextWithGemini(draft.content, {
            mode: "document",
            title: `${video.title} — ${draft.title}`,
          })) ?? []
        : [];

      return {
        ...draft,
        embeddingModel:
          embedding.length > 0 ? geminiEmbeddingModel : "lexical",
        embedding,
        updatedAt: now,
      };
    })
  );

  await ragStore.update((state) => ({
    chunks: [
      ...state.chunks.filter((c) => c.videoId !== video.id),
      ...nextVideoChunks,
    ],
  }));

  return nextVideoChunks;
}

export async function removeVideoFromRag(videoId: string): Promise<void> {
  await ragStore.update((state) => ({
    chunks: state.chunks.filter((c) => c.videoId !== videoId),
  }));
}

export async function retrieveRelevantKnowledge(options: {
  query: string;
  activeVideo?: VideoRecord;
  allVideos?: VideoRecord[];
  topK?: number;
}): Promise<RagChunkMatch[]> {
  const topK = options.topK ?? 5;
  const queryText = options.query.trim();
  const queryTokens = tokenize(queryText);

  // Ensure the active video (and any unindexed videos passed in) are indexed
  const { chunks: storedChunks } = await ragStore.read();
  const indexedVideoIds = new Set(storedChunks.map((c) => c.videoId));

  if (options.activeVideo && !indexedVideoIds.has(options.activeVideo.id)) {
    await indexVideoForRag(options.activeVideo);
    indexedVideoIds.add(options.activeVideo.id);
  }
  if (options.allVideos) {
    for (const vid of options.allVideos.slice(0, 12)) {
      if (!indexedVideoIds.has(vid.id)) {
        await indexVideoForRag(vid);
        indexedVideoIds.add(vid.id);
      }
    }
  }

  const { chunks } = await ragStore.read();
  if (chunks.length === 0) return [];

  const queryEmbedding =
    queryText && isGeminiConfigured()
      ? await embedTextWithGemini(queryText, { mode: "query" })
      : null;

  const scored: RagChunkMatch[] = chunks.map((chunk) => {
    const vecScore =
      queryEmbedding && chunk.embedding.length === queryEmbedding.length
        ? Math.max(0, cosineSimilarity(queryEmbedding, chunk.embedding))
        : 0;
    const lex = lexicalScore(
      queryTokens,
      `${chunk.videoTitle} ${chunk.title} ${chunk.content}`
    );

    const activeBoost =
      options.activeVideo && chunk.videoId === options.activeVideo.id
        ? 0.12
        : 0;

    const combined =
      queryEmbedding && chunk.embedding.length === queryEmbedding.length
        ? vecScore * 0.72 + lex * 0.28 + activeBoost
        : lex + activeBoost;

    return { chunk, score: Number(combined.toFixed(4)) };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

/**
 * Computes RAG semantic similarity (0..100) between the learner's webcam
 * visual/element summary and both the therapy video visual summary and its
 * indexed RAG chunks (chapters, captions, overview).
 */
export async function scoreRagVisualSimilarity(options: {
  video: VideoRecord;
  webcamSummary: string;
  videoSummary: string;
  chapterIndex?: number;
}): Promise<number> {
  const camText = options.webcamSummary.trim();
  const vidText = options.videoSummary.trim();
  if (!camText) return 50;

  let { chunks } = await ragStore.read();
  if (!chunks.some((c) => c.videoId === options.video.id)) {
    await indexVideoForRag(options.video);
    chunks = (await ragStore.read()).chunks;
  }

  const videoChunks = chunks.filter((c) => c.videoId === options.video.id);
  const relevantChunks = videoChunks.filter(
    (c) =>
      c.sourceType === "overview" ||
      c.sourceType === "caption" ||
      (options.chapterIndex !== undefined && c.chapterIndex === options.chapterIndex)
  );
  const targetChunks = relevantChunks.length > 0 ? relevantChunks : videoChunks;
  const combinedRagText = `${vidText} ${targetChunks.map((c) => c.content).join(" ")}`;
  const lex = lexicalScore(tokenize(camText), combinedRagText);

  if (isGeminiConfigured()) {
    const [camEmb, vidEmb] = await Promise.all([
      embedTextWithGemini(camText, { mode: "query" }),
      vidText ? embedTextWithGemini(vidText, { mode: "document" }) : Promise.resolve(null),
    ]);

    if (camEmb && camEmb.length > 0) {
      const directCos =
        vidEmb && vidEmb.length === camEmb.length
          ? Math.max(0, cosineSimilarity(camEmb, vidEmb))
          : 0;

      let bestChunkCos = 0;
      for (const chunk of targetChunks) {
        if (chunk.embedding.length === camEmb.length) {
          const sim = Math.max(0, cosineSimilarity(camEmb, chunk.embedding));
          if (sim > bestChunkCos) bestChunkCos = sim;
        }
      }

      const rawVec =
        directCos > 0 && bestChunkCos > 0
          ? directCos * 0.65 + bestChunkCos * 0.35
          : Math.max(directCos, bestChunkCos);

      // Calibrate normalized Gemini embedding cosine (~0.38 unrelated .. ~0.88 identical) to 0..100
      const calibratedVec = Math.max(0, Math.min(1, (rawVec - 0.38) / 0.5));
      const score = (calibratedVec * 0.82 + lex * 0.18) * 100;
      return Math.round(Math.max(0, Math.min(100, score)));
    }
  }

  return Math.round(Math.max(0, Math.min(100, lex * 100)));
}

export async function getRagStats(): Promise<{
  indexedChunks: number;
  indexedVideos: number;
}> {
  const { chunks } = await ragStore.read();
  return {
    indexedChunks: chunks.length,
    indexedVideos: new Set(chunks.map((c) => c.videoId)).size,
  };
}

export function resetRagStoreCache(): void {
  ragStore.invalidateCache();
}
