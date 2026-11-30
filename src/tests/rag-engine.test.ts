import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetGeminiClientCache } from "@/server/ai/gemini-client";
import {
  buildRagChunksForVideo,
  cosineSimilarity,
  indexVideoForRag,
  removeVideoFromRag,
  resetRagStoreCache,
  retrieveRelevantKnowledge,
  scoreRagVisualSimilarity,
} from "@/server/ai/rag-engine";
import { buildDeterministicVideoAnalysis } from "@/server/ai/video-analyzer";
import type { VideoRecord } from "@/shared/types/domain";

function createTestVideo(id: string, title: string, goal: string): VideoRecord {
  const analyzed = buildDeterministicVideoAnalysis({
    title,
    description: `Guided lesson for ${goal}`,
    category: "Speech & Communication",
    therapyGoal: goal,
    fileName: `${id}.mp4`,
    duration: 32,
    width: 1280,
    height: 720,
    sceneSamples: [],
  });

  return {
    id,
    title,
    description: `Guided lesson for ${goal}`,
    category: "Speech & Communication",
    subscriptionType: "basic",
    therapyGoal: goal,
    faqs: analyzed.faqs,
    fileName: `${id}.mp4`,
    mimeType: "video/mp4",
    fileSize: 2048,
    duration: 32,
    width: 1280,
    height: 720,
    storedFileName: `${id}.mp4`,
    status: "ready",
    published: true,
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    analysis: analyzed.analysis,
    chapters: analyzed.chapters,
    sceneSamples: [],
  };
}

async function withIsolatedOfflineRag(fn: () => Promise<void>) {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "rag-test-"));
  const originalStorageDir = process.env.STORAGE_DIR;
  const originalGoogleKey = process.env.GOOGLE_API_KEY;
  const originalGeminiKey = process.env.GEMINI_API_KEY;

  process.env.STORAGE_DIR = tempDir;
  delete process.env.GOOGLE_API_KEY;
  delete process.env.GEMINI_API_KEY;
  resetGeminiClientCache();
  resetRagStoreCache();

  try {
    await fn();
  } finally {
    resetRagStoreCache();
    resetGeminiClientCache();
    if (originalStorageDir === undefined) delete process.env.STORAGE_DIR;
    else process.env.STORAGE_DIR = originalStorageDir;
    if (originalGoogleKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = originalGoogleKey;
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("RAG engine", () => {
  test("computes bounded cosine similarity accurately", () => {
    expect(Math.abs(cosineSimilarity([1, 0, 0], [1, 0, 0]) - 1) < 1e-5).toBe(true);
    expect(Math.abs(cosineSimilarity([1, 0, 0], [0, 1, 0])) < 1e-5).toBe(true);
    expect(cosineSimilarity([], [1, 0])).toBe(0);
  });

  test("builds overview, chapter, caption, and FAQ chunks for a video", () => {
    const video = createTestVideo(
      "vid-rag-1",
      "Sensory Calm Routine",
      "Deep breathing and visual schedule transition"
    );
    const chunks = buildRagChunksForVideo(video);
    expect(chunks.some((c) => c.sourceType === "overview")).toBe(true);
    expect(chunks.some((c) => c.sourceType === "chapter")).toBe(true);
    expect(chunks.some((c) => c.sourceType === "faq")).toBe(true);
    expect(chunks.some((c) => c.sourceType === "caption")).toBe(true);
    expect(chunks.length).toBeGreaterThan(
      1 + video.chapters.length + (video.faqs?.length ?? 0)
    );
  });

  test("indexes, retrieves relevant chunks, and cleans up deleted videos", async () => {
    await withIsolatedOfflineRag(async () => {
      const sensoryVideo = createTestVideo(
        "vid-sensory",
        "Sensory Calm Breathing",
        "Deep breathing and calm visual schedule"
      );
      const speechVideo = createTestVideo(
        "vid-speech",
        "Echoic Word Modeling",
        "Two-word vocal imitation prompts"
      );

      await indexVideoForRag(sensoryVideo);
      await indexVideoForRag(speechVideo);

      const matches = await retrieveRelevantKnowledge({
        query: "How do we practice vocal imitation prompts?",
        activeVideo: speechVideo,
        topK: 3,
      });

      expect(matches.length).toBe(3);
      expect(matches[0].chunk.videoId).toBe("vid-speech");

      await removeVideoFromRag("vid-speech");
      const afterDelete = await retrieveRelevantKnowledge({
        query: "vocal imitation prompts",
        topK: 5,
      });
      expect(afterDelete.some((m) => m.chunk.videoId === "vid-speech")).toBe(
        false
      );

      const alignedVisualScore = await scoreRagVisualSimilarity({
        video: sensoryVideo,
        webcamSummary: "Child practicing deep breathing and calm visual schedule",
        videoSummary: "Calm breathing visual schedule cues",
        chapterIndex: 1,
      });
      const unrelatedVisualScore = await scoreRagVisualSimilarity({
        video: sensoryVideo,
        webcamSummary: "Empty desk without learner",
        videoSummary: "Calm breathing visual schedule cues",
        chapterIndex: 1,
      });
      expect(alignedVisualScore).toBeGreaterThan(unrelatedVisualScore);
    });
  });
});
