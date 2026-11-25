'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ShieldCheck,
  LogOut,
  HeartHandshake,
  Stethoscope,
  Settings,
  Bell,
  FileEdit,
} from 'lucide-react';
import type { UserRole } from '@/lib/types';

interface PortalNavProps {
  userName: string;
  role: UserRole;
  activeChildName?: string;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link_href: string | null;
  is_read: number;
  created_at: string;
}

export function PortalNav({ userName, role, activeChildName }: PortalNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);

  useEffect(() => {
    fetch('/api/notifications')
      .then((r) => (r.ok ? r.json() : { notifications: [] }))
      .then((d) => setNotifications(d.notifications || []))
      .catch(() => {});
  }, [pathname]);

  async function markAllRead() {
    await fetch('/api/notifications', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/auth/login');
    router.refresh();
  }

  const parentLinks = [
    { href: '/parent', label: 'Dashboard' },
    { href: '/parent/learn', label: 'Learn & AI' },
    { href: '/parent/practise', label: 'Practise & Live' },
    { href: '/parent/progress', label: 'Progress' },
    { href: '/parent/consents', label: 'Child & Consents' },
    { href: '/parent/billing', label: 'Subscription' },
  ];

  const therapistLinks = [{ href: '/therapist', label: 'Caseload & Clinical Queue' }];
  const contentLinks = [{ href: '/therapist', label: 'Content Publishing' }];
  const adminLinks = [{ href: '/admin', label: 'Governance & Audit' }];

  const links =
    role === 'parent'
      ? parentLinks
      : role === 'therapist'
        ? therapistLinks
        : role === 'content_manager'
          ? contentLinks
          : adminLinks;

  const RoleIcon =
    role === 'parent'
      ? HeartHandshake
      : role === 'therapist'
        ? Stethoscope
        : role === 'content_manager'
          ? FileEdit
          : Settings;

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  return (
    <header className="sticky top-0 z-30 border-b border-teal-900/10 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 font-semibold text-teal-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="text-base tracking-tight">KinderPath AU</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 ring-1 ring-teal-700/15">
            <RoleIcon className="h-3.5 w-3.5" />
            {role.replace('_', ' ').toUpperCase()}
          </span>
          {activeChildName && (
            <span className="hidden rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 ring-1 ring-amber-600/20 md:inline-flex">
              Child: {activeChildName}
            </span>
          )}
        </div>

        <nav className="flex flex-wrap items-center gap-1">
          {links.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:bg-teal-50 hover:text-teal-900'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="relative flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowNotifs((s) => !s)}
            aria-label="Notifications"
            className="relative rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-600 text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifs && (
            <div className="absolute right-0 top-12 z-40 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-teal-950">Notifications</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="text-[11px] font-semibold text-teal-700 hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="mt-2.5 max-h-64 space-y-2 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500">No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <Link
                      key={n.id}
                      href={n.link_href || '#'}
                      onClick={() => setShowNotifs(false)}
                      className={`block rounded-xl border p-2.5 text-xs ${
                        n.is_read === 0
                          ? 'border-teal-200 bg-teal-50/60'
                          : 'border-slate-100 bg-slate-50/50'
                      }`}
                    >
                      <p className="font-semibold text-teal-950">{n.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">{n.body}</p>
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}

          <span className="hidden text-sm text-slate-600 sm:inline">{userName}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
