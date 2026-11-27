import { promises as fs } from "node:fs";
import path from "node:path";
import type { PracticeSubmission } from "@/shared/types/domain";
import { JsonFileStore } from "@/server/storage/json-store";
import {
  getIndexFilePath,
  getPracticeUploadsDir,
  resolveSafeMediaPath,
  sanitizeUploadExtension,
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
  const { submissions } = await practiceIndexStore.read();
  return submissions.find((s) => s.id === id) ?? null;
}

export async function savePracticeVideoFile(
  id: string,
  originalName: string,
  bytes: Uint8Array
): Promise<string> {
  const dir = getPracticeUploadsDir();
  await fs.mkdir(dir, { recursive: true });
  const ext = sanitizeUploadExtension(originalName, ".webm");
  const storedFileName = `${id}${ext}`;
  const fullPath = path.join(dir, storedFileName);
  await fs.writeFile(fullPath, bytes);
  return storedFileName;
}

export function resolvePracticeFilePath(storedFileName: string): string {
  return resolveSafeMediaPath(getPracticeUploadsDir(), storedFileName);
}

export async function createPracticeSubmission(
  submission: PracticeSubmission
): Promise<PracticeSubmission> {
  await practiceIndexStore.update((state) => ({
    submissions: [submission, ...state.submissions],
  }));
  return submission;
}

export async function updatePracticeSubmission(
  id: string,
  updater: (current: PracticeSubmission) => PracticeSubmission
): Promise<PracticeSubmission | null> {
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
  await practiceIndexStore.update((state) => {
    const target = state.submissions.find((s) => s.id === id);
    if (!target) return state;
    targetFile = target.storedFileName;
    return { submissions: state.submissions.filter((s) => s.id !== id) };
  });

  if (!targetFile) return false;
  const filePath = resolvePracticeFilePath(targetFile);
  await fs.unlink(filePath).catch(() => undefined);
  return true;
}

export function resetPracticeStoreCache(): void {
  practiceIndexStore.invalidateCache();
}
