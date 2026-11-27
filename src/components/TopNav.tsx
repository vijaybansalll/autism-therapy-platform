"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import {
  ChevronDown,
  CreditCard,
  Film,
  HelpCircle,
  LogIn,
  LogOut,
  Menu,
  PlayCircle,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { canPlanAccessTier, getPlanById } from "@/lib/subscriptions-data";
import type { VideoRecord } from "@/lib/types";
import { setUserLoggedIn, useUserStore } from "@/lib/user-client-store";
import { cn, formatTimestamp } from "@/lib/utils";

const USER_NAV_LINKS = [
  { href: "/", label: "Lessons", icon: PlayCircle },
  { href: "/subscriptions", label: "Subscriptions", icon: CreditCard },
  { href: "/purchase-history", label: "Purchase History", icon: ReceiptText },
  { href: "/help-support", label: "Help & Support", icon: HelpCircle },
] as const;

const ADMIN_NAV_ITEMS = [
  { href: "/", label: "User", icon: UserCheck },
  { href: "/admin", label: "Admin", icon: ShieldCheck },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const isAdminRoute = pathname.startsWith("/admin");

  const { profile, enrolledPlan, loggedIn } = useUserStore();
  const currentPlanMeta = getPlanById(enrolledPlan);

  const [pendingHref, setPendingHref] = React.useState<string | null>(null);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  // Quick search state
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [videos, setVideos] = React.useState<VideoRecord[]>([]);
  const [videosLoaded, setVideosLoaded] = React.useState(false);

  const profileMenuRef = React.useRef<HTMLDivElement | null>(null);
  const searchWrapperRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setPendingHref(null);
    setProfileOpen(false);
    setMobileOpen(false);
    setSearchFocused(false);
  }, [pathname]);

  React.useEffect(() => {
    if (isAdminRoute || videosLoaded) return;
    let active = true;
    fetch("/api/videos?published=true")
      .then((res) => (res.ok ? res.json() : { videos: [] }))
      .then((data: { videos?: VideoRecord[] }) => {
        if (!active) return;
        setVideos(Array.isArray(data.videos) ? data.videos : []);
        setVideosLoaded(true);
      })
      .catch(() => {
        if (active) setVideosLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [isAdminRoute, videosLoaded]);

  React.useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setProfileOpen(false);
        setSearchFocused(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const planTherapies = React.useMemo(() => {
    const allowed = videos.filter((vid) =>
      canPlanAccessTier(enrolledPlan, vid.subscriptionType)
    );
    if (currentPlanMeta.maxTherapies === null) return allowed;
    return allowed.slice(0, currentPlanMeta.maxTherapies);
  }, [videos, enrolledPlan, currentPlanMeta.maxTherapies]);

  const filteredTherapies = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return planTherapies.slice(0, 5);
    return planTherapies.filter((vid) => {
      const haystack = [
        vid.title,
        vid.category,
        vid.description,
        ...vid.chapters.map((c) => c.title),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [planTherapies, searchQuery]);

  const handleSelectTherapy = (videoId: string) => {
    setSearchFocused(false);
    setMobileOpen(false);
    setSearchQuery("");
    router.push(`/?video=${encodeURIComponent(videoId)}`);
  };

  const currentTarget = pendingHref ?? pathname;
  const isNavigating = pendingHref !== null && pendingHref !== pathname;

  if (isAdminRoute) {
    return (
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <AnimatePresence>
          {isNavigating && (
            <motion.div
              initial={{ scaleX: 0, opacity: 1 }}
              animate={{ scaleX: 0.85, opacity: 1 }}
              exit={{ scaleX: 1, opacity: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              style={{ transformOrigin: "left" }}
              className="absolute left-0 right-0 top-0 h-[2px] bg-indigo-600"
            />
          )}
        </AnimatePresence>

        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            prefetch
            onClick={() => setPendingHref("/")}
            className="group flex items-center gap-2"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-white shadow-sm">
              <Film className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
            </div>
            <span className="text-base font-semibold tracking-tight text-slate-950">
              KindStep
            </span>
          </Link>

          <nav
            aria-label="Workspace mode"
            className="relative flex items-center rounded-full border border-slate-200 bg-slate-100 p-1"
          >
            {ADMIN_NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? currentTarget === "/"
                  : currentTarget.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch
                  onClick={() => setPendingHref(item.href)}
                  className={cn(
                    "relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-colors sm:text-sm",
                    active
                      ? "text-slate-950"
                      : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="top-nav-pill"
                      transition={{
                        type: "spring",
                        stiffness: 520,
                        damping: 36,
                      }}
                      className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm ring-1 ring-slate-200"
                    />
                  )}
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
      {/* Instant top progress hairline while route transitions */}
      <AnimatePresence>
        {isNavigating && (
          <motion.div
            initial={{ scaleX: 0, opacity: 1 }}
            animate={{ scaleX: 0.85, opacity: 1 }}
            exit={{ scaleX: 1, opacity: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            style={{ transformOrigin: "left" }}
            className="absolute left-0 right-0 top-0 h-[2px] bg-indigo-600"
          />
        )}
      </AnimatePresence>

      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Logo */}
        <Link
          href="/"
          prefetch
          onClick={() => setPendingHref("/")}
          className="group flex shrink-0 items-center gap-2"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-white shadow-xs">
            <Film className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
          </div>
          <span className="text-base font-semibold tracking-tight text-slate-950">
            KindStep
          </span>
        </Link>

        {/* Middle: Nav Links + Quick Search Bar */}
        <div className="hidden min-w-0 flex-1 items-center justify-center gap-4 lg:flex">
          <nav aria-label="User navigation" className="flex items-center gap-1">
            {USER_NAV_LINKS.map((item) => {
              const active =
                item.href === "/"
                  ? currentTarget === "/"
                  : currentTarget.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch
                  onClick={() => setPendingHref(item.href)}
                  className={cn(
                    "relative rounded-full px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                    active
                      ? "text-slate-950"
                      : "text-slate-500 hover:bg-slate-100/80 hover:text-slate-950"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="user-top-nav-pill"
                      transition={{
                        type: "spring",
                        stiffness: 520,
                        damping: 36,
                      }}
                      className="absolute inset-0 -z-10 rounded-full bg-slate-100 ring-1 ring-slate-200/80"
                    />
                  )}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Quick Search Bar for Current Plan Therapies */}
          <div ref={searchWrapperRef} className="relative w-full max-w-xs">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder={`Search ${currentPlanMeta.title} therapies…`}
                aria-label="Search available therapies on your current plan"
                className="h-8 w-full rounded-full border border-slate-200 bg-slate-50/80 pl-8 pr-7 text-xs font-medium text-slate-900 placeholder:text-slate-400 transition focus:border-slate-400 focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <AnimatePresence>
              {searchFocused && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.14 }}
                  className="absolute left-0 right-0 top-10 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3 py-2 text-[11px] font-semibold text-slate-500">
                    <span>Available on {currentPlanMeta.title} Plan</span>
                    {currentPlanMeta.maxTherapies !== null && (
                      <Link
                        href="/subscriptions"
                        onClick={() => setSearchFocused(false)}
                        className="text-indigo-600 hover:underline"
                      >
                        Upgrade
                      </Link>
                    )}
                  </div>

                  {filteredTherapies.length === 0 ? (
                    <div className="px-3.5 py-4 text-center text-xs text-slate-500">
                      {videos.length === 0
                        ? "No published therapies yet."
                        : `No therapies matching "${searchQuery}" on your ${currentPlanMeta.title} plan.`}
                    </div>
                  ) : (
                    <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto p-1">
                      {filteredTherapies.map((vid) => (
                        <li key={vid.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectTherapy(vid.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-50 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {vid.title}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {vid.category} · {vid.chapters.length} steps
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                              {formatTimestamp(vid.duration)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Right: Profile Module + Dropdown & Mobile Toggle */}
        <div className="flex shrink-0 items-center gap-2">
          {!loggedIn ? (
            <button
              type="button"
              onClick={() => setUserLoggedIn(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-950 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
          ) : (
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                aria-label="Open profile menu"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-[11px] font-semibold text-white">
                  {profile.avatarDataUrl ? (
                    <img
                      src={profile.avatarDataUrl}
                      alt={profile.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(profile.name)
                  )}
                </span>
                <span className="hidden max-w-[110px] truncate text-xs font-medium text-slate-800 sm:inline">
                  {profile.name}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-slate-400 transition-transform duration-150",
                    profileOpen && "rotate-180"
                  )}
                />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    role="menu"
                    className="absolute right-0 top-11 z-50 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
                  >
                    <div className="border-b border-slate-100 px-3 py-2.5">
                      <p className="truncate text-xs font-semibold text-slate-950">
                        {profile.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {profile.email}
                      </p>
                      <span className="mt-1.5 inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {currentPlanMeta.title} Plan
                      </span>
                    </div>

                    <div className="space-y-0.5 py-1">
                      <Link
                        href="/account-settings"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
                      >
                        <Settings className="h-3.5 w-3.5 text-slate-500" />
                        <span>Account Settings</span>
                      </Link>
                      <Link
                        href="/purchase-history"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
                      >
                        <ReceiptText className="h-3.5 w-3.5 text-slate-500" />
                        <span>Purchase History</span>
                      </Link>
                      <Link
                        href="/subscriptions"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
                      >
                        <CreditCard className="h-3.5 w-3.5 text-slate-500" />
                        <span>Subscriptions</span>
                      </Link>
                      <Link
                        href="/help-support"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
                      >
                        <HelpCircle className="h-3.5 w-3.5 text-slate-500" />
                        <span>Help & Support</span>
                      </Link>
                      <Link
                        href="/admin"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
                        <span>Admin Studio</span>
                      </Link>
                    </div>

                    <div className="border-t border-slate-100 pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileOpen(false);
                          setUserLoggedIn(false);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-600 transition hover:bg-rose-50 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 lg:hidden cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer: Search + Nav Links */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-t border-slate-200/80 bg-white px-4 py-3 lg:hidden"
          >
            <div className="space-y-3">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${currentPlanMeta.title} therapies…`}
                  className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-8 pr-4 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
                />
              </div>

              {searchQuery.trim() && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-1">
                  {filteredTherapies.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-slate-500">
                      No therapies found on {currentPlanMeta.title} plan.
                    </p>
                  ) : (
                    filteredTherapies.map((vid) => (
                      <button
                        key={vid.id}
                        type="button"
                        onClick={() => handleSelectTherapy(vid.id)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-800 hover:bg-white cursor-pointer"
                      >
                        <span className="truncate">{vid.title}</span>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {formatTimestamp(vid.duration)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              <nav className="grid grid-cols-2 gap-1.5">
                {USER_NAV_LINKS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? currentTarget === "/"
                      : currentTarget.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => {
                        setPendingHref(item.href);
                        setMobileOpen(false);
                      }}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium",
                        active
                          ? "border-slate-950 bg-slate-950 text-white"
                          : "border-slate-200 bg-white text-slate-700"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
