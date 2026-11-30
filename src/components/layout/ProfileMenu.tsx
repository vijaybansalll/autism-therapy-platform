"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown,
  CreditCard,
  HelpCircle,
  LogIn,
  LogOut,
  ReceiptText,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { POP_VARIANTS } from "@/shared/constants/motion";
import type { UserProfile } from "@/client/store/user-store";
import { cn } from "@/shared/utils/cn";
import { getInitials } from "@/shared/utils/format";

interface ProfileMenuProps {
  profile: UserProfile;
  planTitle: string;
  loggedIn: boolean;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onPrefetch?: (href: string) => void;
  onLogin: () => void;
  onLogout: () => void;
}

const MENU_ITEMS = [
  { href: "/account-settings", label: "Account Settings", icon: Settings },
  { href: "/purchase-history", label: "Purchase History", icon: ReceiptText },
  { href: "/subscriptions", label: "Subscriptions", icon: CreditCard },
  { href: "/help-support", label: "Help & Support", icon: HelpCircle },
  { href: "/admin", label: "Admin Studio", icon: ShieldCheck },
] as const;

export const ProfileMenu = React.forwardRef<HTMLDivElement, ProfileMenuProps>(
  function ProfileMenu(
    {
      profile,
      planTitle,
      loggedIn,
      open,
      onToggle,
      onClose,
      onPrefetch,
      onLogin,
      onLogout,
    },
    ref
  ) {
    if (!loggedIn) {
      return (
        <button
          type="button"
          onClick={onLogin}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-slate-950 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
        >
          <LogIn className="h-3.5 w-3.5" />
          <span>Sign In</span>
        </button>
      );
    }

    return (
      <div ref={ref} className="relative">
        <button
          type="button"
          aria-label="Open profile menu"
          aria-expanded={open}
          onClick={onToggle}
          className="flex cursor-pointer items-center gap-2 rounded-full border border-slate-200/90 bg-white py-1 pl-1 pr-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-600 text-[11px] font-semibold text-white">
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
          <span className="hidden max-w-[110px] truncate text-xs font-semibold text-slate-800 sm:inline">
            {profile.name}
          </span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-slate-400 transition-transform duration-150",
              open && "rotate-180"
            )}
          />
        </button>

        <AnimatePresence>
          {open && (
            <motion.div
              variants={POP_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              role="menu"
              className="surface-popover absolute right-0 top-11 z-50 w-60 rounded-2xl p-1.5"
            >
              <div className="border-b border-slate-100 px-3 py-2.5">
                <p className="truncate text-xs font-semibold text-slate-950">
                  {profile.name}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {profile.email}
                </p>
                <span className="mt-1.5 inline-flex items-center rounded-full border border-indigo-200/80 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                  {planTitle} Plan
                </span>
              </div>

              <div className="space-y-0.5 py-1">
                {MENU_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch
                      role="menuitem"
                      onMouseEnter={() => onPrefetch?.(item.href)}
                      onFocus={() => onPrefetch?.(item.href)}
                      onClick={onClose}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                    >
                      <Icon className="h-3.5 w-3.5 text-slate-500" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={onLogout}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-600 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }
);
