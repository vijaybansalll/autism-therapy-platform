'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getCached, setCached } from '@/lib/client-cache';
import type { ChildAssentStatus, ConsentType, UserRole } from '@/lib/types';

export interface PortalChild {
  id: string;
  first_name: string;
  age_years: number;
  relationship: string;
  communication_style: string;
  sensory_preferences: string;
  support_goals: string;
  assent_status: ChildAssentStatus;
  consents: Record<ConsentType, boolean>;
  assignedTherapist: { full_name: string; specialty: string; availability_summary?: string } | null;
}

export interface PortalUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface PortalEntitlements {
  hasActiveSubscription: boolean;
  planCode: string | null;
  planName: string | null;
  includesAiAssistant: boolean;
  includesLiveSessions: boolean;
  includesPracticeReview: boolean;
}

interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'warning' | 'error';
}

interface ParentContextValue {
  loading: boolean;
  user: PortalUser | null;
  entitlements: PortalEntitlements | null;
  childrenList: PortalChild[];
  selectedChildId: string;
  setSelectedChildId: (id: string) => void;
  activeChild: PortalChild | null;
  refreshSession: () => Promise<void>;
  updateChildConsentsLocal: (childId: string, consents: Record<ConsentType, boolean>) => void;
  updateChildAssentLocal: (childId: string, assent: ChildAssentStatus) => void;
  toast: (text: string, tone?: 'info' | 'warning' | 'error') => void;
}

const PARENT_ROUTES = [
  '/parent',
  '/parent/learn',
  '/parent/practise',
  '/parent/progress',
  '/parent/consents',
  '/parent/billing',
];

const ParentPortalContext = createContext<ParentContextValue | null>(null);

export function ParentPortalProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const cachedSession = getCached<{
    user: PortalUser;
    entitlements: PortalEntitlements | null;
    childrenList: PortalChild[];
  }>('portal:session');

  const [loading, setLoading] = useState(!cachedSession);
  const [user, setUser] = useState<PortalUser | null>(cachedSession?.user ?? null);
  const [entitlements, setEntitlements] = useState<PortalEntitlements | null>(
    cachedSession?.entitlements ?? null
  );
  const [childrenList, setChildrenList] = useState<PortalChild[]>(cachedSession?.childrenList ?? []);
  const [selectedChildId, setSelectedChildId] = useState(cachedSession?.childrenList?.[0]?.id ?? '');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toast = useCallback((text: string, tone: 'info' | 'warning' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const prewarmApis = useCallback((childId: string) => {
    if (!childId) return;
    const tasks: [string, string][] = [
      [`programmes:${childId}`, `/api/programmes?childId=${childId}`],
      [`videos:${childId}`, `/api/therapy/videos?childId=${childId}`],
      [`practice:${childId}`, `/api/practice?childId=${childId}`],
      [`sessions:${childId}`, `/api/live-sessions?childId=${childId}`],
      [`progress:${childId}`, `/api/children/${childId}/progress`],
      ['plans', '/api/subscriptions/plans'],
      ['billing', '/api/subscriptions/checkout'],
    ];
    for (const [key, url] of tasks) {
      if (!getCached(key)) {
        fetch(url)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => d && setCached(key, d))
          .catch(() => {});
      }
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const [meRes, chRes] = await Promise.all([fetch('/api/auth/me'), fetch('/api/children')]);
    const meData = await meRes.json();
    if (!meData.user) {
      router.push('/auth/login');
      return;
    }
    if (meData.user.role !== 'parent') {
      router.push(
        meData.user.role === 'therapist' || meData.user.role === 'content_manager'
          ? '/therapist'
          : '/admin'
      );
      return;
    }

    const list = chRes.ok ? (((await chRes.json()).children || []) as PortalChild[]) : [];
    setUser(meData.user);
    setEntitlements(meData.entitlements || null);
    setChildrenList(list);
    setCached('portal:session', {
      user: meData.user,
      entitlements: meData.entitlements || null,
      childrenList: list,
    });

    const firstId = list[0]?.id || '';
    setSelectedChildId((prev) => (prev && list.some((c) => c.id === prev) ? prev : firstId));
    setLoading(false);

    if (firstId) prewarmApis(firstId);
  }, [router, prewarmApis]);

  useEffect(() => {
    for (const route of PARENT_ROUTES) {
      router.prefetch(route);
    }
    refreshSession();
  }, [router, refreshSession]);

  const updateChildConsentsLocal = useCallback(
    (childId: string, consents: Record<ConsentType, boolean>) => {
      setChildrenList((prev) => prev.map((c) => (c.id === childId ? { ...c, consents } : c)));
    },
    []
  );

  const updateChildAssentLocal = useCallback((childId: string, assent: ChildAssentStatus) => {
    setChildrenList((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, assent_status: assent } : c))
    );
  }, []);

  const activeChild = childrenList.find((c) => c.id === selectedChildId) || null;

  return (
    <ParentPortalContext.Provider
      value={{
        loading,
        user,
        entitlements,
        childrenList,
        selectedChildId,
        setSelectedChildId,
        activeChild,
        refreshSession,
        updateChildConsentsLocal,
        updateChildAssentLocal,
        toast,
      }}
    >
      {children}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`animate-toast-in rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-lg backdrop-blur ${
                t.tone === 'error'
                  ? 'border-red-200 bg-red-50/95 text-red-900'
                  : t.tone === 'warning'
                    ? 'border-amber-200 bg-amber-50/95 text-amber-900'
                    : 'border-blue-200 bg-card/95 text-foreground'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </ParentPortalContext.Provider>
  );
}

export function useParentPortal() {
  const ctx = useContext(ParentPortalContext);
  if (!ctx) throw new Error('useParentPortal must be used inside ParentPortalProvider');
  return ctx;
}
