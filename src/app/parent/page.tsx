'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PlayCircle, Calendar, CheckCircle2, Sparkles, Video, ArrowRight } from 'lucide-react';
import { useParentPortal } from '@/components/ParentPortalProvider';
import { fetchWithCache } from '@/lib/client-cache';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';

export default function ParentDashboardPage() {
  const { user, entitlements, childrenList, selectedChildId, setSelectedChildId, activeChild } =
    useParentPortal();

  const [programmes, setProgrammes] = useState<
    { id: string; title: string; goal_area: string; description: string }[]
  >([]);
  const [videos, setVideos] = useState<
    { id: string; title: string; category: string; duration_seconds: number; completion: { watched_seconds: number; completed: number } }[]
  >([]);
  const [sessions, setSessions] = useState<
    { id: string; title: string; scheduled_at: string; status: string; therapist_name: string }[]
  >([]);
  const [loadedChild, setLoadedChild] = useState('');

  useEffect(() => {
    if (!selectedChildId) {
      setLoadedChild('none');
      return;
    }
    let active = true;
    Promise.all([
      fetchWithCache<{ programmes: typeof programmes }>(
        `programmes:${selectedChildId}`,
        `/api/programmes?childId=${selectedChildId}`,
        (d) => active && setProgrammes(d.programmes || [])
      ),
      fetchWithCache<{ videos: typeof videos }>(
        `videos:${selectedChildId}`,
        `/api/therapy/videos?childId=${selectedChildId}`,
        (d) => active && setVideos(d.videos || [])
      ),
      fetchWithCache<{ sessions: typeof sessions }>(
        `sessions:${selectedChildId}`,
        `/api/live-sessions?childId=${selectedChildId}`,
        (d) => active && setSessions(d.sessions || [])
      ),
    ]).then(() => active && setLoadedChild(selectedChildId));
    return () => {
      active = false;
    };
  }, [selectedChildId]);

  if (!user) return null;

  const completedCount = videos.filter((v) => v.completion.completed === 1).length;
  const nextVideo = videos.find((v) => v.completion.completed === 0) || videos[0] || null;
  const grantedCount = activeChild ? Object.values(activeChild.consents).filter(Boolean).length : 0;
  const isHydrating = selectedChildId && loadedChild !== selectedChildId && videos.length === 0;

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {(!activeChild || !entitlements?.hasActiveSubscription) && (
        <Alert variant="warning" className="items-center justify-between">
          <span>
            {!activeChild
              ? 'Add a child profile and set consents to begin.'
              : 'Select a subscription plan to unlock videos and AI coaching.'}
          </span>
          <Link href={!activeChild ? '/parent/consents' : '/parent/billing'} className="font-semibold underline">
            Complete step →
          </Link>
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{user.fullName}</h1>
          <p className="text-sm text-muted-foreground">
            {entitlements?.hasActiveSubscription ? entitlements.planName : 'No active plan'}
          </p>
        </div>
        {childrenList.length > 0 && (
          <Select value={selectedChildId} onChange={(e) => setSelectedChildId(e.target.value)} className="w-48">
            {childrenList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.first_name} ({c.age_years}y)
              </option>
            ))}
          </Select>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="transition-shadow hover:shadow-md">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Videos</CardDescription>
            <Video className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {isHydrating ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="tabular-nums text-2xl font-bold text-slate-900">
                {completedCount}/{videos.length}
              </div>
            )}
            <Link href="/parent/learn" prefetch={true} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Open library <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <Card className="transition-shadow hover:shadow-md">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Consents</CardDescription>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="tabular-nums text-2xl font-bold text-slate-900">{grantedCount}/6</div>
            <Link href="/parent/consents" prefetch={true} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <Card className="transition-shadow hover:shadow-md">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Live Sessions</CardDescription>
            <Calendar className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="tabular-nums text-2xl font-bold text-slate-900">{sessions.filter((s) => s.status === 'scheduled').length}</div>
            <Link href="/parent/practise" prefetch={true} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Schedule <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <Card className="transition-shadow hover:shadow-md">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>AI Assistant</CardDescription>
            <Sparkles className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-semibold text-slate-900">{activeChild?.consents.ai_processing ? 'Active' : 'Paused'}</div>
            <Link href="/parent/learn" prefetch={true} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Ask question <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Assigned Programme</CardTitle>
              <CardDescription>Tailored modules & next activity</CardDescription>
            </div>
            {activeChild?.assignedTherapist && <Badge variant="secondary">{activeChild.assignedTherapist.full_name}</Badge>}
          </CardHeader>
          <CardContent className="space-y-4">
            {programmes.map((prg) => (
              <div key={prg.id} className="rounded-lg border border-border p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{prg.title}</span>
                  <Badge variant="outline">{prg.goal_area}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{prg.description}</p>
              </div>
            ))}

            {nextVideo && (
              <div className="flex items-center justify-between rounded-lg border border-primary/20 bg-accent p-3.5">
                <div>
                  <p className="text-[11px] font-medium text-accent-foreground">Up Next</p>
                  <p className="text-sm font-semibold">{nextVideo.title}</p>
                </div>
                <Link
                  href={`/parent/learn?videoId=${nextVideo.id}`}
                  prefetch={true}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-transform active:scale-[0.97] hover:bg-primary/90"
                >
                  <PlayCircle className="h-3.5 w-3.5" /> Watch
                </Link>
              </div>
            )}

            <div className="space-y-2">
              {videos.map((v) => (
                <Link
                  key={v.id}
                  href={`/parent/learn?videoId=${v.id}`}
                  prefetch={true}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs transition-colors hover:bg-secondary/50"
                >
                  <div>
                    <span className="font-medium">{v.title}</span>
                    <span className="ml-2 text-muted-foreground">• {v.category}</span>
                  </div>
                  <Badge variant={v.completion.completed ? 'success' : 'secondary'}>
                    {v.completion.completed ? 'Done' : 'In queue'}
                  </Badge>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-5">
          {activeChild && (
            <Card>
              <CardHeader>
                <CardTitle>{activeChild.first_name}’s Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div>
                  <span className="text-muted-foreground">Communication:</span> {activeChild.communication_style}
                </div>
                <div>
                  <span className="text-muted-foreground">Sensory:</span> {activeChild.sensory_preferences}
                </div>
                <div>
                  <span className="text-muted-foreground">Goals:</span> {activeChild.support_goals}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Upcoming Sessions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {sessions.slice(0, 3).map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                  <div>
                    <p className="font-medium">{s.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(s.scheduled_at).toLocaleDateString('en-AU')}
                    </p>
                  </div>
                  <Badge variant="outline">{s.status}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
