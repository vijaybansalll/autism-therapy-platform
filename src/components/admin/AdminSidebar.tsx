"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Calendar,
  ChevronRight,
  CreditCard,
  Film,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useUserStore } from "@/lib/user-client-store";
import { cn } from "@/lib/utils";

export type AdminSectionId =
  | "dashboard"
  | "therapies"
  | "subscriptions"
  | "users";

interface AdminSidebarProps {
  activeSection: AdminSectionId;
  onSelectSection: (section: AdminSectionId) => void;
  onOpenUpload: () => void;
  onOpenScheduleModal: () => void;
  onLogout: () => void;
  counts: {
    videos: number;
    published: number;
    scheduled: number;
    users: number;
    plans: number;
  };
}

const SECTION_LABELS: Record<AdminSectionId, string> = {
  dashboard: "Dashboard",
  therapies: "Therapies",
  subscriptions: "Subscriptions",
  users: "Users",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminSidebar({
  activeSection,
  onSelectSection,
  onOpenUpload,
  onOpenScheduleModal,
  onLogout,
  counts,
}: AdminSidebarProps) {
  const { profile } = useUserStore();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const primaryItems: Array<{
    id: AdminSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
  }> = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
    },
    {
      id: "therapies",
      label: "Therapies",
      icon: Film,
      badge: counts.videos,
    },
    {
      id: "subscriptions",
      label: "Subscriptions",
      icon: CreditCard,
      badge: counts.plans,
    },
    {
      id: "users",
      label: "Users",
      icon: Users,
      badge: counts.users,
    },
  ];

  const handleSelect = (id: AdminSectionId) => {
    onSelectSection(id);
    setMobileOpen(false);
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="space-y-6">
        {/* Console Header */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-950">
                Admin Console
              </p>
              <p className="truncate text-[11px] text-slate-500 tabular-nums">
                {counts.published} live therapies
              </p>
            </div>
          </div>
          <Badge variant="success" className="shrink-0 px-2 py-0.5 text-[10px]">
            Live
          </Badge>
        </div>

        {/* Primary Admin Sections */}
        <div className="space-y-1.5">
          <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Management
          </p>
          <nav aria-label="Admin sections" className="space-y-1">
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={cn(
                    "relative flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer sm:text-sm",
                    active
                      ? "bg-slate-950 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-indigo-300" : "text-slate-400"
                      )}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums",
                        active
                          ? "bg-white/15 text-white"
                          : "bg-slate-100 text-slate-600"
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Quick Operations */}
        <div className="space-y-1.5">
          <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Operations
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                onOpenUpload();
                setMobileOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <UploadCloud className="h-4 w-4 text-indigo-600" />
                <span>Upload Therapy</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 opacity-60" />
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenScheduleModal();
                setMobileOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Calendar className="h-4 w-4 text-slate-400" />
                <span>Release Calendar</span>
              </span>
              {counts.scheduled > 0 && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200 tabular-nums">
                  {counts.scheduled}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Profile & Logout */}
      <div className="space-y-2.5 border-t border-slate-100 pt-3.5">
        <div className="flex items-center gap-2.5 px-2 py-1">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-[11px] font-semibold text-white">
            {profile.avatarDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatarDataUrl}
                alt={profile.name}
                className="h-full w-full object-cover"
              />
            ) : (
              getInitials(profile.name)
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">
              {profile.name}
            </p>
            <p className="truncate text-[10px] text-slate-500">
              Platform Administrator
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onLogout();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl border border-rose-200/70 bg-rose-50/50 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100/70 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile / Tablet Compact Sidebar Toggle */}
      <div className="mb-5 lg:hidden">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <ShieldCheck className="h-3.5 w-3.5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-950">
                {SECTION_LABELS[activeSection]}
              </p>
              <p className="text-[11px] text-slate-500">KindStep Admin</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close admin menu" : "Open admin menu"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            {mobileOpen ? (
              <>
                <X className="h-3.5 w-3.5" />
                Close
              </>
            ) : (
              <>
                <Menu className="h-3.5 w-3.5" />
                Menu
              </>
            )}
          </button>
        </div>

        <AnimatePresence>
          {mobileOpen && (
            <motion.aside
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-md"
            >
              {navContent}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* Desktop Fixed Sidebar */}
      <aside
        aria-label="Admin sidebar navigation"
        className="hidden lg:fixed lg:bottom-0 lg:left-0 lg:top-14 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-slate-200 lg:bg-white lg:p-4"
      >
        {navContent}
      </aside>
    </>
  );
}
