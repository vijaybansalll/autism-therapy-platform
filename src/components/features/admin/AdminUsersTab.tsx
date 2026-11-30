"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Camera,
  Check,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableEmptyRow } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { TableSkeletonRows } from "@/components/ui/loaders";
import { ActionTooltip } from "@/components/ui/tooltip";
import { SUBSCRIPTION_TIER_OPTIONS } from "@/shared/constants/plans";
import type { PlatformUser, SubscriptionTier } from "@/shared/types/domain";
import { buildAvatarDataUrl } from "@/shared/utils/avatar";
import { cn } from "@/shared/utils/cn";
import { formatShortDate } from "@/shared/utils/format";
import { compressImageFile } from "@/client/media/image-compress";
import { useUserStore } from "@/client/store/user-store";

interface AdminUsersTabProps {
  users: PlatformUser[];
  onUsersChange: React.Dispatch<React.SetStateAction<PlatformUser[]>>;
  onNotice?: (message: string) => void;
  onError?: (message: string) => void;
  openAddFormSignal?: number;
}

export function AdminUsersTab({
  users,
  onUsersChange,
  onNotice,
  onError,
  openAddFormSignal = 0,
}: AdminUsersTabProps) {
  const { profile: activeClientProfile } = useUserStore();
  const [query, setQuery] = React.useState("");
  const [showAddForm, setShowAddForm] = React.useState(openAddFormSignal > 0);

  React.useEffect(() => {
    if (openAddFormSignal > 0) {
      setShowAddForm(true);
    }
  }, [openAddFormSignal]);

  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );

  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newAvatarUrl, setNewAvatarUrl] = React.useState<string | undefined>(
    undefined
  );
  const [newChildName, setNewChildName] = React.useState("");
  const [newChildAge, setNewChildAge] = React.useState("6 years");
  const [newPlan, setNewPlan] = React.useState<SubscriptionTier>("basic");
  const [creating, setCreating] = React.useState(false);
  const avatarInputRef = React.useRef<HTMLInputElement | null>(null);

  const filteredUsers = users.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.childName.toLowerCase().includes(q) ||
      u.subscriptionPlan.toLowerCase().includes(q)
    );
  });

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          avatarUrl: newAvatarUrl,
          childName: newChildName.trim() || "Learner",
          childAge: newChildAge.trim() || "6 years",
          subscriptionPlan: newPlan,
        }),
      });
      const data = (await res.json()) as { user?: PlatformUser; error?: string };
      if (res.ok && data.user) {
        onUsersChange((prev) => [data.user!, ...prev]);
        setNewName("");
        setNewEmail("");
        setNewAvatarUrl(undefined);
        setNewChildName("");
        setShowAddForm(false);
        onNotice?.(`Added user ${data.user.name}`);
      } else {
        onError?.(data.error || "Unable to create user.");
      }
    } catch {
      onError?.("Network error while creating user.");
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: Partial<Pick<PlatformUser, "subscriptionPlan" | "status">>
  ) => {
    setSavingId(userId);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { user?: PlatformUser; error?: string };
      if (res.ok && data.user) {
        onUsersChange((prev) =>
          prev.map((u) => (u.id === userId ? data.user! : u))
        );
        onNotice?.(`Updated ${data.user.name}`);
      } else {
        onError?.(data.error || "Unable to update user.");
      }
    } catch {
      onError?.("Network error while updating user.");
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteUser = async (user: PlatformUser) => {
    setSavingId(user.id);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        onUsersChange((prev) => prev.filter((u) => u.id !== user.id));
        onNotice?.(`Removed ${user.name}`);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        onError?.(data.error || "Unable to remove user.");
      }
    } catch {
      onError?.("Network error while removing user.");
    } finally {
      setSavingId(null);
    }
  };

  const activeCount = users.filter((u) => u.status === "active").length;

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden border-slate-200 bg-white">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" />
            <CardTitle className="text-sm font-semibold sm:text-base">
              Platform Users
            </CardTitle>
            <Badge variant="secondary" className="tabular-nums">
              {users.length}
            </Badge>
            <Badge variant="success" className="text-[10px] tabular-nums">
              {activeCount} Active
            </Badge>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search users or plan..."
                aria-label="Search platform users"
                className="h-8 pl-8 text-xs font-semibold"
              />
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setShowAddForm((v) => !v)}
            >
              {showAddForm ? (
                <>
                  <X className="h-3.5 w-3.5" />
                  Close
                </>
              ) : (
                <>
                  <UserPlus className="h-3.5 w-3.5" />
                  Add User
                </>
              )}
            </Button>
          </div>
        </CardHeader>

        <AnimatePresence>
          {showAddForm && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={handleCreateUser}
              className="overflow-hidden border-b border-slate-200 bg-slate-50/80 px-4 py-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
                <div className="flex items-center gap-2">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f && f.type.startsWith("image/")) {
                        setNewAvatarUrl(
                          await compressImageFile(f, {
                            mode: "square",
                            targetSize: 160,
                            quality: 0.85,
                          })
                        );
                      }
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    title="Upload profile photo"
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-slate-300 bg-white text-slate-500 hover:border-indigo-400"
                  >
                    {newAvatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={newAvatarUrl}
                        alt="New user avatar"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Full name"
                    required
                    className="h-9 bg-white text-xs"
                  />
                </div>
                <Input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email address"
                  required
                  className="h-9 bg-white text-xs"
                />
                <Input
                  value={newChildName}
                  onChange={(e) => setNewChildName(e.target.value)}
                  placeholder="Learner name"
                  className="h-9 bg-white text-xs"
                />
                <Input
                  value={newChildAge}
                  onChange={(e) => setNewChildAge(e.target.value)}
                  placeholder="Learner age"
                  className="h-9 bg-white text-xs"
                />
                <select
                  value={newPlan}
                  onChange={(e) =>
                    setNewPlan(e.target.value as SubscriptionTier)
                  }
                  aria-label="Subscription plan"
                  className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-950"
                >
                  {SUBSCRIPTION_TIER_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <Button
                  type="submit"
                  size="sm"
                  disabled={creating}
                  className="h-9"
                >
                  {creating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  {creating ? "Creating..." : "Create User"}
                </Button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">User</th>
                  <th className="px-3 py-3">Learner</th>
                  <th className="px-3 py-3">Subscription Plan</th>
                  <th className="px-3 py-3">Sessions</th>
                  <th className="px-3 py-3">Joined</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {creating && <TableSkeletonRows rows={1} columns={7} />}
                {filteredUsers.length === 0 && !creating ? (
                  <TableEmptyRow
                    colSpan={7}
                    icon={UserCheck}
                    title="No data found"
                    description={
                      query.trim()
                        ? `No users match "${query.trim()}".`
                        : "No platform users have been added yet."
                    }
                    action={
                      query.trim() ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setQuery("")}
                        >
                          Clear search
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setShowAddForm(true)}
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Add User
                        </Button>
                      )
                    }
                  />
                ) : (
                  filteredUsers.map((user) => {
                    const isConfirming = confirmDeleteId === user.id;
                    const busy = savingId === user.id;

                    return (
                      <tr
                        key={user.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={
                                user.email.toLowerCase() ===
                                  activeClientProfile.email.toLowerCase() &&
                                activeClientProfile.avatarDataUrl
                                  ? activeClientProfile.avatarDataUrl
                                  : user.avatarUrl ||
                                    buildAvatarDataUrl(user.name)
                              }
                              alt={user.name}
                              className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-950">
                                {user.name}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {user.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3 font-medium text-slate-700">
                          {user.childName}{" "}
                          <span className="text-slate-400">
                            · {user.childAge}
                          </span>
                        </td>

                        <td className="px-3 py-3">
                          <select
                            value={user.subscriptionPlan}
                            disabled={busy}
                            aria-label={`Change plan for ${user.name}`}
                            onChange={(e) =>
                              void handleUpdateUser(user.id, {
                                subscriptionPlan: e.target
                                  .value as SubscriptionTier,
                              })
                            }
                            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
                          >
                            {SUBSCRIPTION_TIER_OPTIONS.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-3 py-3 font-semibold text-slate-700 tabular-nums">
                          {user.sessionsCompleted}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-500 tabular-nums">
                          {formatShortDate(user.joinedAt)}
                        </td>

                        <td className="px-3 py-3">
                          <ActionTooltip
                            label={
                              user.status === "active"
                                ? "Click to suspend user"
                                : "Click to activate user"
                            }
                          >
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUpdateUser(user.id, {
                                  status:
                                    user.status === "active"
                                      ? "suspended"
                                      : "active",
                                })
                              }
                              className={cn(
                                "cursor-pointer rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase transition",
                                user.status === "active"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              )}
                            >
                              {user.status}
                            </button>
                          </ActionTooltip>
                        </td>

                        <td className="px-4 py-3 text-right">
                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="destructive"
                                size="icon"
                                disabled={busy}
                                aria-label="Confirm delete user"
                                onClick={() => void handleDeleteUser(user)}
                                className="h-7 w-7"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Cancel delete user"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-7 w-7"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <ActionTooltip label="Remove user">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Delete ${user.name}`}
                                onClick={() => setConfirmDeleteId(user.id)}
                                className="h-7 w-7 text-red-600 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </ActionTooltip>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
