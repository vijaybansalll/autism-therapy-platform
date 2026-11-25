'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldCheck, LogOut, HeartHandshake, Stethoscope, Settings } from 'lucide-react';
import type { UserRole } from '@/lib/types';

interface PortalNavProps {
  userName: string;
  role: UserRole;
  activeChildName?: string;
}

export function PortalNav({ userName, role, activeChildName }: PortalNavProps) {
  const pathname = usePathname();
  const router = useRouter();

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

  const therapistLinks = [
    { href: '/therapist', label: 'Caseload & Reviews' },
  ];

  const adminLinks = [
    { href: '/admin', label: 'Governance & Audit' },
  ];

  const links =
    role === 'parent' ? parentLinks : role === 'therapist' ? therapistLinks : adminLinks;

  const RoleIcon =
    role === 'parent' ? HeartHandshake : role === 'therapist' ? Stethoscope : Settings;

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
            {role.toUpperCase()} PORTAL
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

        <div className="flex items-center gap-3">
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
