"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  CreditCard,
  Film,
  HelpCircle,
  Menu,
  PlayCircle,
  ReceiptText,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { NavProgressBar } from "@/components/layout/NavProgressBar";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchResultSkeletons } from "@/components/ui/loaders";
import { POP_VARIANTS, SPRING_SNAPPY, TRANSITION_FAST } from "@/shared/constants/motion";
import { canPlanAccessTier, getPlanById } from "@/shared/constants/plans";
import type { VideoRecord } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import { formatTimestamp } from "@/shared/utils/format";
import { setUserLoggedIn, useUserStore } from "@/client/store/user-store";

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

function BrandMark({
  onClick,
}: {
  onClick: () => void;
}) {
  return (
    <Link
      href="/"
      prefetch
      onClick={onClick}
      className="group flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
    >
      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-indigo-700 text-white shadow-xs transition-transform duration-200 group-hover:scale-105">
        <Film className="h-4 w-4" />
      </div>
      <span className="font-display text-base font-bold tracking-tight text-slate-950">
        Autism
      </span>
    </Link>
  );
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

  // Eagerly prefetch primary routes during browser idle time for instant navigation
  React.useEffect(() => {
    const routesToWarm = isAdminRoute
      ? ["/", "/admin"]
      : [
          "/",
          "/subscriptions",
          "/purchase-history",
          "/help-support",
          "/account-settings",
          "/admin",
        ];

    const warmRoutes = () => {
      for (const route of routesToWarm) {
        if (route !== pathname) {
          router.prefetch(route);
        }
      }
    };

    if ("requestIdleCallback" in window) {
      const idleId = window.requestIdleCallback(warmRoutes, { timeout: 1200 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timer = globalThis.setTimeout(warmRoutes, 400);
    return () => globalThis.clearTimeout(timer);
  }, [isAdminRoute, pathname, router]);

  React.useEffect(() => {
    if (isAdminRoute || videosLoaded) return;
    let active = true;

    const loadVideos = () => {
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
    };

    if (searchFocused || searchQuery.trim().length > 0) {
      loadVideos();
      return () => {
        active = false;
      };
    }

    if ("requestIdleCallback" in window) {
      const idleId = window.requestIdleCallback(loadVideos, { timeout: 1800 });
      return () => {
        active = false;
        window.cancelIdleCallback(idleId);
      };
    }

    const timer = globalThis.setTimeout(loadVideos, 700);
    return () => {
      active = false;
      globalThis.clearTimeout(timer);
    };
  }, [isAdminRoute, videosLoaded, searchFocused, searchQuery]);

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
    const targetUrl = `/?video=${encodeURIComponent(videoId)}`;
    if (pathname === "/") {
      window.history.pushState(null, "", targetUrl);
      window.dispatchEvent(new PopStateEvent("popstate"));
      return;
    }
    router.push(targetUrl);
  };

  const currentTarget = pendingHref ?? pathname;
  const isNavigating = pendingHref !== null && pendingHref !== pathname;

  if (isAdminRoute) {
    return (
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
        <NavProgressBar active={isNavigating} />

        <div className="flex h-14 w-full items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandMark onClick={() => setPendingHref("/")} />

          <nav
            aria-label="Workspace mode"
            className="relative flex items-center rounded-full border border-slate-200/90 bg-slate-100/90 p-1"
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
                  aria-current={active ? "page" : undefined}
                  onMouseEnter={() => router.prefetch(item.href)}
                  onClick={() => setPendingHref(item.href)}
                  className={cn(
                    "relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 sm:text-sm",
                    active
                      ? "text-slate-950"
                      : "text-slate-500 hover:text-slate-900"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="top-nav-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 -z-10 rounded-full bg-white shadow-xs ring-1 ring-slate-200/90"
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
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
      <NavProgressBar active={isNavigating} />

      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <BrandMark onClick={() => setPendingHref("/")} />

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
                  aria-current={active ? "page" : undefined}
                  onMouseEnter={() => router.prefetch(item.href)}
                  onClick={() => setPendingHref(item.href)}
                  className={cn(
                    "relative whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                    active
                      ? "text-slate-950"
                      : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-950"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="user-top-nav-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 -z-10 rounded-full bg-slate-100 ring-1 ring-slate-200/90"
                    />
                  )}
                  {item.label}
                </Link>
              );
            })}
          </nav>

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
                className="h-8 w-full rounded-full border border-slate-200/90 bg-slate-50/90 pl-8 pr-7 text-xs font-medium text-slate-900 placeholder:text-slate-400 transition hover:border-slate-300 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 cursor-pointer text-slate-400 transition-colors hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <AnimatePresence>
              {searchFocused && (
                <motion.div
                  variants={POP_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="surface-popover absolute left-0 right-0 top-10 z-50 overflow-hidden rounded-2xl"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-3 py-2 text-[11px] font-semibold text-slate-500">
                    <span>Available on {currentPlanMeta.title} Plan</span>
                    {currentPlanMeta.maxTherapies !== null && (
                      <Link
                        href="/subscriptions"
                        onClick={() => setSearchFocused(false)}
                        className="text-indigo-600 hover:text-indigo-700 hover:underline"
                      >
                        Upgrade
                      </Link>
                    )}
                  </div>

                  {!videosLoaded ? (
                    <SearchResultSkeletons count={4} />
                  ) : filteredTherapies.length === 0 ? (
                    <EmptyState
                      compact
                      icon={Search}
                      title="No data found"
                      description={
                        videos.length === 0
                          ? "No published therapies yet."
                          : `No therapies matching "${searchQuery}" on your ${currentPlanMeta.title} plan.`
                      }
                    />
                  ) : (
                    <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto p-1">
                      {filteredTherapies.map((vid) => (
                        <li key={vid.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectTherapy(vid.id)}
                            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition hover:bg-indigo-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {vid.title}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {vid.category} · {vid.chapters.length} steps
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600 tabular-nums">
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

        <div className="flex shrink-0 items-center gap-2">
          <ProfileMenu
            ref={profileMenuRef}
            profile={profile}
            planTitle={currentPlanMeta.title}
            loggedIn={loggedIn}
            open={profileOpen}
            onToggle={() => setProfileOpen((v) => !v)}
            onClose={() => setProfileOpen(false)}
            onPrefetch={(href) => router.prefetch(href)}
            onLogin={() => setUserLoggedIn(true)}
            onLogout={() => {
              setProfileOpen(false);
              setUserLoggedIn(false);
            }}
          />

          <button
            type="button"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 lg:hidden"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={TRANSITION_FAST}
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
                  aria-label="Search therapies"
                  className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-8 pr-4 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
                />
              </div>

              {searchQuery.trim() && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-1">
                  {!videosLoaded ? (
                    <SearchResultSkeletons count={3} />
                  ) : filteredTherapies.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-slate-500">
                      No data found on {currentPlanMeta.title} plan.
                    </p>
                  ) : (
                    filteredTherapies.map((vid) => (
                      <button
                        key={vid.id}
                        type="button"
                        onClick={() => handleSelectTherapy(vid.id)}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-800 hover:bg-white"
                      >
                        <span className="truncate">{vid.title}</span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatTimestamp(vid.duration)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-1.5">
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
                      prefetch
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        setPendingHref(item.href);
                        setMobileOpen(false);
                      }}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition",
                        active
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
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
