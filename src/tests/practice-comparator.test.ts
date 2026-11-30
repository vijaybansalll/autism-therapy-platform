import { describe, expect, test } from "bun:test";
import { calculateMovementMatchScore } from "@/client/practice/live-analyzer";
import { comparePracticeWithLesson } from "@/server/services/practice-comparator";
import { buildDeterministicVideoAnalysis } from "@/server/ai/video-analyzer";
import type { VideoRecord } from "@/shared/types/domain";

describe("comparePracticeWithLesson", () => {
  test("computes bounded chapter ratings and overall score", () => {
    const analyzed = buildDeterministicVideoAnalysis({
      title: "Sensory Breathing",
      description: "Slow inhale and exhale cues.",
      category: "Sensory Regulation",
      fileName: "breathing.mp4",
      duration: 24,
      width: 1280,
      height: 720,
      sceneSamples: [
        { timestamp: 3, deltaScore: 0.3 },
        { timestamp: 12, deltaScore: 0.35 },
        { timestamp: 20, deltaScore: 0.28 },
      ],
    });

    const lesson: VideoRecord = {
      id: "vid-breath-01",
      title: "Sensory Breathing",
      description: "Slow inhale and exhale cues.",
      category: "Sensory Regulation",
      fileName: "breathing.mp4",
      mimeType: "video/mp4",
      fileSize: 2048,
      duration: 24,
      width: 1280,
      height: 720,
      storedFileName: "vid-breath-01.mp4",
      status: "ready",
      published: true,
      createdAt: "2026-10-01T00:00:00.000Z",
      updatedAt: "2026-10-01T00:00:00.000Z",
      analysis: analyzed.analysis,
      chapters: analyzed.chapters,
      sceneSamples: [],
    };

    const comparison = comparePracticeWithLesson({
      lesson,
      practiceDuration: 22,
      practiceSamples: [
        { timestamp: 2, deltaScore: 0.3 },
        { timestamp: 10, deltaScore: 0.32 },
        { timestamp: 18, deltaScore: 0.29 },
      ],
    });

    expect(comparison.chapterRatings).toHaveLength(lesson.chapters.length);
    expect(comparison.overallScore).toBeGreaterThanOrEqual(22);
    expect(comparison.overallScore).toBeLessThanOrEqual(98);
    expect(["poor", "average", "good", "excellent"]).toContain(
      comparison.overallRating
    );
  });

  test("calculates live match percentage strictly from video vs webcam movement difference", () => {
    const matched = calculateMovementMatchScore({
      videoDelta: 0.34,
      webcamDelta: 0.31,
      videoGrid: [0, 0.4, 0, 0.2, 0.5, 0.1, 0, 0, 0],
      webcamGrid: [0, 0.38, 0, 0.22, 0.48, 0.1, 0, 0, 0],
    });
    const stillWebcam = calculateMovementMatchScore({
      videoDelta: 0.42,
      webcamDelta: 0.01,
    });
    const excessWebcam = calculateMovementMatchScore({
      videoDelta: 0.02,
      webcamDelta: 0.48,
    });

    expect(matched).toBeGreaterThanOrEqual(85);
    expect(stillWebcam).toBeLessThanOrEqual(20);
    expect(excessWebcam).toBeLessThanOrEqual(20);
  });
});
