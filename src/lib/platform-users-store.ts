import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { PlatformUser, SubscriptionTier } from "./types";

const STORAGE_ROOT = path.join(process.cwd(), "storage");
const USERS_FILE = path.join(STORAGE_ROOT, "users.json");

const AVATAR_PALETTES = [
  { bg: "#e0e7ff", fg: "#3730a3", ring: "#c7d2fe" },
  { bg: "#d1fae5", fg: "#065f46", ring: "#a7f3d0" },
  { bg: "#ede9fe", fg: "#5b21b6", ring: "#ddd6fe" },
  { bg: "#fef3c7", fg: "#92400e", ring: "#fde68a" },
  { bg: "#ffe4e6", fg: "#9f1239", ring: "#fecdd3" },
];

export function buildAvatarDataUrl(name: string, indexHint = 0): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length === 0
      ? "U"
      : parts.length === 1
        ? parts[0].slice(0, 2).toUpperCase()
        : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  const hash =
    name
      .split("")
      .reduce((acc, ch) => acc + ch.charCodeAt(0), indexHint) %
    AVATAR_PALETTES.length;
  const pal = AVATAR_PALETTES[Math.abs(hash)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="${pal.bg}"/><circle cx="40" cy="30" r="13" fill="${pal.fg}" opacity="0.16"/><path d="M18 68c4-13 13-19 22-19s18 6 22 19" fill="${pal.fg}" opacity="0.16"/><text x="40" y="45" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="22" font-weight="700" fill="${pal.fg}">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const DEFAULT_USERS: PlatformUser[] = [
  {
    id: "usr-maya-01",
    name: "Maya Patel",
    email: "maya.patel@example.com",
    avatarUrl: buildAvatarDataUrl("Maya Patel", 0),
    role: "Parent / Caregiver",
    childName: "Aarav",
    childAge: "6 years",
    subscriptionPlan: "intermediate",
    status: "active",
    sessionsCompleted: 14,
    joinedAt: "2026-10-12T09:30:00.000Z",
  },
  {
    id: "usr-daniel-02",
    name: "Daniel Brooks",
    email: "d.brooks@example.com",
    avatarUrl: buildAvatarDataUrl("Daniel Brooks", 1),
    role: "Father / Caregiver",
    childName: "Liam",
    childAge: "5 years",
    subscriptionPlan: "basic",
    status: "active",
    sessionsCompleted: 6,
    joinedAt: "2026-10-28T14:15:00.000Z",
  },
  {
    id: "usr-priya-03",
    name: "Priya Nair",
    email: "priya.nair@example.com",
    avatarUrl: buildAvatarDataUrl("Priya Nair", 2),
    role: "Caregiver & Educator",
    childName: "Ananya",
    childAge: "8 years",
    subscriptionPlan: "advance",
    status: "active",
    sessionsCompleted: 27,
    joinedAt: "2026-09-18T11:00:00.000Z",
  },
  {
    id: "usr-elena-04",
    name: "Elena Gomez",
    email: "elena.gomez@example.com",
    avatarUrl: buildAvatarDataUrl("Elena Gomez", 3),
    role: "Parent / Caregiver",
    childName: "Mateo",
    childAge: "7 years",
    subscriptionPlan: "ultra",
    status: "active",
    sessionsCompleted: 39,
    joinedAt: "2026-08-22T16:45:00.000Z",
  },
];

let cachedUsers: PlatformUser[] | null = null;

async function ensureStorage(): Promise<void> {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });
  try {
    await fs.access(USERS_FILE);
  } catch {
    await fs.writeFile(
      USERS_FILE,
      JSON.stringify({ users: DEFAULT_USERS }, null, 2),
      "utf8"
    );
  }
}

async function readUsers(): Promise<PlatformUser[]> {
  if (cachedUsers) return cachedUsers;
  await ensureStorage();
  try {
    const raw = await fs.readFile(USERS_FILE, "utf8");
    const parsed = JSON.parse(raw) as { users?: PlatformUser[] };
    const list = Array.isArray(parsed.users) ? parsed.users : DEFAULT_USERS;
    cachedUsers = list.map((u, idx) => ({
      ...u,
      avatarUrl: u.avatarUrl || buildAvatarDataUrl(u.name, idx),
    }));
    return cachedUsers;
  } catch {
    cachedUsers = DEFAULT_USERS;
    return cachedUsers;
  }
}

async function writeUsers(users: PlatformUser[]): Promise<void> {
  await ensureStorage();
  const tempFile = `${USERS_FILE}.${Date.now()}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify({ users }, null, 2), "utf8");
  await fs.rename(tempFile, USERS_FILE);
  cachedUsers = users;
}

export async function listPlatformUsers(): Promise<PlatformUser[]> {
  const users = await readUsers();
  return [...users].sort(
    (a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
  );
}

export async function createPlatformUser(input: {
  name: string;
  email: string;
  avatarUrl?: string;
  role?: string;
  childName?: string;
  childAge?: string;
  subscriptionPlan?: SubscriptionTier;
}): Promise<PlatformUser> {
  const users = [...(await readUsers())];
  const cleanName = input.name.trim();
  const newUser: PlatformUser = {
    id: `usr-${randomUUID().slice(0, 8)}`,
    name: cleanName,
    email: input.email.trim(),
    avatarUrl: input.avatarUrl || buildAvatarDataUrl(cleanName, users.length),
    role: input.role?.trim() || "Parent / Caregiver",
    childName: input.childName?.trim() || "Learner",
    childAge: input.childAge?.trim() || "6 years",
    subscriptionPlan: input.subscriptionPlan ?? "basic",
    status: "active",
    sessionsCompleted: 0,
    joinedAt: new Date().toISOString(),
  };
  users.unshift(newUser);
  await writeUsers(users);
  return newUser;
}

export async function updatePlatformUser(
  id: string,
  updater: (curr: PlatformUser) => PlatformUser
): Promise<PlatformUser | null> {
  const users = [...(await readUsers())];
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) return null;
  const updated = updater(users[idx]);
  users[idx] = updated;
  await writeUsers(users);
  return updated;
}

export async function deletePlatformUser(id: string): Promise<boolean> {
  const users = await readUsers();
  if (!users.some((u) => u.id === id)) return false;
  await writeUsers(users.filter((u) => u.id !== id));
  return true;
}
