import { describe, expect, test } from "bun:test";
import { buildDeterministicVideoAnalysis } from "@/server/ai/video-analyzer";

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
    expect(result.faqs.length).toBe(4);
    expect(result.faqs[0].question).toContain("Joint Attention Modeling");
    expect(result.faqs[3].answer).toContain("Intermediate");
  });
});
