/**
 * Typed HTTP client used by Next.js Server Components to fetch initial SSR data
 * from the Python backend without duplicating backend logic in TypeScript.
 */

import { SUBSCRIPTION_PLANS } from "@/shared/constants/plans";
import type {
  PlatformUser,
  PracticeSubmission,
  SubscriptionPlanMeta,
  VideoRecord,
} from "@/shared/types/domain";

export function getPythonBackendUrl(): string {
  const configured =
    process.env.PYTHON_BACKEND_URL?.trim() ||
    process.env.BACKEND_URL?.trim() ||
    "http://127.0.0.1:8000";
  return configured.replace(/\/+$/, "");
}

async function fetchBackendJson<T>(path: string, fallback: T): Promise<T> {
  const url = `${getPythonBackendUrl()}${path}`;
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export async function fetchVideosFromBackend(options?: {
  publishedOnly?: boolean;
  ui?: boolean;
}): Promise<VideoRecord[]> {
  const params = new URLSearchParams();
  if (options?.publishedOnly) params.set("published", "true");
  if (options?.ui) params.set("ui", "true");
  const qs = params.toString();
  const data = await fetchBackendJson<{ videos?: VideoRecord[] }>(
    `/api/videos${qs ? `?${qs}` : ""}`,
    { videos: [] }
  );
  return Array.isArray(data.videos) ? data.videos : [];
}

export async function fetchVideoByIdFromBackend(
  id: string
): Promise<VideoRecord | null> {
  const data = await fetchBackendJson<{ video?: VideoRecord | null }>(
    `/api/videos/${encodeURIComponent(id)}`,
    { video: null }
  );
  return data.video ?? null;
}

export async function fetchPracticeSubmissionsFromBackend(options?: {
  videoId?: string;
}): Promise<PracticeSubmission[]> {
  const qs = options?.videoId
    ? `?videoId=${encodeURIComponent(options.videoId)}`
    : "";
  const data = await fetchBackendJson<{ submissions?: PracticeSubmission[] }>(
    `/api/practice${qs}`,
    { submissions: [] }
  );
  return Array.isArray(data.submissions) ? data.submissions : [];
}

export async function fetchPlatformUsersFromBackend(): Promise<PlatformUser[]> {
  const data = await fetchBackendJson<{ users?: PlatformUser[] }>(
    "/api/admin/users",
    { users: [] }
  );
  return Array.isArray(data.users) ? data.users : [];
}

export async function fetchSubscriptionPlansFromBackend(): Promise<
  SubscriptionPlanMeta[]
> {
  const data = await fetchBackendJson<{ plans?: SubscriptionPlanMeta[] }>(
    "/api/admin/plans",
    { plans: SUBSCRIPTION_PLANS }
  );
  return Array.isArray(data.plans) && data.plans.length > 0
    ? data.plans
    : SUBSCRIPTION_PLANS;
}
