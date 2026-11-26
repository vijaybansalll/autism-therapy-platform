"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { Film, ShieldCheck, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Lessons", icon: UserCheck },
  { href: "/admin", label: "Admin", icon: ShieldCheck },
] as const;

export function TopNav() {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);

  React.useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const currentTarget = pendingHref ?? pathname;
  const isNavigating = pendingHref !== null && pendingHref !== pathname;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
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
          <span className="text-base font-extrabold tracking-tight text-slate-950">
            KindStep
          </span>
        </Link>

        <nav
          aria-label="Workspace mode"
          className="relative flex items-center rounded-full border border-slate-200 bg-slate-100 p-1"
        >
          {NAV_ITEMS.map((item) => {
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
                  "relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold transition-colors sm:text-sm",
                  active ? "text-slate-950" : "text-slate-500 hover:text-slate-800"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="top-nav-pill"
                    transition={{ type: "spring", stiffness: 520, damping: 36 }}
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
