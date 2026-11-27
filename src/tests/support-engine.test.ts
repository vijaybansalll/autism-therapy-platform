import { describe, expect, test } from "bun:test";
import { buildDeterministicSupportReply } from "@/server/ai/support-engine";
import { buildDeterministicVideoAnalysis } from "@/server/ai/video-analyzer";
import type { VideoRecord } from "@/shared/types/domain";

function createSampleVideo(): VideoRecord {
  const analyzed = buildDeterministicVideoAnalysis({
    title: "Calm Turn Taking",
    description: "Structured turn-taking with visual cues.",
    category: "Social Interaction",
    fileName: "turn-taking.mp4",
    duration: 36,
    width: 1280,
    height: 720,
    sceneSamples: [],
  });

  return {
    id: "vid-test-01",
    title: "Calm Turn Taking",
    description: "Structured turn-taking with visual cues.",
    category: "Social Interaction",
    subscriptionType: "basic",
    faqs: analyzed.faqs,
    fileName: "turn-taking.mp4",
    mimeType: "video/mp4",
    fileSize: 1024,
    duration: 36,
    width: 1280,
    height: 720,
    storedFileName: "vid-test-01.mp4",
    status: "ready",
    published: true,
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    analysis: analyzed.analysis,
    chapters: analyzed.chapters,
    sceneSamples: [],
  };
}

describe("buildDeterministicSupportReply", () => {
  const video = createSampleVideo();

  test("answers step-specific questions with matching chapter citations", () => {
    const res = buildDeterministicSupportReply({
      video,
      message: "Explain step 2",
      currentTime: 0,
      history: [],
    });

    expect(res.reply).toContain("Step 2");
    expect(res.citations.length).toBeGreaterThan(0);
    expect(res.citations[0].chapterId).toBe("ch-2");
  });

  test("matches curated FAQs when asked directly", () => {
    const res = buildDeterministicSupportReply({
      video,
      message: "How should a parent or caregiver prepare before starting Step 1?",
      currentTime: 0,
      history: [],
    });

    expect(res.reply).toContain("Step 1");
    expect(res.voiceSummary.length).toBeGreaterThan(10);
  });

  test("handles image-only attachment using active playback timestamp", () => {
    const res = buildDeterministicSupportReply({
      video,
      message: "",
      images: ["data:image/jpeg;base64,abc"],
      currentTime: 12,
      history: [],
    });

    expect(res.reply).toContain("Received 1 image");
    expect(res.citations.length).toBe(1);
  });
});
