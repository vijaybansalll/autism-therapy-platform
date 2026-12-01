import { describe, expect, test } from "bun:test";
import {
  calculateMovementMatchScore,
  inspectInitialWebcamFrame,
} from "@/client/practice/live-analyzer";
import { isImproperPracticeCheckpoint } from "@/shared/constants/ratings";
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

  test("flags dim lighting and off-center camera angle and filters only improper screenshots", () => {
    const w = 16;
    const h = 16;
    const dimPixels = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < dimPixels.length; i += 4) {
      dimPixels[i] = 20;
      dimPixels[i + 1] = 20;
      dimPixels[i + 2] = 20;
      dimPixels[i + 3] = 255;
    }
    expect(inspectInitialWebcamFrame(dimPixels, w, h)?.issueType).toBe("lighting");

    const angledPixels = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const val = x < 3 ? (y % 2 === 0 ? 220 : 40) : 130;
        angledPixels[idx] = val;
        angledPixels[idx + 1] = val;
        angledPixels[idx + 2] = val;
        angledPixels[idx + 3] = 255;
      }
    }
    expect(inspectInitialWebcamFrame(angledPixels, w, h)?.issueType).toBe("angle");

    expect(isImproperPracticeCheckpoint({ alignmentScore: 86 })).toBe(false);
    expect(isImproperPracticeCheckpoint({ alignmentScore: 62 })).toBe(true);
    expect(
      isImproperPracticeCheckpoint({
        alignmentScore: 78,
        missingElements: ["Colored blocks"],
      })
    ).toBe(true);
  });
});
