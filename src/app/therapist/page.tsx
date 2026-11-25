'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users,
  Video,
  ClipboardCheck,
  AlertTriangle,
  PlusCircle,
  CheckCircle2,
  XCircle,
  Upload,
  Calendar,
  Lock,
} from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';
import { canClinicallyApproveVideo, type UserRole } from '@/lib/types';

interface CaseloadChild {
  id: string;
  first_name: string;
  age_years: number;
  parent_name: string;
  communication_style: string;
  sensory_preferences: string;
  support_goals: string;
  assent_status: string;
}

interface PracticeQueueItem {
  id: string;
  child_name: string;
  activity_name: string;
  observable_action: string;
  prompt_type: string;
  ai_result: string;
  observation_summary: string;
  flagged_for_therapist: number;
  review_status: string;
  clinical_feedback: string | null;
  signedMediaUrl: string | null;
}

interface EscalationItem {
  id: string;
  child_name: string;
  parent_name: string;
  video_title: string | null;
  video_timestamp_sec: number;
  question: string;
  reason: string;
  status: string;
  therapist_response: string | null;
}

interface VideoAdminItem {
  id: string;
  title: string;
  category: string;
  target_audience: string;
  plan_tier_required: string;
  summary: string;
  transcript: string;
  clinical_status: string;
  knowledge_chunks: number;
}

