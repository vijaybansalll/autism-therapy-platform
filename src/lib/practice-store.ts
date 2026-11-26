import { promises as fs } from "node:fs";
import path from "node:path";
import type { PracticeSubmission } from "./types";

const STORAGE_ROOT = path.join(process.cwd(), "storage");
const PRACTICE_UPLOADS_DIR = path.join(STORAGE_ROOT, "practice-uploads");
const PRACTICE_INDEX_FILE = path.join(STORAGE_ROOT, "practice.json");

let cachedSubmissions: PracticeSubmission[] | null = null;

async function ensurePracticeStorage(): Promise<void> {
  await fs.mkdir(PRACTICE_UPLOADS_DIR, { recursive: true });
  try {
    await fs.access(PRACTICE_INDEX_FILE);
  } catch {
    await fs.writeFile(
      PRACTICE_INDEX_FILE,
      JSON.stringify({ submissions: [] }, null, 2),
      "utf8"
    );
  }
}

async function readPracticeIndex(): Promise<PracticeSubmission[]> {
  if (cachedSubmissions) return cachedSubmissions;
  await ensurePracticeStorage();
  try {
    const raw = await fs.readFile(PRACTICE_INDEX_FILE, "utf8");
    const parsed = JSON.parse(raw) as { submissions?: PracticeSubmission[] };
    cachedSubmissions = Array.isArray(parsed.submissions) ? parsed.submissions : [];
    return cachedSubmissions;
  } catch {
    cachedSubmissions = [];
    return cachedSubmissions;
  }
}

async function writePracticeIndex(submissions: PracticeSubmission[]): Promise<void> {
  await ensurePracticeStorage();
  const tempFile = `${PRACTICE_INDEX_FILE}.${Date.now()}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify({ submissions }, null, 2), "utf8");
  await fs.rename(tempFile, PRACTICE_INDEX_FILE);
  cachedSubmissions = submissions;
}

export async function listPracticeSubmissions(options?: {
  videoId?: string;
}): Promise<PracticeSubmission[]> {
  const submissions = await readPracticeIndex();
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
  const submissions = await readPracticeIndex();
  return submissions.find((s) => s.id === id) ?? null;
}

export async function savePracticeVideoFile(
  id: string,
  originalName: string,
  bytes: Uint8Array
): Promise<string> {
  await ensurePracticeStorage();
  const ext = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, "") || ".webm";
  const storedFileName = `${id}${ext.toLowerCase()}`;
  const fullPath = path.join(PRACTICE_UPLOADS_DIR, storedFileName);
  await fs.writeFile(fullPath, bytes);
  return storedFileName;
}

export function resolvePracticeFilePath(storedFileName: string): string {
  const safeName = path.basename(storedFileName);
  return path.join(PRACTICE_UPLOADS_DIR, safeName);
}

export async function createPracticeSubmission(
  submission: PracticeSubmission
): Promise<PracticeSubmission> {
  const submissions = [...(await readPracticeIndex())];
  submissions.unshift(submission);
  await writePracticeIndex(submissions);
  return submission;
}

export async function updatePracticeSubmission(
  id: string,
  updater: (current: PracticeSubmission) => PracticeSubmission
): Promise<PracticeSubmission | null> {
  const submissions = [...(await readPracticeIndex())];
  const idx = submissions.findIndex((s) => s.id === id);
  if (idx === -1) return null;
  const updated = updater(submissions[idx]);
  submissions[idx] = updated;
  await writePracticeIndex(submissions);
  return updated;
}

export async function deletePracticeSubmission(id: string): Promise<boolean> {
  const submissions = await readPracticeIndex();
  const target = submissions.find((s) => s.id === id);
  if (!target) return false;
  const next = submissions.filter((s) => s.id !== id);
  await writePracticeIndex(next);

  const filePath = resolvePracticeFilePath(target.storedFileName);
  await fs.unlink(filePath).catch(() => undefined);
  return true;
}
