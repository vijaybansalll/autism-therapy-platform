"use client";

import * as React from "react";
import {
  getPlanById,
  type BillingCycle,
  type PlanId,
} from "@/shared/constants/plans";

export interface UserProfile {
  name: string;
  email: string;
  avatarDataUrl: string | null;
  role: string;
  childName: string;
  childAge: string;
  therapyFocus: string;
  bio: string;
}

export interface PurchaseRecord {
  id: string;
  planId: PlanId;
  planTitle: string;
  billing: BillingCycle;
  amount: number;
  purchasedAt: string;
  status: "active" | "previous";
}

export type DocumentCategory =
  | "Medical History"
  | "Assessment / Evaluation"
  | "Therapy Plan / IEP"
  | "Prescription / Report"
  | "Other";

export interface UserDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  mimeType: string;
  size: number;
  dataUrl: string;
  notes?: string;
  uploadedAt: string;
}

export interface UserStoreState {
  profile: UserProfile;
  enrolledPlan: PlanId | null;
  purchases: PurchaseRecord[];
  documents: UserDocument[];
  loggedIn: boolean;
  hydrated: boolean;
}

const PROFILE_KEY = "kindstep-user-profile";
const PLAN_KEY = "kindstep-enrolled-plan";
const PURCHASES_KEY = "kindstep-purchase-history";
const DOCUMENTS_KEY = "kindstep-user-documents";
const AUTH_KEY = "kindstep-user-logged-in";
const STORE_EVENT = "kindstep-user-store-updated";

export const DEFAULT_PROFILE: UserProfile = {
  name: "Maya Patel",
  email: "maya.patel@example.com",
  avatarDataUrl: null,
  role: "Parent / Caregiver",
  childName: "Aarav",
  childAge: "6 years",
  therapyFocus: "Speech & Joint Attention",
  bio: "Practicing daily visual-cue and communication routines at home.",
};

function isPlanId(value: unknown): value is PlanId {
  return (
    value === "basic" ||
    value === "intermediate" ||
    value === "advance" ||
    value === "ultra"
  );
}

export function readUserStore(): UserStoreState {
  if (typeof window === "undefined") {
    return {
      profile: DEFAULT_PROFILE,
      enrolledPlan: null,
      purchases: [],
      documents: [],
      loggedIn: true,
      hydrated: false,
    };
  }

  let profile = DEFAULT_PROFILE;
  try {
    const rawProfile = window.localStorage.getItem(PROFILE_KEY);
    if (rawProfile) {
      const parsed = JSON.parse(rawProfile) as Partial<UserProfile>;
      profile = { ...DEFAULT_PROFILE, ...parsed };
    }
  } catch {
    profile = DEFAULT_PROFILE;
  }

  let enrolledPlan: PlanId | null = null;
  try {
    const rawPlan = window.localStorage.getItem(PLAN_KEY);
    if (isPlanId(rawPlan)) enrolledPlan = rawPlan;
  } catch {
    enrolledPlan = null;
  }

  let purchases: PurchaseRecord[] = [];
  try {
    const rawPurchases = window.localStorage.getItem(PURCHASES_KEY);
    if (rawPurchases) {
      const parsed: unknown = JSON.parse(rawPurchases);
      if (Array.isArray(parsed)) purchases = parsed as PurchaseRecord[];
    }
  } catch {
    purchases = [];
  }

  if (enrolledPlan && purchases.length === 0) {
    const meta = getPlanById(enrolledPlan);
    purchases = [
      {
        id: `INV-${new Date().getFullYear()}-1001`,
        planId: meta.id,
        planTitle: meta.title,
        billing: "monthly",
        amount: meta.monthlyPrice,
        purchasedAt: new Date().toISOString(),
        status: "active",
      },
    ];
    try {
      window.localStorage.setItem(PURCHASES_KEY, JSON.stringify(purchases));
    } catch {
      // ignore storage quota errors
    }
  }

  let documents: UserDocument[] = [];
  try {
    const rawDocs = window.localStorage.getItem(DOCUMENTS_KEY);
    if (rawDocs) {
      const parsed: unknown = JSON.parse(rawDocs);
      if (Array.isArray(parsed)) documents = parsed as UserDocument[];
    }
  } catch {
    documents = [];
  }

  let loggedIn = true;
  try {
    const rawAuth = window.localStorage.getItem(AUTH_KEY);
    if (rawAuth === "false") loggedIn = false;
  } catch {
    loggedIn = true;
  }

  return {
    profile,
    enrolledPlan,
    purchases,
    documents,
    loggedIn,
    hydrated: true,
  };
}

function emitStoreChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(STORE_EVENT));
  }
}

function safeSetLocalStorage(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function saveUserProfile(nextProfile: UserProfile): void {
  if (safeSetLocalStorage(PROFILE_KEY, JSON.stringify(nextProfile))) {
    emitStoreChange();
  }
}

export function addUserDocument(
  doc: Omit<UserDocument, "id" | "uploadedAt">
): { ok: true; document: UserDocument } | { ok: false; error: string } {
  const newDoc: UserDocument = {
    ...doc,
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    uploadedAt: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    const current = readUserStore();
    const next = [newDoc, ...current.documents];
    if (!safeSetLocalStorage(DOCUMENTS_KEY, JSON.stringify(next))) {
      return {
        ok: false,
        error:
          "Browser storage limit reached. Try uploading a smaller document (under 2 MB) or removing older files.",
      };
    }
    emitStoreChange();
  }

  return { ok: true, document: newDoc };
}

export function removeUserDocument(docId: string): void {
  if (typeof window === "undefined") return;
  const current = readUserStore();
  const next = current.documents.filter((d) => d.id !== docId);
  if (safeSetLocalStorage(DOCUMENTS_KEY, JSON.stringify(next))) {
    emitStoreChange();
  }
}

export function enrollInSubscription(
  planId: PlanId,
  billing: BillingCycle
): PurchaseRecord {
  const meta = getPlanById(planId);
  const amount =
    billing === "monthly" ? meta.monthlyPrice : meta.annualPrice * 12;
  const order: PurchaseRecord = {
    id: `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    planId: meta.id,
    planTitle: meta.title,
    billing,
    amount,
    purchasedAt: new Date().toISOString(),
    status: "active",
  };

  if (typeof window !== "undefined") {
    const current = readUserStore();
    const updatedPurchases: PurchaseRecord[] = [
      order,
      ...current.purchases.map((p) => ({
        ...p,
        status: "previous" as const,
      })),
    ];
    safeSetLocalStorage(PLAN_KEY, planId);
    safeSetLocalStorage(PURCHASES_KEY, JSON.stringify(updatedPurchases));
    emitStoreChange();
  }

  return order;
}

export function setUserLoggedIn(loggedIn: boolean): void {
  if (safeSetLocalStorage(AUTH_KEY, loggedIn ? "true" : "false")) {
    emitStoreChange();
  }
}

export function useUserStore(): UserStoreState {
  const [state, setState] = React.useState<UserStoreState>({
    profile: DEFAULT_PROFILE,
    enrolledPlan: null,
    purchases: [],
    documents: [],
    loggedIn: true,
    hydrated: false,
  });

  React.useEffect(() => {
    const sync = () => setState(readUserStore());
    sync();
    window.addEventListener(STORE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(STORE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return state;
}
