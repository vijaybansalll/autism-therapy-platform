'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldCheck, LogOut, Bell, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TopNavProgress } from '@/components/TopNavProgress';
import { cn } from '@/lib/utils';
import { clearClientCache, setCached } from '@/lib/client-cache';
import type { UserRole } from '@/lib/types';

interface PortalNavProps {
  userName: string;
  role: UserRole;
  activeChildName?: string;
  activeChildId?: string;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link_href: string | null;
  is_read: number;
}

export function PortalNav({ userName, role, activeChildName, activeChildId }: PortalNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setNavigatingTo(null);
  }, [pathname]);

  useEffect(() => {
    fetch('/api/notifications')
      .then((r) => (r.ok ? r.json() : { notifications: [] }))
      .then((d) => setNotifications(d.notifications || []))
      .catch(() => {});
  }, []);

  function warmRoute(href: string) {
    router.prefetch(href);
    if (!activeChildId) return;
    if (href === '/parent/learn') {
      fetch(`/api/therapy/videos?childId=${activeChildId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setCached(`videos:${activeChildId}`, d))
        .catch(() => {});
    } else if (href === '/parent/practise') {
      Promise.all([
        fetch(`/api/practice?childId=${activeChildId}`).then((r) => (r.ok ? r.json() : null)),
        fetch(`/api/live-sessions?childId=${activeChildId}`).then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([p, s]) => {
          if (p) setCached(`practice:${activeChildId}`, p);
          if (s) setCached(`sessions:${activeChildId}`, s);
        })
        .catch(() => {});
    } else if (href === '/parent/progress') {
      fetch(`/api/children/${activeChildId}/progress`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setCached(`progress:${activeChildId}`, d))
        .catch(() => {});
    } else if (href === '/parent/billing') {
      Promise.all([
        fetch('/api/subscriptions/plans').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/subscriptions/checkout').then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([p, b]) => {
          if (p) setCached('plans', p);
          if (b) setCached('billing', b);
        })
        .catch(() => {});
    }
  }

  async function markAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    await fetch('/api/notifications', { method: 'PATCH' });
  }

  async function handleLogout() {
    setSigningOut(true);
    clearClientCache();
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/auth/login');
  }

  const parentLinks = [
    { href: '/parent', label: 'Dashboard' },
    { href: '/parent/learn', label: 'Learn & AI' },
    { href: '/parent/practise', label: 'Practise' },
    { href: '/parent/progress', label: 'Progress' },
    { href: '/parent/consents', label: 'Consents' },
    { href: '/parent/billing', label: 'Billing' },
  ];

  const links =
    role === 'parent'
      ? parentLinks
      : role === 'therapist'
        ? [{ href: '/therapist', label: 'Clinical Workspace' }]
        : role === 'content_manager'
          ? [{ href: '/therapist', label: 'Content Studio' }]
          : [{ href: '/admin', label: 'Governance' }];

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  return (
    <>
      <TopNavProgress navigatingTo={navigatingTo} />
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              prefetch={true}
              onClick={() => setNavigatingTo('/')}
              className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-slate-900 transition-opacity hover:opacity-80"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                <ShieldCheck className="h-4 w-4" />
              </span>
              KinderPath AU
            </Link>
            <Badge variant="secondary" className="hidden uppercase sm:inline-flex">
              {role.replace('_', ' ')}
            </Badge>
            {activeChildName && (
              <Badge variant="outline" className="hidden md:inline-flex">
                {activeChildName}
              </Badge>
            )}
          </div>

          <nav className="flex items-center gap-1.5 overflow-x-auto">
            {links.map((item) => {
              const active = pathname === item.href;
              const isPending = navigatingTo === item.href && !active;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onMouseEnter={() => warmRoute(item.href)}
                  onFocus={() => warmRoute(item.href)}
                  onClick={() => {
                    if (!active) setNavigatingTo(item.href);
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-all duration-150 active:scale-[0.97] whitespace-nowrap',
                    active || isPending
                      ? 'bg-blue-50 text-primary font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )}
                >
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="relative flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="relative h-8 w-8"
              onClick={() => setShowNotifs((s) => !s)}
              aria-label="Notifications"
            >
              <Bell className="h-3.5 w-3.5" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                  {unreadCount}
                </span>
              )}
            </Button>

            {showNotifs && (
              <div className="animate-toast-in absolute right-0 top-11 z-40 w-72 rounded-xl border border-border bg-card p-3 shadow-lg">
                <div className="flex items-center justify-between pb-2">
                  <span className="text-xs font-semibold">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      Mark read
                    </button>
                  )}
                </div>
                <div className="max-h-56 space-y-1.5 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="py-2 text-xs text-muted-foreground">No notifications.</p>
                  ) : (
                    notifications.map((n) => (
                      <Link
                        key={n.id}
                        href={n.link_href || '#'}
                        prefetch={true}
                        onClick={() => setShowNotifs(false)}
                        className={cn(
                          'block rounded-md border p-2 text-xs transition-colors hover:bg-secondary/50',
                          n.is_read === 0 ? 'border-primary/30 bg-accent/60' : 'border-border'
                        )}
                      >
                        <p className="font-medium">{n.title}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{n.body}</p>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}

            <span className="hidden text-xs text-muted-foreground lg:inline">{userName}</span>
            <Button variant="ghost" size="sm" onClick={handleLogout} disabled={signingOut} className="h-8 px-2.5 text-xs">
              {signingOut ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </Button>
          </div>
        </div>
      </header>
    </>
  );
}
