import { describe, expect, test } from "bun:test";
import { getServerEnv } from "@/server/config/env";
import {
  fromPlanRow,
  fromPlatformUserRow,
  fromPracticeRow,
  fromVideoRow,
  toPlanRow,
  toPlatformUserRow,
  toPracticeRow,
  toVideoRow,
} from "@/server/db/mappers";
import {
  checkSupabaseConnection,
  isSupabaseConfigured,
  resetSupabaseClientCache,
} from "@/server/db/supabase";
import {
  PRACTICE_BUCKET,
  uploadPosterDataUrlToCloud,
  VIDEOS_BUCKET,
} from "@/server/storage/cloud-storage";
import { POST as uploadUrlPost } from "@/app/api/videos/upload-url/route";
import { SUBSCRIPTION_PLANS } from "@/shared/constants/plans";
import type {
  PlatformUser,
  PracticeSubmission,
  VideoRecord,
} from "@/shared/types/domain";

describe("Supabase configuration and mappers", () => {
  test("reads NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const prevService = process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      resetSupabaseClientCache();
      expect(isSupabaseConfigured()).toBe(false);

      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
        "sb_publishable_test_key";
      resetSupabaseClientCache();

      const env = getServerEnv();
      expect(env.supabaseUrl).toBe("https://example.supabase.co");
      expect(env.supabasePublishableKey).toBe("sb_publishable_test_key");
      expect(isSupabaseConfigured()).toBe(true);
    } finally {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;

      if (prevKey === undefined)
        delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;

      if (prevService === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevService;

      resetSupabaseClientCache();
    }
  });

  test("checkSupabaseConnection reports unconfigured cleanly when env vars are absent", async () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const prevSvc = process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      resetSupabaseClientCache();

      const health = await checkSupabaseConnection();
      expect(health).toEqual({ configured: false, ready: false });
    } finally {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevPub === undefined)
        delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
      if (prevSvc === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSvc;
      resetSupabaseClientCache();
    }
  });

  test("round-trips VideoRecord through DB row mapper", () => {
    const record: VideoRecord = {
      id: "vid-01",
      title: "Turn Taking",
      description: "Guided turn-taking exercise",
      category: "Social Skills",
      subscriptionType: "intermediate",
      targetAge: "4-7 years",
      therapyGoal: "Improve turn taking",
      faqs: [{ id: "faq-1", question: "How long?", answer: "5 mins" }],
      fileName: "lesson.mp4",
      mimeType: "video/mp4",
      fileSize: 2048,
      duration: 60,
      width: 1280,
      height: 720,
      storedFileName: "vid-01.mp4",
      status: "ready",
      published: true,
      createdAt: "2026-11-27T00:00:00.000Z",
      updatedAt: "2026-11-27T00:00:00.000Z",
      analysis: {
        overview: "Overview",
        detectedTopics: ["Turn taking"],
        pacing: "steady",
        totalBreakpoints: 1,
        sceneChangesDetected: 2,
        analysisMethod: "scene-telemetry-engine",
        analyzedAt: "2026-11-27T00:00:00.000Z",
      },
      chapters: [],
      sceneSamples: [],
    };

    const roundTripped = fromVideoRow(toVideoRow(record));
    expect(roundTripped).toEqual(record);
  });

  test("round-trips PlatformUser, PracticeSubmission, and SubscriptionPlanMeta", () => {
    const user: PlatformUser = {
      id: "usr-01",
      name: "Alex",
      email: "alex@example.com",
      avatarUrl: "data:image/svg+xml;utf8,<svg></svg>",
      role: "Parent",
      childName: "Sam",
      childAge: "6 years",
      subscriptionPlan: "advance",
      status: "active",
      sessionsCompleted: 5,
      joinedAt: "2026-11-27T00:00:00.000Z",
    };
    expect(fromPlatformUserRow(toPlatformUserRow(user))).toEqual(user);

    const practice: PracticeSubmission = {
      id: "pr-01",
      videoId: "vid-01",
      videoTitle: "Turn Taking",
      learnerName: "Sam",
      notes: "Good focus",
      fileName: "practice.webm",
      mimeType: "video/webm",
      fileSize: 1024,
      duration: 30,
      storedFileName: "pr-01.webm",
      overallRating: "good",
      overallScore: 82,
      chapterRatings: [],
      reviewedByAdmin: false,
      createdAt: "2026-11-27T00:00:00.000Z",
      updatedAt: "2026-11-27T00:00:00.000Z",
    };
    expect(fromPracticeRow(toPracticeRow(practice))).toEqual(practice);

    const plan = SUBSCRIPTION_PLANS[1];
    expect(fromPlanRow(toPlanRow(plan))).toEqual(plan);
  });

  test("cloud storage helpers preserve non-data-url posters and bucket names", async () => {
    expect(VIDEOS_BUCKET).toBe("videos");
    expect(PRACTICE_BUCKET).toBe("practice-uploads");
    expect(
      await uploadPosterDataUrlToCloud({
        bucket: VIDEOS_BUCKET,
        id: "vid-01",
        dataUrl: undefined,
      })
    ).toBe(undefined);
    expect(
      await uploadPosterDataUrlToCloud({
        bucket: VIDEOS_BUCKET,
        id: "vid-01",
        dataUrl: "https://example.supabase.co/storage/v1/object/public/videos/posters/vid-01.jpg",
      })
    ).toBe(
      "https://example.supabase.co/storage/v1/object/public/videos/posters/vid-01.jpg"
    );
  });

  test("POST /api/videos/upload-url returns cloudUpload: false when Supabase is unconfigured", async () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const prevSvc = process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      resetSupabaseClientCache();

      const req = new Request("http://localhost/api/videos/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: "lesson.mp4",
          contentType: "video/mp4",
          fileSize: 1024,
        }),
      });
      const res = await uploadUrlPost(req);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { cloudUpload: boolean };
      expect(body.cloudUpload).toBe(false);
    } finally {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevPub === undefined)
        delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
      if (prevSvc === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSvc;
      resetSupabaseClientCache();
    }
  });
});