export default function TherapistPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ fullName: string; role: UserRole } | null>(null);
  const [tab, setTab] = useState<'reviews' | 'escalations' | 'videos' | 'caseload'>('reviews');
  const [children, setChildren] = useState<CaseloadChild[]>([]);
  const [practiceQueue, setPracticeQueue] = useState<PracticeQueueItem[]>([]);
  const [escalations, setEscalations] = useState<EscalationItem[]>([]);
  const [videos, setVideos] = useState<VideoAdminItem[]>([]);
  const [sessions, setSessions] = useState<
    { id: string; title: string; child_name: string; scheduled_at: string; status: string; session_notes: string | null }[]
  >([]);
  const [banner, setBanner] = useState<string | null>(null);

  const [feedbackMap, setFeedbackMap] = useState<Record<string, { fb: string; next: string }>>({});
  const [escReplyMap, setEscReplyMap] = useState<Record<string, string>>({});
  const [sessionNoteMap, setSessionNoteMap] = useState<Record<string, string>>({});

  const [vidTitle, setVidTitle] = useState('');
  const [vidCategory, setVidCategory] = useState('Social Communication');
  const [vidAudience, setVidAudience] = useState('Parents of children aged 3–7');
  const [vidPlanTier, setVidPlanTier] = useState<'foundation' | 'guided' | 'comprehensive'>('foundation');
  const [vidNotes, setVidNotes] = useState('');

  const [prgChildId, setPrgChildId] = useState('');
  const [prgTitle, setPrgTitle] = useState('');
  const [prgGoal, setPrgGoal] = useState('Communication & Prompt Fading');
  const [prgDesc, setPrgDesc] = useState('');

  async function loadAll() {
    const meRes = await fetch('/api/auth/me');
    const meData = await meRes.json();
    if (!meData.user) {
      router.push('/auth/login');
      return;
    }
    if (meData.user.role === 'parent') {
      router.push('/parent');
      return;
    }
    setUser(meData.user);
    if (meData.user.role === 'content_manager') {
      setTab('videos');
    }

    const vRes = await fetch('/api/therapy/videos');
    const vData = await vRes.json();
    setVideos(vData.videos || []);

    if (meData.user.role !== 'content_manager') {
      const [cRes, pRes, eRes, sRes] = await Promise.all([
        fetch('/api/children'),
        fetch('/api/practice'),
        fetch('/api/ai/escalations'),
        fetch('/api/live-sessions'),
      ]);
      const [cData, pData, eData, sData] = await Promise.all([
        cRes.json(),
        pRes.json(),
        eRes.json(),
        sRes.json(),
      ]);

      const cList = (cData.children || []) as CaseloadChild[];
      setChildren(cList);
      if (cList.length > 0 && !prgChildId) setPrgChildId(cList[0].id);
      setPracticeQueue(pData.recordings || []);
      setEscalations(eData.escalations || []);
      setSessions(sData.sessions || []);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function releasePracticeFeedback(recordingId: string) {
    const entry = feedbackMap[recordingId] || {
      fb: 'Well done maintaining calm pacing and clear visual cues.',
      next: 'Repeat this activity twice over the next week.',
    };
    const res = await fetch(`/api/practice/${recordingId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reviewStatus: 'Feedback Released',
        clinicalFeedback: entry.fb,
        nextStepRecommendation: entry.next,
      }),
    });
    if (res.ok) {
      setBanner('Clinical feedback released to parent portal (notification sent).');
      await loadAll();
    }
  }

  async function resolveEscalation(escalationId: string) {
    const reply = escReplyMap[escalationId];
    if (!reply?.trim()) return;
    const res = await fetch('/api/ai/escalations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ escalationId, therapistResponse: reply }),
    });
    if (res.ok) {
      setBanner('Escalation resolved with clinical response.');
      await loadAll();
    }
  }

  async function uploadDraftVideo(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/therapy/videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: vidTitle,
        category: vidCategory,
        targetAudience: vidAudience,
        planTierRequired: vidPlanTier,
        durationSeconds: 180,
        rawNotes: vidNotes,
      }),
    });
    if (res.ok) {
      setVidTitle('');
      setVidNotes('');
      setBanner(
        'Video uploaded and auto-prepared (draft transcript, chapters & FAQs). Awaiting authorised therapist clinical approval before AI indexing.'
      );
      await loadAll();
    }
  }

  async function decideVideo(videoId: string, decision: 'approved' | 'rejected') {
    const res = await fetch(`/api/therapy/videos/${videoId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        clinicalNotes:
          decision === 'approved'
            ? 'Clinically validated for safety, pacing, and Australian clinical guidelines.'
            : 'Returned to content author for clinical safety revision.',
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setBanner(
        decision === 'approved'
          ? `Video clinically approved! ${data.chunksIndexed} chunks ingested into grounded AI knowledge index.`
          : 'Video rejected and kept excluded from parent portal and AI index.'
      );
      await loadAll();
    } else {
      setBanner(data.error || 'Approval blocked.');
    }
  }

  async function createProgramme(e: React.FormEvent) {
    e.preventDefault();
    const approvedIds = videos.filter((v) => v.clinical_status === 'approved').map((v) => v.id);
    const res = await fetch('/api/programmes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        childId: prgChildId,
        title: prgTitle,
        goalArea: prgGoal,
        description: prgDesc,
        videoIds: approvedIds.slice(0, 3),
      }),
    });
    if (res.ok) {
      setPrgTitle('');
      setPrgDesc('');
      setBanner('Custom therapy programme assigned to child.');
      await loadAll();
    }
  }

  async function saveSessionNotes(sessionId: string) {
    const notes = sessionNoteMap[sessionId];
    if (!notes?.trim()) return;
    const res = await fetch('/api/live-sessions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        status: 'completed',
        attendanceStatus: 'attended',
        sessionNotes: notes,
      }),
    });
    if (res.ok) {
      setBanner('Live session marked attended and clinical notes saved.');
      await loadAll();
    }
  }

  if (!user) return <div className="p-8 text-center text-sm text-slate-500">Loading workspace…</div>;

  const openEscalations = escalations.filter((e) => e.status === 'open').length;
  const pendingReviews = practiceQueue.filter((r) => r.review_status === 'Pending').length;
  const pendingVideos = videos.filter((v) => v.clinical_status !== 'approved').length;
  const canApprove = canClinicallyApproveVideo(user.role);

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <PortalNav userName={user.fullName} role={user.role} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-teal-950">
              {user.role === 'content_manager'
                ? 'Content Manager Publishing Workspace'
                : 'Therapist Clinical Workspace'}
            </h1>
            <p className="text-sm text-slate-600">
              {user.role === 'content_manager'
                ? 'Upload & prepare draft video metadata. Clinical sign-off is strictly separated and reserved for authorised Therapists.'
                : `Scoped strictly to your assigned caseload (${children.length} active clients).`}
            </p>
          </div>
          {user.role !== 'content_manager' && (
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'reviews', label: `Practice Queue (${pendingReviews})`, icon: ClipboardCheck },
                { id: 'escalations', label: `AI Escalations (${openEscalations})`, icon: AlertTriangle },
                { id: 'videos', label: `Video Approval (${pendingVideos})`, icon: Video },
                { id: 'caseload', label: `Caseload & Programmes (${children.length})`, icon: Users },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id as typeof tab)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                      tab === t.id
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-teal-50'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {banner && (
          <div className="rounded-xl border border-teal-300 bg-teal-50 p-3.5 text-sm font-medium text-teal-900">
            {banner}
          </div>
        )}

        {tab === 'reviews' && user.role !== 'content_manager' && (
          <div className="space-y-4">
            {practiceQueue.map((item) => {
              const draft = feedbackMap[item.id] || { fb: '', next: '' };
              return (
                <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase text-teal-700">
                        Client: {item.child_name} • {item.prompt_type} prompt
                      </span>
                      <h3 className="text-base font-bold text-teal-950">{item.activity_name}</h3>
                      <p className="text-xs text-slate-600">Observable Action: {item.observable_action}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                        AI Rubric: {item.ai_result}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                        {item.review_status}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 rounded-xl bg-[#f9fbfa] p-3 text-xs text-slate-700">
                    <strong>Automated Rubric Note:</strong> {item.observation_summary}
                  </p>

                  {item.signedMediaUrl && (
                    <a
                      href={item.signedMediaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-block text-xs font-semibold text-teal-700 hover:underline"
                    >
                      Open Signed Private Practice Recording (5m TTL)
                    </a>
                  )}

                  {item.review_status === 'Feedback Released' ? (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                      <strong>Released Feedback:</strong> {item.clinical_feedback}
                    </div>
                  ) : (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <input
                        placeholder="Clinical feedback for parent…"
                        value={draft.fb}
                        onChange={(e) =>
                          setFeedbackMap((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, fb: e.target.value },
                          }))
                        }
                        className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                      <div className="flex gap-2">
                        <input
                          placeholder="Next step recommendation…"
                          value={draft.next}
                          onChange={(e) =>
                            setFeedbackMap((prev) => ({
                              ...prev,
                              [item.id]: { ...draft, next: e.target.value },
                            }))
                          }
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => releasePracticeFeedback(item.id)}
                          className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                          Release Feedback
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'escalations' && user.role !== 'content_manager' && (
          <div className="space-y-4">
            {escalations.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                No AI escalation tickets in your caseload.
              </div>
            ) : (
              escalations.map((esc) => (
                <div key={esc.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-teal-800">
                      Client: {esc.child_name} (Parent: {esc.parent_name})
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        esc.status === 'open'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {esc.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-bold text-teal-950">Parent Query: “{esc.question}”</p>
                  <p className="mt-1 text-xs text-amber-900">
                    Guardrail Reason: {esc.reason}
                    {esc.video_title ? ` • Context: ${esc.video_title} @ ${esc.video_timestamp_sec}s` : ''}
                  </p>

                  {esc.status === 'resolved' ? (
                    <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-950">
                      <strong>Your Response:</strong> {esc.therapist_response}
                    </div>
                  ) : (
                    <div className="mt-3 flex gap-2">
                      <input
                        placeholder="Write clinical guidance for parent…"
                        value={escReplyMap[esc.id] || ''}
                        onChange={(e) =>
                          setEscReplyMap((prev) => ({ ...prev, [esc.id]: e.target.value }))
                        }
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => resolveEscalation(esc.id)}
                        className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        Send & Resolve
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'videos' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <div className="flex items-center gap-2">
                <Upload className="h-5 w-5 text-teal-700" />
                <h2 className="text-base font-bold text-teal-950">
                  Upload Video & Auto-Prepare Draft
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Automatically extracts draft transcript, chapters & FAQs. Remains invisible to parents and AI until clinically approved by a Therapist.
              </p>

              <form onSubmit={uploadDraftVideo} className="mt-4 space-y-3">
                <input
                  required
                  placeholder="Video Title (e.g. Supporting Turn-Taking in Play)"
                  value={vidTitle}
                  onChange={(e) => setVidTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Category"
                    value={vidCategory}
                    onChange={(e) => setVidCategory(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <select
                    value={vidPlanTier}
                    onChange={(e) =>
                      setVidPlanTier(e.target.value as 'foundation' | 'guided' | 'comprehensive')
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="foundation">Plan: Foundation+</option>
                    <option value="guided">Plan: Guided Care+</option>
                    <option value="comprehensive">Plan: Comprehensive</option>
                  </select>
                </div>
                <input
                  required
                  placeholder="Target Audience"
                  value={vidAudience}
                  onChange={(e) => setVidAudience(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <textarea
                  rows={2}
                  placeholder="Clinical preparation notes…"
                  value={vidNotes}
                  onChange={(e) => setVidNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Upload & Run Automated Preparation
                </button>
              </form>
            </div>

            <div className="space-y-3 lg:col-span-7">
              {videos.map((v) => (
                <div key={v.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-teal-950">{v.title}</h3>
                      <p className="text-xs text-slate-500">
                        {v.category} • {v.target_audience} • Tier: {v.plan_tier_required} • RAG Chunks: {v.knowledge_chunks}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        v.clinical_status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : v.clinical_status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {v.clinical_status}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-700">{v.summary}</p>
                  {v.clinical_status !== 'approved' && (
                    <div className="mt-3">
                      {canApprove ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => decideVideo(v.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Clinically Approve & Index for AI
                          </button>
                          <button
                            type="button"
                            onClick={() => decideVideo(v.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-medium text-slate-600">
                          <Lock className="h-3.5 w-3.5" />
                          Clinical approval reserved for authorised Therapists
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'caseload' && user.role !== 'content_manager' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              {children.map((c) => (
                <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="text-base font-bold text-teal-950">
                    {c.first_name} ({c.age_years} yrs) — Parent: {c.parent_name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    <strong>Communication:</strong> {c.communication_style}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    <strong>Sensory:</strong> {c.sensory_preferences}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    <strong>Goals:</strong> {c.support_goals}
                  </p>
                  <p className="mt-1 text-[11px] text-teal-800">
                    <strong>Assent Status:</strong> {c.assent_status}
                  </p>
                </div>
              ))}

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-teal-700" />
                  <h3 className="text-sm font-bold text-teal-950">Live Telehealth Sessions</h3>
                </div>
                <div className="mt-3 space-y-3">
                  {sessions.map((s) => (
                    <div key={s.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                      <div className="flex justify-between font-bold">
                        <span>
                          {s.title} ({s.child_name})
                        </span>
                        <span className="text-teal-700">{s.status}</span>
                      </div>
                      {s.status === 'scheduled' && (
                        <div className="mt-2 flex gap-2">
                          <input
                            placeholder="Record post-session clinical notes…"
                            value={sessionNoteMap[s.id] || ''}
                            onChange={(e) =>
                              setSessionNoteMap((prev) => ({ ...prev, [s.id]: e.target.value }))
                            }
                            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => saveSessionNotes(s.id)}
                            className="rounded-lg bg-teal-700 px-3 py-1.5 font-semibold text-white"
                          >
                            Complete & Save Notes
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <div className="flex items-center gap-2">
                <PlusCircle className="h-5 w-5 text-teal-700" />
                <h2 className="text-base font-bold text-teal-950">Create Custom Programme</h2>
              </div>
              <form onSubmit={createProgramme} className="mt-4 space-y-3">
                <select
                  value={prgChildId}
                  onChange={(e) => setPrgChildId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.first_name} ({c.parent_name})
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Programme Title"
                  value={prgTitle}
                  onChange={(e) => setPrgTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="Goal Area"
                  value={prgGoal}
                  onChange={(e) => setPrgGoal(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Customised therapy guidance & home pacing…"
                  value={prgDesc}
                  onChange={(e) => setPrgDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Assign Programme to Client
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
