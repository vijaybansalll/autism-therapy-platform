'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  PlayCircle,
  Calendar,
  ShieldAlert,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Video,
  ClipboardList,
} from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';

interface ChildItem {
  id: string;
  first_name: string;
  age_years: number;
  communication_style: string;
  sensory_preferences: string;
  support_goals: string;
  consents: Record<string, boolean>;
  assignedTherapist: { full_name: string; specialty: string } | null;
}

export default function ParentDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ id: string; fullName: string; role: 'parent' | 'therapist' | 'admin' } | null>(null);
  const [entitlements, setEntitlements] = useState<{
    hasActiveSubscription: boolean;
    planName: string | null;
    includesAiAssistant: boolean;
    includesLiveSessions: boolean;
  } | null>(null);
  const [children, setChildren] = useState<ChildItem[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [programmes, setProgrammes] = useState<
    { id: string; title: string; goal_area: string; description: string; videoIds: string[]; therapist_name: string }[]
  >([]);
  const [videos, setVideos] = useState<
    { id: string; title: string; category: string; duration_seconds: number; completion: { watched_seconds: number; completed: number } }[]
  >([]);
  const [sessions, setSessions] = useState<
    { id: string; title: string; scheduled_at: string; status: string; therapist_name: string }[]
  >([]);

  useEffect(() => {
    async function load() {
      const meRes = await fetch('/api/auth/me');
      const meData = await meRes.json();
      if (!meData.user) {
        router.push('/auth/login');
        return;
      }
      if (meData.user.role !== 'parent') {
        router.push(meData.user.role === 'therapist' ? '/therapist' : '/admin');
        return;
      }
      setUser(meData.user);
      setEntitlements(meData.entitlements);

      const chRes = await fetch('/api/children');
      const chData = await chRes.json();
      const chList = (chData.children || []) as ChildItem[];
      setChildren(chList);
      if (chList.length > 0) {
        const cid = chList[0].id;
        setSelectedChildId(cid);
        const [pRes, vRes, sRes] = await Promise.all([
          fetch(`/api/programmes?childId=${cid}`),
          fetch(`/api/therapy/videos?childId=${cid}`),
          fetch(`/api/live-sessions?childId=${cid}`),
        ]);
        const [pData, vData, sData] = await Promise.all([pRes.json(), vRes.json(), sRes.json()]);
        setProgrammes(pData.programmes || []);
        setVideos(vData.videos || []);
        setSessions(sData.sessions || []);
      }
      setLoading(false);
    }
    load();
  }, [router]);

  async function handleSelectChild(cid: string) {
    setSelectedChildId(cid);
    const [pRes, vRes, sRes] = await Promise.all([
      fetch(`/api/programmes?childId=${cid}`),
      fetch(`/api/therapy/videos?childId=${cid}`),
      fetch(`/api/live-sessions?childId=${cid}`),
    ]);
    const [pData, vData, sData] = await Promise.all([pRes.json(), vRes.json(), sRes.json()]);
    setProgrammes(pData.programmes || []);
    setVideos(vData.videos || []);
    setSessions(sData.sessions || []);
  }

  if (loading || !user) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading parent portal…</div>;
  }

  const activeChild = children.find((c) => c.id === selectedChildId) || null;
  const completedCount = videos.filter((v) => v.completion.completed === 1).length;
  const nextVideo = videos.find((v) => v.completion.completed === 0) || videos[0] || null;
  const grantedConsentCount = activeChild
    ? Object.values(activeChild.consents).filter(Boolean).length
    : 0;

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <PortalNav userName={user.fullName} role={user.role} activeChildName={activeChild?.first_name} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        {/* Top Onboarding / Subscription Status Alerts */}
        {(!activeChild || !entitlements?.hasActiveSubscription) && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 text-amber-700" />
                <div>
                  <h2 className="text-sm font-bold text-amber-950">Complete Your Family Onboarding</h2>
                  <p className="mt-0.5 text-xs text-amber-900">
                    {!activeChild
                      ? 'Step 3–4: Add a child profile and set granular consents to personalise your pathway.'
                      : 'Step 5: Activate an Australian subscription plan to unlock video playback, AI coaching, and telehealth.'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {!activeChild && (
                  <Link
                    href="/parent/consents"
                    className="rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800"
                  >
                    Add Child & Consents
                  </Link>
                )}
                {!entitlements?.hasActiveSubscription && (
                  <Link
                    href="/parent/billing"
                    className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    Choose Plan
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Header + Child Selector */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-teal-950">Welcome back, {user.fullName}</h1>
            <p className="text-sm text-slate-600">
              {entitlements?.hasActiveSubscription
                ? `Active Plan: ${entitlements.planName}`
                : 'No active subscription yet'}
            </p>
          </div>
          {children.length > 0 && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600">Child Profile:</label>
              <select
                value={selectedChildId}
                onChange={(e) => handleSelectChild(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
              >
                {children.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.first_name} ({c.age_years} yrs)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Summary KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Approved Videos Completed</span>
              <Video className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-teal-950">
              {completedCount} / {videos.length}
            </p>
            <Link href="/parent/learn" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
              Open Therapy Library <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Granular Consents Active</span>
              <CheckCircle2 className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-teal-950">{grantedConsentCount} / 6</p>
            <Link href="/parent/consents" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
              Manage Consents <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Upcoming Live Sessions</span>
              <Calendar className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-teal-950">
              {sessions.filter((s) => s.status === 'scheduled').length}
            </p>
            <Link href="/parent/practise" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
              Book or Join Live <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>AI Coaching Status</span>
              <Sparkles className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-2 text-lg font-bold text-teal-950">
              {activeChild?.consents.ai_processing ? 'Enabled (Grounded)' : 'Consent Paused'}
            </p>
            <Link href="/parent/learn" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
              Ask Voice/Text AI <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Assigned Programme & Recommended Next Task */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-teal-950">Assigned Therapy Programme</h2>
                {activeChild?.assignedTherapist && (
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
                    Therapist: {activeChild.assignedTherapist.full_name}
                  </span>
                )}
              </div>

              {programmes.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  Add a child profile to receive your tailored therapist programme.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {programmes.map((prg) => (
                    <div key={prg.id} className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                        {prg.goal_area}
                      </p>
                      <h3 className="mt-1 text-sm font-bold text-teal-950">{prg.title}</h3>
                      <p className="mt-1 text-xs text-slate-600">{prg.description}</p>
                    </div>
                  ))}
                </div>
              )}

              {nextVideo && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-200 bg-teal-50/60 p-4">
                  <div>
                    <p className="text-xs font-semibold text-teal-800">Recommended Next Module</p>
                    <p className="text-sm font-bold text-teal-950">{nextVideo.title}</p>
                    <p className="text-xs text-slate-600">
                      {nextVideo.category} • {Math.ceil(nextVideo.duration_seconds / 60)} min
                    </p>
                  </div>
                  <Link
                    href={`/parent/learn?videoId=${nextVideo.id}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <PlayCircle className="h-4 w-4" />
                    Continue Watching
                  </Link>
                </div>
              )}
            </div>

            {/* Continue Watching Playlist */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-teal-950">Approved Video Playlist</h2>
              <div className="mt-4 space-y-3">
                {videos.map((v) => {
                  const pct = Math.min(
                    100,
                    Math.round((v.completion.watched_seconds / Math.max(1, v.duration_seconds)) * 100)
                  );
                  return (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-teal-950">{v.title}</p>
                        <p className="text-xs text-slate-500">
                          {v.category} • {v.completion.completed ? 'Completed' : `${pct}% watched`}
                        </p>
                      </div>
                      <Link
                        href={`/parent/learn?videoId=${v.id}`}
                        className="rounded-lg border border-teal-700 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                      >
                        {v.completion.completed ? 'Review' : 'Watch'}
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-5">
            {/* Child Support Profile */}
            {activeChild && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-bold text-teal-950">
                  {activeChild.first_name}’s Support Profile
                </h2>
                <dl className="mt-3 space-y-2.5 text-xs">
                  <div>
                    <dt className="font-semibold text-slate-500">Communication Style</dt>
                    <dd className="mt-0.5 text-slate-800">{activeChild.communication_style}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-500">Sensory Preferences</dt>
                    <dd className="mt-0.5 text-slate-800">{activeChild.sensory_preferences}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-500">Current Goals</dt>
                    <dd className="mt-0.5 text-slate-800">{activeChild.support_goals}</dd>
                  </div>
                </dl>
              </div>
            )}

            {/* Upcoming Bookings & Quick Actions */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-teal-950">Upcoming Telehealth & Practice</h2>
                <ClipboardList className="h-4 w-4 text-teal-700" />
              </div>
              <div className="mt-4 space-y-3">
                {sessions.slice(0, 3).map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-teal-950">{s.title}</span>
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-medium text-teal-900">
                        {s.status}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      {new Date(s.scheduled_at).toLocaleString('en-AU')} • {s.therapist_name}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Link
                  href="/parent/practise"
                  className="rounded-xl bg-teal-700 px-3 py-2 text-center text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Start Home Practice
                </Link>
                <Link
                  href="/parent/progress"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  View Progress Log
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
