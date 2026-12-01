import { describe, expect, test } from "./test-harness";
import { canPlanAccessTier, getPlanById } from "@/shared/constants/plans";
import {
  parseSceneSamplesJson,
  safeIdSchema,
  supportRequestSchema,
} from "@/shared/validation/schemas";

describe("plans & validation", () => {
  test("enforces hierarchical subscription tier access", () => {
    expect(canPlanAccessTier("basic", "basic")).toBe(true);
    expect(canPlanAccessTier("basic", "advance")).toBe(false);
    expect(canPlanAccessTier("ultra", "advance")).toBe(true);
    expect(getPlanById(undefined).id).toBe("basic");
  });

  test("rejects unsafe path-traversal IDs", () => {
    expect(safeIdSchema.safeParse("vid-123_abc").success).toBe(true);
    expect(safeIdSchema.safeParse("../etc/passwd").success).toBe(false);
    expect(safeIdSchema.safeParse("id/with/slash").success).toBe(false);
  });

  test("parses valid sceneSamples JSON safely", () => {
    const valid = parseSceneSamplesJson(
      JSON.stringify([
        { timestamp: 1.5, deltaScore: 0.42 },
        { timestamp: "bad", deltaScore: 0.1 },
      ])
    );
    expect(valid).toEqual([{ timestamp: 1.5, deltaScore: 0.42 }]);
    expect(parseSceneSamplesJson("not-json")).toEqual([]);
  });

  test("requires message or image on supportRequestSchema", () => {
    expect(
      supportRequestSchema.safeParse({ videoId: "vid-1", message: "  " }).success
    ).toBe(false);
    expect(
      supportRequestSchema.safeParse({ videoId: "vid-1", message: "Help" })
        .success
    ).toBe(true);
  });
});
