import { z } from "zod";
import type { SceneSample } from "@/shared/types/domain";

export const safeIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid resource identifier");

export const subscriptionTierSchema = z.enum([
  "basic",
  "intermediate",
  "advance",
  "ultra",
]);

export const ratingTierSchema = z.enum([
  "poor",
  "average",
  "good",
  "excellent",
]);

export const breakpointSchema = z.object({
  id: z.string().min(1).max(80),
  timestamp: z.number().min(0),
  label: z.string().min(1).max(160),
  note: z.string().max(500),
});

export const chapterSchema = z.object({
  id: z.string().min(1).max(80),
  index: z.number().int().min(1),
  title: z.string().min(1).max(200),
  summary: z.string().max(1500),
  startTime: z.number().min(0),
  endTime: z.number().min(0),
  keyPoints: z.array(z.string().max(300)).max(10),
  breakpoints: z.array(breakpointSchema).max(20),
  sceneScore: z.number().min(0).max(1),
  thumbnailDataUrl: z.string().optional(),
});

export const faqSchema = z.object({
  id: z.string().min(1).max(80),
  question: z.string().min(1).max(500),
  answer: z.string().min(1).max(3000),
});

export const videoPatchSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(3000).optional(),
  category: z.string().max(120).optional(),
  subscriptionType: subscriptionTierSchema.optional(),
  targetAge: z.string().max(80).optional(),
  therapyGoal: z.string().max(400).optional(),
  faqs: z.array(faqSchema).max(30).optional(),
  published: z.boolean().optional(),
  scheduledPublishAt: z.string().nullable().optional(),
  chapters: z.array(chapterSchema).max(30).optional(),
  action: z.enum(["reanalyze"]).optional(),
});

export const planPatchSchema = z.object({
  id: subscriptionTierSchema,
  tierLabel: z.string().trim().min(1).max(80).optional(),
  title: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().min(1).max(400).optional(),
  monthlyPrice: z.number().min(0).max(99999).optional(),
  annualPrice: z.number().min(0).max(99999).optional(),
  popular: z.boolean().optional(),
  ctaLabel: z.string().trim().min(1).max(80).optional(),
  benefits: z.array(z.string().trim().min(1).max(200)).min(1).max(12).optional(),
  maxTherapies: z.number().int().min(1).max(999).nullable().optional(),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  avatarUrl: z.string().max(1_500_000).optional(),
  role: z.string().trim().max(120).optional(),
  childName: z.string().trim().max(120).optional(),
  childAge: z.string().trim().max(60).optional(),
  subscriptionPlan: subscriptionTierSchema.optional(),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().max(200).optional(),
  role: z.string().trim().max(120).optional(),
  childName: z.string().trim().max(120).optional(),
  childAge: z.string().trim().max(60).optional(),
  subscriptionPlan: subscriptionTierSchema.optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export const practicePatchSchema = z.object({
  adminNote: z.string().max(500).optional(),
  chapterRatings: z
    .array(
      z.object({
        chapterId: z.string().min(1),
        rating: ratingTierSchema,
        feedback: z.string().max(500).optional(),
      })
    )
    .optional(),
});

export const supportRequestSchema = z
  .object({
    videoId: safeIdSchema,
    message: z.string().max(2000).default(""),
    images: z.array(z.string().max(4_000_000)).max(4).default([]),
    currentTime: z.number().min(0).default(0),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().max(4000),
        })
      )
      .max(20)
      .default([]),
    practiceSession: z
      .object({
        overallScore: z.number().min(0).max(100),
        overallRating: ratingTierSchema,
        summary: z.string().max(2500),
        improvementPoints: z.array(z.string().max(500)).max(8).optional(),
        checkpoints: z
          .array(
            z.object({
              timestamp: z.number().min(0),
              chapterIndex: z.number().int().min(1),
              chapterTitle: z.string().max(200),
              breakpointLabel: z.string().max(160).optional(),
              alignmentScore: z.number().min(0).max(100),
              visualMatchScore: z.number().min(0).max(100).optional(),
              ragSimilarityScore: z.number().min(0).max(100).optional(),
              videoMovement: z.number().min(0).max(100).optional(),
              webcamMovement: z.number().min(0).max(100).optional(),
              matchedElements: z.array(z.string().max(120)).max(10).optional(),
              missingElements: z.array(z.string().max(120)).max(10).optional(),
              issue: z.string().max(1000),
              improvementPoints: z.array(z.string().max(500)).max(6).optional(),
            })
          )
          .max(10),
      })
      .optional(),
  })
  .refine((data) => data.message.trim().length > 0 || data.images.length > 0, {
    message: "Provide a message or at least one image",
  });

export const practiceSessionSchema = z.object({
  analysis: z.object({
    sessionId: z.string().min(1).max(80),
    videoId: safeIdSchema,
    videoTitle: z.string().min(1).max(200),
    completedAt: z.string().min(1),
    sampleCount: z.number().int().min(0),
    overallScore: z.number().min(0).max(100),
    overallRating: ratingTierSchema,
    summary: z.string().max(2500),
    improvementPoints: z.array(z.string().max(500)).max(8).optional(),
    mismatches: z
      .array(
        z.object({
          id: z.string().min(1),
          breakpointId: z.string().max(80).optional(),
          breakpointLabel: z.string().max(160).optional(),
          timestamp: z.number().min(0),
          chapterIndex: z.number().int().min(1),
          chapterTitle: z.string(),
          alignmentScore: z.number().min(0).max(100),
          visualMatchScore: z.number().min(0).max(100).optional(),
          ragSimilarityScore: z.number().min(0).max(100).optional(),
          videoMovement: z.number().min(0).max(100).optional(),
          webcamMovement: z.number().min(0).max(100).optional(),
          matchedElements: z.array(z.string().max(120)).max(10).optional(),
          missingElements: z.array(z.string().max(120)).max(10).optional(),
          issue: z.string(),
          suggestion: z.string(),
          improvementPoints: z.array(z.string().max(500)).max(6).optional(),
          webcamSnapshot: z.string(),
          videoSnapshot: z.string().optional(),
        })
      )
      .max(10),
  }),
});

export function parseSceneSamplesJson(raw: FormDataEntryValue | null): SceneSample[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (s): s is SceneSample =>
          typeof s === "object" &&
          s !== null &&
          typeof s.timestamp === "number" &&
          Number.isFinite(s.timestamp) &&
          typeof s.deltaScore === "number" &&
          Number.isFinite(s.deltaScore)
      )
      .slice(0, 48);
  } catch {
    return [];
  }
}
