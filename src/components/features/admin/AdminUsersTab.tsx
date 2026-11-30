"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Camera,
  Check,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AdminBreadcrumbs } from "@/components/features/admin/AdminBreadcrumbs";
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
  initialUsers: PlatformUser[];
}

type StatusFilter = "all" | "active" | "suspended";
type PlanFilter = "all" | SubscriptionTier;
type ActivityFilter = "all" | "active_learners" | "zero_sessions" | "high_engagement";
type SortOption = "newest" | "oldest" | "sessions_desc" | "name_asc" | "plan_tier";

const PLAN_SORT_ORDER: Record<SubscriptionTier, number> = {
  basic: 1,
  intermediate: 2,
  advance: 3,
  ultra: 4,
};

export function AdminUsersTab({ initialUsers }: AdminUsersTabProps) {
  const { profile: activeClientProfile } = useUserStore();
  const [users, setUsers] = React.useState<PlatformUser[]>(initialUsers);

  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [planFilter, setPlanFilter] = React.useState<PlanFilter>("all");
  const [roleFilter, setRoleFilter] = React.useState<string>("all");
  const [activityFilter, setActivityFilter] =
    React.useState<ActivityFilter>("all");
  const [sortBy, setSortBy] = React.useState<SortOption>("newest");

  const [showAddForm, setShowAddForm] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);
  const [errorNotice, setErrorNotice] = React.useState<string | null>(null);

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

  const roles = React.useMemo(() => {
    const unique = new Set<string>();
    for (const u of users) {
      if (u.role?.trim()) unique.add(u.role.trim());
    }
    return Array.from(unique);
  }, [users]);

  const filteredUsers = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = users.filter((u) => {
      if (statusFilter !== "all" && u.status !== statusFilter) return false;
      if (planFilter !== "all" && u.subscriptionPlan !== planFilter) {
        return false;
      }
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (activityFilter === "active_learners" && u.sessionsCompleted <= 0) {
        return false;
      }
      if (activityFilter === "zero_sessions" && u.sessionsCompleted !== 0) {
        return false;
      }
      if (activityFilter === "high_engagement" && u.sessionsCompleted < 10) {
        return false;
      }
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.childName.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (
            new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime()
          );
        case "sessions_desc":
          return b.sessionsCompleted - a.sessionsCompleted;
        case "name_asc":
          return a.name.localeCompare(b.name);
        case "plan_tier":
          return (
            PLAN_SORT_ORDER[b.subscriptionPlan] -
            PLAN_SORT_ORDER[a.subscriptionPlan]
          );
        case "newest":
        default:
          return (
            new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
          );
      }
    });
  }, [
    users,
    query,
    statusFilter,
    planFilter,
    roleFilter,
    activityFilter,
    sortBy,
  ]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    statusFilter !== "all" ||
    planFilter !== "all" ||
    roleFilter !== "all" ||
    activityFilter !== "all" ||
    sortBy !== "newest";

  const resetFilters = () => {
    setQuery("");
    setStatusFilter("all");
    setPlanFilter("all");
    setRoleFilter("all");
    setActivityFilter("all");
    setSortBy("newest");
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || creating) return;
    setCreating(true);
    setErrorNotice(null);
    setSavedNotice(null);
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
      const data = (await res.json()) as {
        user?: PlatformUser;
        error?: string;
      };
      if (res.ok && data.user) {
        setUsers((prev) => [data.user!, ...prev]);
        setNewName("");
        setNewEmail("");
        setNewAvatarUrl(undefined);
        setNewChildName("");
        setShowAddForm(false);
        setSavedNotice(`Added user ${data.user.name}`);
      } else {
        setErrorNotice(data.error || "Unable to create user.");
      }
    } catch {
      setErrorNotice("Network error while creating user.");
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: Partial<Pick<PlatformUser, "subscriptionPlan" | "status">>
  ) => {
    setSavingId(userId);
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as {
        user?: PlatformUser;
        error?: string;
      };
      if (res.ok && data.user) {
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? data.user! : u))
        );
        setSavedNotice(`Updated ${data.user.name}`);
      } else {
        setErrorNotice(data.error || "Unable to update user.");
      }
    } catch {
      setErrorNotice("Network error while updating user.");
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteUser = async (user: PlatformUser) => {
    setSavingId(user.id);
    setErrorNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        setUsers((prev) => prev.filter((u) => u.id !== user.id));
        setSavedNotice(`Removed ${user.name}`);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorNotice(data.error || "Unable to remove user.");
      }
    } catch {
      setErrorNotice("Network error while removing user.");
    } finally {
      setSavingId(null);
    }
  };

  const activeCount = users.filter((u) => u.status === "active").length;
  const suspendedCount = users.length - activeCount;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <AdminBreadcrumbs items={[{ label: "Users" }]} />

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Platform Users
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {users.length} total families · {activeCount} active ·{" "}
            {suspendedCount} suspended
          </p>
        </div>

        <Button
          type="button"
          variant={showAddForm ? "outline" : "primary"}
          size="sm"
          onClick={() => setShowAddForm((v) => !v)}
        >
          {showAddForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              Close Form
            </>
          ) : (
            <>
              <UserPlus className="h-3.5 w-3.5" />
              Add User
            </>
          )}
        </Button>
      </div>

      <AnimatePresence>
        {errorNotice && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
          >
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              {errorNotice}
            </span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setErrorNotice(null)}
              className="cursor-pointer rounded-full p-1 text-rose-500 transition hover:bg-rose-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}

        {savedNotice && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800"
          >
            <span className="flex items-center gap-1.5">
              <Check className="h-4 w-4 text-emerald-600" />
              {savedNotice}
            </span>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setSavedNotice(null)}
              className="cursor-pointer rounded-full p-1 text-emerald-600 transition hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Comprehensive User Filters Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
          <div className="relative lg:col-span-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, learner..."
              aria-label="Search platform users"
              className="h-9 pl-8 text-xs font-medium"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filter users by status"
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active ({activeCount})</option>
              <option value="suspended">Suspended ({suspendedCount})</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value as PlanFilter)}
              aria-label="Filter users by subscription plan"
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Plans</option>
              {SUBSCRIPTION_TIER_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter users by role"
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Roles</option>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={activityFilter}
              onChange={(e) =>
                setActivityFilter(e.target.value as ActivityFilter)
              }
              aria-label="Filter users by session activity"
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Activity</option>
              <option value="active_learners">1+ Sessions</option>
              <option value="high_engagement">10+ Sessions</option>
              <option value="zero_sessions">0 Sessions</option>
            </select>
          </div>

          <div className="lg:col-span-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!hasActiveFilters}
              onClick={resetFilters}
              className="h-9 w-full text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
          <span className="tabular-nums">
            Showing{" "}
            <strong className="text-slate-800">{filteredUsers.length}</strong>{" "}
            of <strong className="text-slate-800">{users.length}</strong> users
          </span>

          <label className="inline-flex items-center gap-2 font-medium text-slate-600">
            <span>Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort users"
              className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="newest">Newest Joined</option>
              <option value="oldest">Oldest Joined</option>
              <option value="sessions_desc">Most Sessions</option>
              <option value="name_asc">Name (A–Z)</option>
              <option value="plan_tier">Highest Plan Tier</option>
            </select>
          </label>
        </div>
      </Card>

      <Card className="overflow-hidden border-slate-200 bg-white">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" />
            <CardTitle className="text-sm font-semibold sm:text-base">
              Users Directory
            </CardTitle>
            <Badge variant="secondary" className="tabular-nums">
              {filteredUsers.length}
            </Badge>
            <Badge variant="success" className="text-[10px] tabular-nums">
              {activeCount} Active
            </Badge>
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
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Learner</th>
                  <th className="px-3 py-3">Subscription Plan</th>
                  <th className="px-3 py-3">Sessions</th>
                  <th className="px-3 py-3">Joined</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {creating && <TableSkeletonRows rows={1} columns={8} />}
                {filteredUsers.length === 0 && !creating ? (
                  <TableEmptyRow
                    colSpan={8}
                    icon={UserCheck}
                    title="No data found"
                    description={
                      hasActiveFilters
                        ? "No users match the selected filters."
                        : "No platform users have been added yet."
                    }
                    action={
                      hasActiveFilters ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={resetFilters}
                        >
                          Clear filters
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

                        <td className="px-3 py-3 text-slate-600">
                          <Badge variant="outline" className="text-[10px]">
                            {user.role}
                          </Badge>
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

                        <td className="px-3 py-3 font-mono font-semibold text-slate-700 tabular-nums">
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
                                className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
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
    </motion.div>
  );
}
