'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, XCircle, Lock, Loader2 } from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PortalPageSkeleton } from '@/components/ui/skeleton';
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
    { id: string; title: string; child_name: string; status: string }[]
  >([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [feedbackMap, setFeedbackMap] = useState<Record<string, { fb: string; next: string }>>({});
  const [escReplyMap, setEscReplyMap] = useState<Record<string, string>>({});
  const [sessionNoteMap, setSessionNoteMap] = useState<Record<string, string>>({});

  const [vidTitle, setVidTitle] = useState('');
  const [vidCategory, setVidCategory] = useState('Social Communication');
  const [vidAudience, setVidAudience] = useState('Parents (2–6y)');
  const [vidPlanTier, setVidPlanTier] = useState<'foundation' | 'guided' | 'comprehensive'>('foundation');
  const [vidNotes, setVidNotes] = useState('');

  const [prgChildId, setPrgChildId] = useState('');
  const [prgTitle, setPrgTitle] = useState('');
  const [prgGoal, setPrgGoal] = useState('Communication');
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
    if (meData.user.role === 'content_manager') setTab('videos');

    const vRes = await fetch('/api/therapy/videos');
    setVideos((await vRes.json()).videos || []);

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
    setBusyId(recordingId);
    const entry = feedbackMap[recordingId] || {
      fb: 'Clear pacing and calm visual prompting.',
      next: 'Repeat twice this week.',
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
    setBusyId(null);
    if (res.ok) {
      setBanner('Feedback released.');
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
      setBanner('Escalation resolved.');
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
      setBanner('Draft prepared. Awaiting therapist clinical approval.');
      await loadAll();
    }
  }

  async function decideVideo(videoId: string, decision: 'approved' | 'rejected') {
    const res = await fetch(`/api/therapy/videos/${videoId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        clinicalNotes: decision === 'approved' ? 'Clinically approved.' : 'Needs revision.',
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setBanner(decision === 'approved' ? `Approved (${data.chunksIndexed} chunks indexed).` : 'Rejected.');
      await loadAll();
    } else {
      setBanner(data.error || 'Action denied.');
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
      setBanner('Programme assigned.');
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
      setBanner('Session notes saved.');
      await loadAll();
    }
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background">
        <div className="h-14 border-b border-border bg-card" />
        <PortalPageSkeleton />
      </div>
    );
  }

  const openEscalations = escalations.filter((e) => e.status === 'open').length;
  const pendingReviews = practiceQueue.filter((r) => r.review_status === 'Pending').length;
  const pendingVideos = videos.filter((v) => v.clinical_status !== 'approved').length;
  const canApprove = canClinicallyApproveVideo(user.role);

  return (
    <div className="min-h-screen bg-background">
      <PortalNav userName={user.fullName} role={user.role} />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {user.role === 'content_manager' ? 'Content Studio' : 'Clinical Workspace'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {user.role === 'content_manager'
                ? 'Draft and prepare videos (clinical approval reserved for Therapists).'
                : `Assigned caseload: ${children.length} clients`}
            </p>
          </div>
          {user.role !== 'content_manager' && (
            <TabsList>
              <TabsTrigger active={tab === 'reviews'} onClick={() => setTab('reviews')}>
                Reviews ({pendingReviews})
              </TabsTrigger>
              <TabsTrigger active={tab === 'escalations'} onClick={() => setTab('escalations')}>
                Escalations ({openEscalations})
              </TabsTrigger>
              <TabsTrigger active={tab === 'videos'} onClick={() => setTab('videos')}>
                Videos ({pendingVideos})
              </TabsTrigger>
              <TabsTrigger active={tab === 'caseload'} onClick={() => setTab('caseload')}>
                Caseload ({children.length})
              </TabsTrigger>
            </TabsList>
          )}
        </div>

        {banner && <Alert variant="info">{banner}</Alert>}

        {tab === 'reviews' && user.role !== 'content_manager' && (
          <div className="space-y-3">
            {practiceQueue.map((item) => {
              const draft = feedbackMap[item.id] || { fb: '', next: '' };
              return (
                <Card key={item.id}>
                  <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
                    <div>
                      <CardTitle className="text-sm">{item.activity_name}</CardTitle>
                      <CardDescription>
                        {item.child_name} • {item.observable_action}
                      </CardDescription>
                    </div>
                    <div className="flex gap-1.5">
                      <Badge variant={item.ai_result === 'Observed' ? 'success' : 'warning'}>
                        {item.ai_result}
                      </Badge>
                      <Badge variant="secondary">{item.review_status}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <p className="text-muted-foreground">{item.observation_summary}</p>
                    {item.signedMediaUrl && (
                      <a href={item.signedMediaUrl} target="_blank" rel="noreferrer" className="text-primary underline">
                        Open Signed Clip
                      </a>
                    )}
                    {item.review_status === 'Feedback Released' ? (
                      <Alert variant="info">{item.clinical_feedback}</Alert>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-3">
                        <Input
                          placeholder="Clinical feedback…"
                          value={draft.fb}
                          onChange={(e) => setFeedbackMap((p) => ({ ...p, [item.id]: { ...draft, fb: e.target.value } }))}
                        />
                        <Input
                          placeholder="Next step…"
                          value={draft.next}
                          onChange={(e) => setFeedbackMap((p) => ({ ...p, [item.id]: { ...draft, next: e.target.value } }))}
                        />
                        <Button size="sm" disabled={busyId === item.id} onClick={() => releasePracticeFeedback(item.id)}>
                          {busyId === item.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {busyId === item.id ? 'Releasing…' : 'Release Feedback'}
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {tab === 'escalations' && user.role !== 'content_manager' && (
          <div className="space-y-3">
            {escalations.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-xs text-muted-foreground">No escalations.</CardContent>
              </Card>
            ) : (
              escalations.map((esc) => (
                <Card key={esc.id}>
                  <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm">{esc.child_name}</CardTitle>
                    <Badge variant={esc.status === 'open' ? 'warning' : 'success'}>{esc.status}</Badge>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <p className="font-medium">“{esc.question}”</p>
                    <p className="text-muted-foreground">{esc.reason}</p>
                    {esc.status === 'resolved' ? (
                      <Alert variant="info">{esc.therapist_response}</Alert>
                    ) : (
                      <div className="flex gap-2">
                        <Input
                          placeholder="Clinical response…"
                          value={escReplyMap[esc.id] || ''}
                          onChange={(e) => setEscReplyMap((p) => ({ ...p, [esc.id]: e.target.value }))}
                        />
                        <Button size="sm" onClick={() => resolveEscalation(esc.id)}>
                          Resolve
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === 'videos' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Upload Draft</CardTitle>
                <CardDescription>Auto-prepares transcript & FAQs before clinical review.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={uploadDraftVideo} className="space-y-3">
                  <Input required placeholder="Video title" value={vidTitle} onChange={(e) => setVidTitle(e.target.value)} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input required placeholder="Category" value={vidCategory} onChange={(e) => setVidCategory(e.target.value)} />
                    <Select
                      value={vidPlanTier}
                      onChange={(e) => setVidPlanTier(e.target.value as 'foundation' | 'guided' | 'comprehensive')}
                    >
                      <option value="foundation">Foundation+</option>
                      <option value="guided">Guided+</option>
                      <option value="comprehensive">Comprehensive</option>
                    </Select>
                  </div>
                  <Input required placeholder="Target audience" value={vidAudience} onChange={(e) => setVidAudience(e.target.value)} />
                  <Textarea rows={2} placeholder="Clinical notes…" value={vidNotes} onChange={(e) => setVidNotes(e.target.value)} />
                  <Button type="submit" size="sm" className="w-full">
                    Upload & Prepare
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="space-y-3 lg:col-span-7">
              {videos.map((v) => (
                <Card key={v.id}>
                  <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                    <div>
                      <CardTitle className="text-sm">{v.title}</CardTitle>
                      <CardDescription>
                        {v.category} • {v.plan_tier_required} • {v.knowledge_chunks} chunks
                      </CardDescription>
                    </div>
                    <Badge
                      variant={
                        v.clinical_status === 'approved'
                          ? 'success'
                          : v.clinical_status === 'rejected'
                            ? 'destructive'
                            : 'warning'
                      }
                    >
                      {v.clinical_status}
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <p className="text-muted-foreground">{v.summary}</p>
                    {v.clinical_status !== 'approved' &&
                      (canApprove ? (
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => decideVideo(v.id, 'approved')}>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Index
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => decideVideo(v.id, 'rejected')}>
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </div>
                      ) : (
                        <Badge variant="secondary">
                          <Lock className="h-3 w-3" /> Therapist approval required
                        </Badge>
                      ))}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab === 'caseload' && user.role !== 'content_manager' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              {children.map((c) => (
                <Card key={c.id}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">
                      {c.first_name} ({c.age_years}y) — {c.parent_name}
                    </CardTitle>
                    <CardDescription>{c.assent_status}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-1 text-xs text-muted-foreground">
                    <p>{c.communication_style}</p>
                    <p>{c.support_goals}</p>
                  </CardContent>
                </Card>
              ))}

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Sessions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  {sessions.map((s) => (
                    <div key={s.id} className="rounded-lg border border-border p-3 space-y-2">
                      <div className="flex justify-between font-medium">
                        <span>{s.title} ({s.child_name})</span>
                        <Badge variant="outline">{s.status}</Badge>
                      </div>
                      {s.status === 'scheduled' && (
                        <div className="flex gap-2">
                          <Input
                            placeholder="Session notes…"
                            value={sessionNoteMap[s.id] || ''}
                            onChange={(e) => setSessionNoteMap((p) => ({ ...p, [s.id]: e.target.value }))}
                          />
                          <Button size="sm" onClick={() => saveSessionNotes(s.id)}>
                            Complete
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Assign Programme</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={createProgramme} className="space-y-3">
                  <Select value={prgChildId} onChange={(e) => setPrgChildId(e.target.value)}>
                    {children.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.first_name}
                      </option>
                    ))}
                  </Select>
                  <Input required placeholder="Title" value={prgTitle} onChange={(e) => setPrgTitle(e.target.value)} />
                  <Input required placeholder="Goal area" value={prgGoal} onChange={(e) => setPrgGoal(e.target.value)} />
                  <Textarea required rows={3} placeholder="Description…" value={prgDesc} onChange={(e) => setPrgDesc(e.target.value)} />
                  <Button type="submit" size="sm" className="w-full">
                    Assign
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
