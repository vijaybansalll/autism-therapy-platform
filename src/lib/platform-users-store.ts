import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { PlatformUser, SubscriptionTier } from "./types";

const STORAGE_ROOT = path.join(process.cwd(), "storage");
const USERS_FILE = path.join(STORAGE_ROOT, "users.json");

const DEFAULT_USERS: PlatformUser[] = [
  {
    id: "usr-maya-01",
    name: "Maya Patel",
    email: "maya.patel@example.com",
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
    cachedUsers = Array.isArray(parsed.users) ? parsed.users : DEFAULT_USERS;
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
  role?: string;
  childName?: string;
  childAge?: string;
  subscriptionPlan?: SubscriptionTier;
}): Promise<PlatformUser> {
  const users = [...(await readUsers())];
  const newUser: PlatformUser = {
    id: `usr-${randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    email: input.email.trim(),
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
