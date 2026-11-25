'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, PlusCircle, Lock, Check, X, HeartHandshake } from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';
import {
  CONSENT_CATALOG,
  type ChildAssentStatus,
  type ConsentType,
  type UserRole,
} from '@/lib/types';

interface ChildRecord {
  id: string;
  first_name: string;
  age_years: number;
  relationship: string;
  communication_style: string;
  sensory_preferences: string;
  support_goals: string;
  assent_status: ChildAssentStatus;
  assent_notes: string;
  consents: Record<ConsentType, boolean>;
}

export default function ParentConsentsPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ fullName: string; role: UserRole } | null>(null);
  const [children, setChildren] = useState<ChildRecord[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [firstName, setFirstName] = useState('');
  const [ageYears, setAgeYears] = useState(5);
  const [relationship, setRelationship] = useState('Parent / Legal Guardian');
  const [communicationStyle, setCommunicationStyle] = useState('');
  const [sensoryPreferences, setSensoryPreferences] = useState('');
  const [supportGoals, setSupportGoals] = useState('');
  const [assentStatus, setAssentStatus] = useState<ChildAssentStatus>('parent_assisted_assent');
  const [savingChild, setSavingChild] = useState(false);

  async function refresh() {
    const meRes = await fetch('/api/auth/me');
    const meData = await meRes.json();
    if (!meData.user) {
      router.push('/auth/login');
      return;
    }
    setUser(meData.user);
    const chRes = await fetch('/api/children');
    const chData = await chRes.json();
    const list = (chData.children || []) as ChildRecord[];
    setChildren(list);
    if (list.length > 0 && !selectedChildId) {
      setSelectedChildId(list[0].id);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAddChild(e: React.FormEvent) {
    e.preventDefault();
    setSavingChild(true);
    setStatusMsg(null);
    const res = await fetch('/api/children', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName,
        ageYears,
        relationship,
        communicationStyle,
        sensoryPreferences,
        supportGoals,
        assentStatus,
      }),
    });
    const data = await res.json();
    setSavingChild(false);
    if (res.ok) {
      setFirstName('');
      setCommunicationStyle('');
      setSensoryPreferences('');
      setSupportGoals('');
      setSelectedChildId(data.child.id);
      setStatusMsg(`Child profile "${data.child.first_name}" created. Please grant explicit consents below.`);
      await refresh();
    } else {
      setStatusMsg(data.error || 'Could not create child profile.');
    }
  }

  async function toggleConsent(childId: string, consentType: ConsentType, nextGranted: boolean) {
    setStatusMsg(null);
    const res = await fetch(`/api/children/${childId}/consents`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consentType, granted: nextGranted }),
    });
    const data = await res.json();
    if (res.ok) {
      setChildren((prev) =>
        prev.map((c) => (c.id === childId ? { ...c, consents: data.consents } : c))
      );
      setStatusMsg(
        `Consent "${consentType}" ${nextGranted ? 'granted' : 'withdrawn'} and logged with timestamp (v1.2-AU-APP).`
      );
    }
  }

  async function updateChildAssent(childId: string, nextAssent: ChildAssentStatus) {
    const res = await fetch(`/api/children/${childId}/assent`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assentStatus: nextAssent }),
    });
    if (res.ok) {
      setChildren((prev) =>
        prev.map((c) => (c.id === childId ? { ...c, assent_status: nextAssent } : c))
      );
      setStatusMsg('Child participation & assent preference updated and audited.');
    }
  }

  if (!user) return <div className="p-8 text-center text-sm text-slate-500">Loading…</div>;
  const activeChild = children.find((c) => c.id === selectedChildId) || null;

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <PortalNav userName={user.fullName} role={user.role} activeChildName={activeChild?.first_name} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-teal-950">
              Child Profiles, Assent & Granular Consent Engine
            </h1>
            <p className="text-sm text-slate-600">
              Steps 3 & 4: Minimal child details, age-appropriate participation/assent, and independent permissions.
            </p>
          </div>
          {children.length > 0 && (
            <select
              value={selectedChildId}
              onChange={(e) => setSelectedChildId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium"
            >
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.first_name} ({c.age_years} yrs)
                </option>
              ))}
            </select>
          )}
        </div>

        {statusMsg && (
          <div className="rounded-xl border border-teal-300 bg-teal-50 p-3.5 text-sm font-medium text-teal-900">
            {statusMsg}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-teal-700" />
                <h2 className="text-lg font-bold text-teal-950">
                  {activeChild ? `Explicit Consents for ${activeChild.first_name}` : 'Select or Add a Child'}
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Toggling any consent immediately updates server-side feature permissions and writes an immutable audit log entry.
              </p>

              {activeChild ? (
                <div className="mt-5 space-y-3.5">
                  {CONSENT_CATALOG.map((item) => {
                    const granted = Boolean(activeChild.consents[item.type]);
                    return (
                      <div
                        key={item.type}
                        className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-[#f9fbfa] p-4"
                      >
                        <div className="max-w-lg">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-teal-950">{item.label}</h3>
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              {item.controlsFeature}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleConsent(activeChild.id, item.type, !granted)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                            granted
                              ? 'bg-teal-700 text-white hover:bg-teal-800'
                              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {granted ? (
                            <>
                              <Check className="h-3.5 w-3.5" /> Granted (Click to Withdraw)
                            </>
                          ) : (
                            <>
                              <X className="h-3.5 w-3.5" /> Withdrawn (Click to Grant)
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-6 text-sm text-slate-500">Create a child profile on the right to configure consents.</p>
              )}
            </div>

            {activeChild && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2">
                  <HeartHandshake className="h-5 w-5 text-teal-700" />
                  <h2 className="text-base font-bold text-teal-950">
                    Child Participation & Age-Appropriate Assent
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Australian clinical best practice respects the child’s voice, sensory comfort, and willingness to participate in activities or camera practice.
                </p>
                <div className="mt-3">
                  <select
                    value={activeChild.assent_status}
                    onChange={(e) =>
                      updateChildAssent(activeChild.id, e.target.value as ChildAssentStatus)
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="explained_and_assented">
                      Explained in child-friendly language & child assented
                    </option>
                    <option value="parent_assisted_assent">
                      Parent-assisted visual explanation & sensory-safe participation
                    </option>
                    <option value="too_young_guardian_only">
                      Early childhood — guardian consent only
                    </option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <div className="flex items-center gap-2">
              <PlusCircle className="h-5 w-5 text-teal-700" />
              <h2 className="text-lg font-bold text-teal-950">Add Child Profile</h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Data minimisation principle: only essential name, age, guardianship, assent, and sensory context are collected.
            </p>

            <form onSubmit={handleAddChild} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Child First Name</label>
                  <input
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Mia"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Age (Years)</label>
                  <input
                    type="number"
                    min={1}
                    max={18}
                    required
                    value={ageYears}
                    onChange={(e) => setAgeYears(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Relationship / Guardianship</label>
                <input
                  required
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Child Assent Approach</label>
                <select
                  value={assentStatus}
                  onChange={(e) => setAssentStatus(e.target.value as ChildAssentStatus)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="explained_and_assented">Explained & child assented</option>
                  <option value="parent_assisted_assent">Parent-assisted visual explanation</option>
                  <option value="too_young_guardian_only">Too young — guardian consent only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Communication Style</label>
                <input
                  required
                  value={communicationStyle}
                  onChange={(e) => setCommunicationStyle(e.target.value)}
                  placeholder="e.g. Gestures, PECS cards, emerging phrases"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Sensory Preferences</label>
                <input
                  required
                  value={sensoryPreferences}
                  onChange={(e) => setSensoryPreferences(e.target.value)}
                  placeholder="e.g. Prefers low volume, visual timers"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Support Goals</label>
                <textarea
                  required
                  rows={2}
                  value={supportGoals}
                  onChange={(e) => setSupportGoals(e.target.value)}
                  placeholder="e.g. Turn-taking during play, smooth morning transitions"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingChild}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {savingChild ? 'Saving…' : 'Save Child Profile'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
