import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetSupabaseClientCache } from "@/server/db/supabase";
import {
  listSubscriptionPlans,
  resetPlansStoreCache,
  updateSubscriptionPlanPricing,
} from "@/server/storage/plans.store";
import {
  createPracticeSubmission,
  deletePracticeSubmission,
  getPracticeSubmissionById,
  listPracticeSubmissions,
  resetPracticeStoreCache,
  resolvePracticeFilePath,
  savePracticeVideoFile,
  updatePracticeSubmission,
} from "@/server/storage/practice.store";
import {
  createPlatformUser,
  deletePlatformUser,
  listPlatformUsers,
  resetUsersStoreCache,
  updatePlatformUser,
} from "@/server/storage/users.store";
import {
  createVideoRecord,
  deleteVideoRecord,
  getVideoById,
  listVideos,
  listVideosForUI,
  resetVideosStoreCache,
  resolveVideoFilePath,
  saveUploadedVideoFile,
  updateVideoRecord,
} from "@/server/storage/videos.store";
import type { PracticeSubmission, VideoRecord } from "@/shared/types/domain";

async function withIsolatedLocalStorage<T>(
  fn: (tmpDir: string) => Promise<T>
): Promise<T> {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "atp-stores-"));
  const prevEnv = {
    STORAGE_DIR: process.env.STORAGE_DIR,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_URL: process.env.SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };

  try {
    process.env.STORAGE_DIR = tmpDir;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    resetSupabaseClientCache();
    resetVideosStoreCache();
    resetUsersStoreCache();
    resetPracticeStoreCache();
    resetPlansStoreCache();

    return await fn(tmpDir);
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    resetSupabaseClientCache();
    resetVideosStoreCache();
    resetUsersStoreCache();
    resetPracticeStoreCache();
    resetPlansStoreCache();
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

describe("Domain storage stores (isolated local mode)", () => {
  test("videos.store manages video CRUD, scheduled publishing, UI stripping, and file cleanup", async () => {
    await withIsolatedLocalStorage(async () => {
      const storedFileName = await saveUploadedVideoFile(
        "vid-u1",
        "demo.mp4",
        new Uint8Array([0, 0, 0, 24])
      );
      expect(storedFileName).toBe("vid-u1.mp4");
      expect(existsSync(resolveVideoFilePath(storedFileName))).toBe(true);

      const pastIso = new Date(Date.now() - 60_000).toISOString();
      const record: VideoRecord = {
        id: "vid-u1",
        title: "Joint Attention",
        description: "Test video",
        category: "Social Skills",
        subscriptionType: "basic",
        fileName: "demo.mp4",
        mimeType: "video/mp4",
        fileSize: 4,
        duration: 20,
        width: 1280,
        height: 720,
        storedFileName,
        status: "ready",
        published: false,
        scheduledPublishAt: pastIso,
        createdAt: pastIso,
        updatedAt: pastIso,
        analysis: {
          overview: "Overview",
          detectedTopics: ["Attention"],
          pacing: "steady",
          totalBreakpoints: 0,
          sceneChangesDetected: 1,
          analysisMethod: "scene-telemetry-engine",
          analyzedAt: pastIso,
        },
        chapters: [
          {
            id: "ch-1",
            index: 1,
            title: "Intro",
            summary: "Start",
            startTime: 0,
            endTime: 10,
            keyPoints: ["Cue"],
            breakpoints: [],
            sceneScore: 0.5,
            thumbnailDataUrl: "data:image/jpeg;base64,AAA",
          },
        ],
        sceneSamples: [
          { timestamp: 0, deltaScore: 0.2, thumbnailDataUrl: "data:image/jpeg;base64,BBB" },
        ],
      };

      await createVideoRecord(record);

      const fetched = await getVideoById("vid-u1");
      expect(fetched?.title).toBe("Joint Attention");

      const publishedForUI = await listVideosForUI({ publishedOnly: true });
      expect(publishedForUI).toHaveLength(1);
      expect(publishedForUI[0].published).toBe(true);
      expect(publishedForUI[0].sceneSamples).toEqual([]);
      expect(publishedForUI[0].chapters[0].thumbnailDataUrl).toBe(undefined);

      const updated = await updateVideoRecord("vid-u1", (curr) => ({
        ...curr,
        title: "Joint Attention v2",
      }));
      expect(updated?.title).toBe("Joint Attention v2");

      const all = await listVideos();
      expect(all[0].title).toBe("Joint Attention v2");

      const deleted = await deleteVideoRecord("vid-u1");
      expect(deleted).toBe(true);
      expect(existsSync(resolveVideoFilePath(storedFileName))).toBe(false);
      expect(await getVideoById("vid-u1")).toBe(null);
    });
  });

  test("users.store seeds defaults and supports create, update, and delete", async () => {
    await withIsolatedLocalStorage(async () => {
      const initial = await listPlatformUsers();
      expect(initial).toHaveLength(4);

      const created = await createPlatformUser({
        name: "Riya Sharma",
        email: "riya@example.com",
        subscriptionPlan: "advance",
      });
      expect(created.status).toBe("active");
      expect(created.subscriptionPlan).toBe("advance");

      const updated = await updatePlatformUser(created.id, (curr) => ({
        ...curr,
        sessionsCompleted: 9,
      }));
      expect(updated?.sessionsCompleted).toBe(9);

      expect(await deletePlatformUser(created.id)).toBe(true);
      expect(await deletePlatformUser("non-existent")).toBe(false);
      expect(await listPlatformUsers()).toHaveLength(4);
    });
  });

  test("practice.store manages submissions, filtering by videoId, and file cleanup", async () => {
    await withIsolatedLocalStorage(async () => {
      const storedFileName = await savePracticeVideoFile(
        "pr-u1",
        "clip.webm",
        new Uint8Array([26, 69, 223, 163])
      );
      expect(existsSync(resolvePracticeFilePath(storedFileName))).toBe(true);

      const now = new Date().toISOString();
      const submission: PracticeSubmission = {
        id: "pr-u1",
        videoId: "vid-1",
        videoTitle: "Lesson 1",
        learnerName: "Aarav",
        notes: "Practiced morning routine",
        fileName: "clip.webm",
        mimeType: "video/webm",
        fileSize: 4,
        duration: 15,
        storedFileName,
        overallRating: "good",
        overallScore: 80,
        chapterRatings: [],
        reviewedByAdmin: false,
        createdAt: now,
        updatedAt: now,
      };

      await createPracticeSubmission(submission);
      expect(await listPracticeSubmissions({ videoId: "vid-1" })).toHaveLength(1);
      expect(await listPracticeSubmissions({ videoId: "vid-other" })).toHaveLength(0);

      const reviewed = await updatePracticeSubmission("pr-u1", (curr) => ({
        ...curr,
        reviewedByAdmin: true,
        adminNote: "Great pacing",
      }));
      expect(reviewed?.reviewedByAdmin).toBe(true);
      expect((await getPracticeSubmissionById("pr-u1"))?.adminNote).toBe(
        "Great pacing"
      );

      expect(await deletePracticeSubmission("pr-u1")).toBe(true);
      expect(existsSync(resolvePracticeFilePath(storedFileName))).toBe(false);
    });
  });

  test("plans.store lists all 4 tiers and updates pricing cleanly", async () => {
    await withIsolatedLocalStorage(async () => {
      const plans = await listSubscriptionPlans();
      expect(plans.map((p) => p.id)).toEqual([
        "basic",
        "intermediate",
        "advance",
        "ultra",
      ]);

      const patched = await updateSubscriptionPlanPricing("basic", {
        monthlyPrice: 24.556,
        annualPrice: -10,
      });
      expect(patched?.updated.monthlyPrice).toBe(24.56);
      expect(patched?.updated.annualPrice).toBe(0);
    });
  });
});
