import { randomUUID } from "node:crypto";
import type { PlatformUser, SubscriptionTier } from "@/shared/types/domain";
import { buildAvatarDataUrl } from "@/shared/utils/avatar";
import {
  fromPlatformUserRow,
  toPlatformUserRow,
  type PlatformUserRow,
} from "@/server/db/mappers";
import {
  getSupabaseServerClient,
  isSupabaseConfigured,
} from "@/server/db/supabase";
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
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("platform_users")
      .select("*")
      .order("joined_at", { ascending: false });

    if (error) {
      throw new Error(`Supabase listPlatformUsers failed: ${error.message}`);
    }
    return ((data ?? []) as PlatformUserRow[]).map((row, idx) =>
      fromPlatformUserRow(row, idx)
    );
  }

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

  if (isSupabaseConfigured()) {
    const existingUsers = await listPlatformUsers();
    const newUser: PlatformUser = {
      id: `usr-${randomUUID().slice(0, 8)}`,
      name: cleanName,
      email: input.email.trim(),
      avatarUrl:
        input.avatarUrl || buildAvatarDataUrl(cleanName, existingUsers.length),
      role: input.role?.trim() || "Parent / Caregiver",
      childName: input.childName?.trim() || "Learner",
      childAge: input.childAge?.trim() || "6 years",
      subscriptionPlan: input.subscriptionPlan ?? "basic",
      status: "active",
      sessionsCompleted: 0,
      joinedAt: new Date().toISOString(),
    };

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("platform_users")
      .insert(toPlatformUserRow(newUser))
      .select("*")
      .single();

    if (error) {
      throw new Error(`Supabase createPlatformUser failed: ${error.message}`);
    }
    return fromPlatformUserRow(data as PlatformUserRow, existingUsers.length);
  }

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
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data: existingRow, error: fetchError } = await supabase
      .from("platform_users")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      throw new Error(
        `Supabase fetch platform user failed: ${fetchError.message}`
      );
    }
    if (!existingRow) return null;

    const next = updater(fromPlatformUserRow(existingRow as PlatformUserRow));
    const { data: updatedRow, error: updateError } = await supabase
      .from("platform_users")
      .update(toPlatformUserRow(next))
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (updateError) {
      throw new Error(
        `Supabase updatePlatformUser failed: ${updateError.message}`
      );
    }
    return updatedRow
      ? fromPlatformUserRow(updatedRow as PlatformUserRow)
      : null;
  }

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
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("platform_users")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      throw new Error(`Supabase deletePlatformUser failed: ${error.message}`);
    }
    return Boolean(data);
  }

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
