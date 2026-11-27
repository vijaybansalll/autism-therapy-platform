import { randomUUID } from "node:crypto";
import type { PlatformUser, SubscriptionTier } from "@/shared/types/domain";
import { buildAvatarDataUrl } from "@/shared/utils/avatar";
import { JsonFileStore } from "@/server/storage/json-store";
import { getIndexFilePath } from "@/server/storage/paths";

interface UsersIndex {
  users: PlatformUser[];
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

const usersIndexStore = new JsonFileStore<UsersIndex>({
  getFilePath: () => getIndexFilePath("users.json"),
  createDefault: () => ({ users: DEFAULT_USERS }),
  normalize: (raw) => {
    const obj = raw as { users?: PlatformUser[] };
    const list = Array.isArray(obj?.users) ? obj.users : DEFAULT_USERS;
    return {
      users: list.map((u, idx) => ({
        ...u,
        avatarUrl: u.avatarUrl || buildAvatarDataUrl(u.name, idx),
      })),
    };
  },
});

export async function listPlatformUsers(): Promise<PlatformUser[]> {
  const { users } = await usersIndexStore.read();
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
  const cleanName = input.name.trim();
  const state = await usersIndexStore.read();
  const newUser: PlatformUser = {
    id: `usr-${randomUUID().slice(0, 8)}`,
    name: cleanName,
    email: input.email.trim(),
    avatarUrl: input.avatarUrl || buildAvatarDataUrl(cleanName, state.users.length),
    role: input.role?.trim() || "Parent / Caregiver",
    childName: input.childName?.trim() || "Learner",
    childAge: input.childAge?.trim() || "6 years",
    subscriptionPlan: input.subscriptionPlan ?? "basic",
    status: "active",
    sessionsCompleted: 0,
    joinedAt: new Date().toISOString(),
  };

  await usersIndexStore.update((curr) => ({
    users: [newUser, ...curr.users],
  }));
  return newUser;
}

export async function updatePlatformUser(
  id: string,
  updater: (curr: PlatformUser) => PlatformUser
): Promise<PlatformUser | null> {
  let updatedRecord: PlatformUser | null = null;
  await usersIndexStore.update((curr) => {
    const idx = curr.users.findIndex((u) => u.id === id);
    if (idx === -1) return curr;
    updatedRecord = updater(curr.users[idx]);
    const next = [...curr.users];
    next[idx] = updatedRecord;
    return { users: next };
  });
  return updatedRecord;
}

export async function deletePlatformUser(id: string): Promise<boolean> {
  let deleted = false;
  await usersIndexStore.update((curr) => {
    if (!curr.users.some((u) => u.id === id)) return curr;
    deleted = true;
    return { users: curr.users.filter((u) => u.id !== id) };
  });
  return deleted;
}

export function resetUsersStoreCache(): void {
  usersIndexStore.invalidateCache();
}
