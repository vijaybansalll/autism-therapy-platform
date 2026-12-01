import type { PracticeSubmission } from "@/shared/types/domain";
import {
  fromPracticeRow,
  toPracticeRow,
  type PracticeSubmissionRow,
} from "@/server/db/mappers";
import {
  getSupabaseServerClient,
  isSupabaseConfigured,
} from "@/server/db/supabase";
import { PRACTICE_BUCKET } from "@/server/storage/cloud-storage";
import { JsonFileStore } from "@/server/storage/json-store";
import {
  removeMediaAsset,
  saveMediaAsset,
  savePosterAsset,
} from "@/server/storage/media-storage";
import {
  getIndexFilePath,
  getPracticeUploadsDir,
  resolveSafeMediaPath,
} from "@/server/storage/paths";

interface PracticeIndex {
  submissions: PracticeSubmission[];
}

const practiceIndexStore = new JsonFileStore<PracticeIndex>({
  getFilePath: () => getIndexFilePath("practice.json"),
  createDefault: () => ({ submissions: [] }),
  normalize: (raw) => {
    const obj = raw as { submissions?: unknown };
    return {
      submissions: Array.isArray(obj?.submissions)
        ? (obj.submissions as PracticeSubmission[])
        : [],
    };
  },
});

export async function listPracticeSubmissions(options?: {
  videoId?: string;
}): Promise<PracticeSubmission[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    let query = supabase
      .from("practice_submissions")
      .select("*")
      .order("created_at", { ascending: false });

    if (options?.videoId) {
      query = query.eq("video_id", options.videoId);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(
        `Supabase listPracticeSubmissions failed: ${error.message}`
      );
    }
    return ((data ?? []) as PracticeSubmissionRow[]).map(fromPracticeRow);
  }

  const { submissions } = await practiceIndexStore.read();
  const filtered = options?.videoId
    ? submissions.filter((s) => s.videoId === options.videoId)
    : submissions;
  return [...filtered].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function getPracticeSubmissionById(
  id: string
): Promise<PracticeSubmission | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("practice_submissions")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      throw new Error(
        `Supabase getPracticeSubmissionById failed: ${error.message}`
      );
    }
    return data ? fromPracticeRow(data as PracticeSubmissionRow) : null;
  }

  const { submissions } = await practiceIndexStore.read();
  return submissions.find((s) => s.id === id) ?? null;
}

export async function savePracticeVideoFile(
  id: string,
  originalName: string,
  bytes: Uint8Array,
  contentType = "video/webm"
): Promise<string> {
  return saveMediaAsset({
    id,
    originalName,
    bytes,
    contentType,
    fallbackExt: ".webm",
    bucket: PRACTICE_BUCKET,
    localDir: getPracticeUploadsDir(),
  });
}

export async function savePracticePosterImage(
  id: string,
  posterDataUrl: string | undefined
): Promise<string | undefined> {
  return savePosterAsset({
    id,
    posterDataUrl,
    bucket: PRACTICE_BUCKET,
  });
}

export async function removePracticeVideoFile(
  storedFileName: string,
  id?: string
): Promise<void> {
  return removeMediaAsset({
    storedFileName,
    id,
    bucket: PRACTICE_BUCKET,
    localDir: getPracticeUploadsDir(),
  });
}

export function resolvePracticeFilePath(storedFileName: string): string {
  return resolveSafeMediaPath(getPracticeUploadsDir(), storedFileName);
}

export async function createPracticeSubmission(
  submission: PracticeSubmission
): Promise<PracticeSubmission> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("practice_submissions")
      .insert(toPracticeRow(submission))
      .select("*")
      .single();

    if (error) {
      throw new Error(
        `Supabase createPracticeSubmission failed: ${error.message}`
      );
    }
    return fromPracticeRow(data as PracticeSubmissionRow);
  }

  await practiceIndexStore.update((state) => ({
    submissions: [submission, ...state.submissions],
  }));
  return submission;
}

export async function updatePracticeSubmission(
  id: string,
  updater: (current: PracticeSubmission) => PracticeSubmission
): Promise<PracticeSubmission | null> {
  if (isSupabaseConfigured()) {
    const existing = await getPracticeSubmissionById(id);
    if (!existing) return null;

    const next = updater(existing);
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("practice_submissions")
      .update(toPracticeRow(next))
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) {
      throw new Error(
        `Supabase updatePracticeSubmission failed: ${error.message}`
      );
    }
    return data ? fromPracticeRow(data as PracticeSubmissionRow) : null;
  }

  let updatedRecord: PracticeSubmission | null = null;
  await practiceIndexStore.update((state) => {
    const idx = state.submissions.findIndex((s) => s.id === id);
    if (idx === -1) return state;
    updatedRecord = updater(state.submissions[idx]);
    const next = [...state.submissions];
    next[idx] = updatedRecord;
    return { submissions: next };
  });
  return updatedRecord;
}

export async function deletePracticeSubmission(id: string): Promise<boolean> {
  let targetFile: string | null = null;

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("practice_submissions")
      .delete()
      .eq("id", id)
      .select("stored_file_name")
      .maybeSingle();

    if (error) {
      throw new Error(
        `Supabase deletePracticeSubmission failed: ${error.message}`
      );
    }
    targetFile =
      (data as { stored_file_name?: string } | null)?.stored_file_name ?? null;
  } else {
    await practiceIndexStore.update((state) => {
      const target = state.submissions.find((s) => s.id === id);
      if (!target) return state;
      targetFile = target.storedFileName;
      return { submissions: state.submissions.filter((s) => s.id !== id) };
    });
  }

  if (!targetFile) return false;
  await removePracticeVideoFile(targetFile, id);
  return true;
}

export function resetPracticeStoreCache(): void {
  practiceIndexStore.invalidateCache();
}
