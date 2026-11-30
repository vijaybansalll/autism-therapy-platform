import { describe, expect, test } from "bun:test";
import {
  buildDeterministicVideoAnalysis,
  normalizeAiCaptions,
  normalizeAiChapters,
} from "@/server/ai/video-analyzer";

describe("buildDeterministicVideoAnalysis", () => {
  test("segments video into therapy chapters, breakpoints, and FAQs", () => {
    const result = buildDeterministicVideoAnalysis({
      title: "Joint Attention Modeling",
      description: "Calm eye contact and visual cueing practice.",
      category: "Speech & Communication",
      subscriptionType: "intermediate",
      targetAge: "4-7 years",
      therapyGoal: "Increase shared gaze duration",
      fileName: "joint-attention.mp4",
      duration: 40,
      width: 1280,
      height: 720,
      sceneSamples: [
        { timestamp: 2, deltaScore: 0.15 },
        { timestamp: 11, deltaScore: 0.78 },
        { timestamp: 22, deltaScore: 0.82 },
        { timestamp: 31, deltaScore: 0.64 },
      ],
    });

    expect(result.chapters.length).toBe(4);
    expect(result.chapters[0].startTime).toBe(0);
    expect(result.chapters[result.chapters.length - 1].endTime).toBe(40);
    expect(result.analysis.totalBreakpoints).toBeGreaterThanOrEqual(4);
    expect(result.analysis.analysisMethod).toBe("scene-telemetry-engine");
    expect(result.faqs.length).toBeGreaterThanOrEqual(5);
    expect(result.faqs.length).toBeLessThanOrEqual(10);
    expect(result.faqs[0].question).toContain("Joint Attention Modeling");
    expect(result.faqs[3].answer).toContain("Intermediate");
  });

  test("normalizes RAG-generated chapters and breakpoints within contiguous video bounds", () => {
    const base = buildDeterministicVideoAnalysis({
      title: "Sensory Coloring",
      description: "Color matching and turn taking.",
      category: "Occupational & Motor",
      fileName: "coloring.mp4",
      duration: 24,
      width: 1280,
      height: 720,
      sceneSamples: [
        { timestamp: 2, deltaScore: 0.25 },
        { timestamp: 9, deltaScore: 0.74 },
        { timestamp: 17, deltaScore: 0.61 },
      ],
    });

    const normalized = normalizeAiChapters({
      duration: 24,
      sceneSamples: [
        { timestamp: 2, deltaScore: 0.25 },
        { timestamp: 9, deltaScore: 0.74 },
        { timestamp: 17, deltaScore: 0.61 },
      ],
      fallbackChapters: base.chapters,
      aiChapters: [
        {
          index: 1,
          title: "Tabletop Color Choice",
          summary: "Offer two crayons at eye level.",
          startTime: 0,
          endTime: 8,
          keyPoints: ["Hold crayons steady", "Wait 3 seconds"],
          breakpoints: [
            { timestamp: 1.5, label: "Eye-Level Choice", note: "Present blue vs red crayon." },
            { timestamp: 5.5, label: "Reach Prompt", note: "Wait for child reach." },
          ],
        },
        {
          index: 2,
          title: "Guided Stroke Modeling",
          summary: "Model one slow vertical stroke.",
          startTime: 8,
          endTime: 16,
          keyPoints: ["Slow grip modeling"],
          breakpoints: [
            { timestamp: 9.2, label: "Grip Check", note: "Support relaxed finger grasp." },
          ],
        },
        {
          index: 3,
          title: "Turn-Taking Praise",
          summary: "Reinforce completed coloring turn.",
          startTime: 16,
          endTime: 24,
          keyPoints: ["Calm specific praise"],
          breakpoints: [
            { timestamp: 18.5, label: "Specific Praise", note: "Name the color used." },
          ],
        },
      ],
    });

    expect(normalized.length).toBe(3);
    expect(normalized[0].title).toBe("Tabletop Color Choice");
    expect(normalized[0].startTime).toBe(0);
    expect(normalized[0].endTime).toBe(8);
    expect(normalized[2].endTime).toBe(24);
    expect(normalized[0].breakpoints.length).toBe(2);
    expect(normalized[0].breakpoints[0].label).toBe("Eye-Level Choice");
    expect(normalized[1].breakpoints[0].timestamp).toBe(9.2);

    const captions = normalizeAiCaptions({
      duration: 24,
      chapters: normalized,
      aiCaptions: [
        { startTime: 0, endTime: 4, text: "Place two crayons at eye level." },
        { startTime: 4, endTime: 9, text: "Wait calmly for the learner to reach." },
      ],
    });
    expect(captions.length).toBe(2);
    expect(captions[0].startTime).toBe(0);
    expect(captions[1].endTime).toBe(9);
  });
});
