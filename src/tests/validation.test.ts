import { describe, expect, test } from "./test-harness";
import { canPlanAccessTier, getPlanById } from "@/shared/constants/plans";
import {
  formatRatingLabel,
  scoreToRatingTier,
} from "@/shared/constants/ratings";
import {
  formatBytes,
  formatTimestamp,
  isSafeResourceId,
  stripMarkdownBold,
} from "@/shared/utils/format";

describe("plans, ratings & formatting", () => {
  test("enforces hierarchical subscription tier access", () => {
    expect(canPlanAccessTier("basic", "basic")).toBe(true);
    expect(canPlanAccessTier("basic", "advance")).toBe(false);
    expect(canPlanAccessTier("ultra", "advance")).toBe(true);
    expect(getPlanById(undefined).id).toBe("basic");
  });

  test("maps practice scores to rating tiers cleanly", () => {
    expect(scoreToRatingTier(0)).toBe("poor");
    expect(scoreToRatingTier(55)).toBe("average");
    expect(scoreToRatingTier(72)).toBe("good");
    expect(scoreToRatingTier(90)).toBe("excellent");
    expect(formatRatingLabel("excellent")).toBe("Excellent");
  });

  test("formats timestamps, validates resource IDs, file sizes, and markdown bold safely", () => {
    expect(formatTimestamp(65)).toBe("01:05");
    expect(formatTimestamp(-3)).toBe("00:00");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(stripMarkdownBold("**Step 1:** Hello")).toBe("Step 1: Hello");
    expect(isSafeResourceId("vid-123_abc")).toBe(true);
    expect(isSafeResourceId("../etc/passwd")).toBe(false);
    expect(isSafeResourceId("id/with/slash")).toBe(false);
  });
});
