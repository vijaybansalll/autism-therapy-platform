"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  CreditCard,
  Film,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { SPRING_SNAPPY, TRANSITION_FAST } from "@/shared/constants/motion";
import { cn } from "@/shared/utils/cn";
import { getInitials } from "@/shared/utils/format";
import { setUserLoggedIn, useUserStore } from "@/client/store/user-store";

interface AdminSidebarProps {
  counts: {
    videos: number;
    users: number;
    plans: number;
  };
}

export function AdminSidebar({ counts }: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile } = useUserStore();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const primaryItems: Array<{
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    exact?: boolean;
  }> = [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
    {
      href: "/admin/therapies",
      label: "Therapies",
      icon: Film,
      badge: counts.videos,
    },
    {
      href: "/admin/subscriptions",
      label: "Subscriptions",
      icon: CreditCard,
      badge: counts.plans,
    },
    {
      href: "/admin/users",
      label: "Users",
      icon: Users,
      badge: counts.users,
    },
  ];

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    const warm = () => {
      for (const item of primaryItems) {
        if (item.href !== pathname) {
          router.prefetch(item.href);
        }
      }
      router.prefetch("/admin/therapies/new");
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(warm, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = globalThis.setTimeout(warm, 350);
    return () => globalThis.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, router]);

  const activeLabel =
    primaryItems.find((item) =>
      item.exact ? pathname === item.href : pathname.startsWith(item.href)
    )?.label ?? "Dashboard";

  const handleLogout = () => {
    setMobileOpen(false);
    setUserLoggedIn(false);
    router.push("/");
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="space-y-2">
        <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Management
        </p>
        <nav aria-label="Admin sections" className="space-y-1">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                aria-current={active ? "page" : undefined}
                onMouseEnter={() => router.prefetch(item.href)}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "relative z-10 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 sm:text-sm",
                  active
                    ? "text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-950"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="admin-sidebar-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 -z-10 rounded-xl bg-indigo-50 ring-1 ring-indigo-200/90"
                  />
                )}
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "text-indigo-600" : "text-slate-400"
                    )}
                  />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
                      active
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-100 text-slate-600"
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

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
              getInitials(profile.name, "A")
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
          onClick={handleLogout}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-rose-200/70 bg-rose-50/50 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="mb-5 lg:hidden">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <ShieldCheck className="h-3.5 w-3.5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-950">
                {activeLabel}
              </p>
              <p className="text-[11px] text-slate-500">Autism Admin</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close admin menu" : "Open admin menu"}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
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
              transition={TRANSITION_FAST}
              className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
            >
              {navContent}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <aside
        aria-label="Admin sidebar navigation"
        className="hidden lg:fixed lg:bottom-0 lg:left-0 lg:top-14 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-slate-200 lg:bg-white lg:p-4"
      >
        {navContent}
      </aside>
    </>
  );
}
