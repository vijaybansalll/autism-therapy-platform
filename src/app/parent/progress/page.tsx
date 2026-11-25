'use client';

import { useEffect, useState } from 'react';
import { Stethoscope, Bot } from 'lucide-react';
import { useParentPortal } from '@/components/ParentPortalProvider';
import { fetchWithCache } from '@/lib/client-cache';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

interface ProgressPayload {
  certifiedTherapistEvaluations: {
    practiceFeedback: {
      recording_id: string;
      activity_name: string;
      clinical_feedback: string;
      next_step_recommendation: string;
      therapist_name: string;
    }[];
    liveSessionNotes: { id: string; title: string; session_notes: string }[];
    escalationResponses: { id: string; question: string; therapist_response: string }[];
  };
  automatedSystemObservations: {
    videoProgress: { video_id: string; title: string; category: string; completed: number }[];
    practiceRubricLogs: {
      recording_id: string;
      activity_name: string;
      ai_result: string;
      observation_summary: string;
    }[];
  };
}

export default function ParentProgressPage() {
  const { selectedChildId } = useParentPortal();
  const [data, setData] = useState<ProgressPayload | null>(null);

  useEffect(() => {
    if (!selectedChildId) return;
    fetchWithCache<ProgressPayload>(
      `progress:${selectedChildId}`,
      `/api/children/${selectedChildId}/progress`,
      setData
    );
  }, [selectedChildId]);

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Progress</h1>
        <p className="text-sm text-muted-foreground">
          Certified therapist evaluations separated from automated observations.
        </p>
      </div>

      {!data ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-primary/30">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-primary" />
                <CardTitle>Certified Therapist Evaluations</CardTitle>
              </div>
              <CardDescription>Human clinical feedback & session notes.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.certifiedTherapistEvaluations.practiceFeedback.map((fb) => (
                <div key={fb.recording_id} className="space-y-1 rounded-lg border border-primary/20 bg-accent/50 p-3 text-xs">
                  <div className="flex justify-between font-medium">
                    <span>{fb.activity_name}</span>
                    <Badge variant="outline">{fb.therapist_name}</Badge>
                  </div>
                  <p>{fb.clinical_feedback}</p>
                  <p className="text-primary">Next: {fb.next_step_recommendation}</p>
                </div>
              ))}

              {data.certifiedTherapistEvaluations.liveSessionNotes.map((n) => (
                <div key={n.id} className="rounded-lg border border-border p-3 text-xs">
                  <p className="font-medium">{n.title}</p>
                  <p className="mt-1 text-muted-foreground">{n.session_notes}</p>
                </div>
              ))}

              {data.certifiedTherapistEvaluations.escalationResponses.map((e) => (
                <div key={e.id} className="rounded-lg border border-border p-3 text-xs">
                  <p className="text-muted-foreground">Q: {e.question}</p>
                  <p className="mt-1 font-medium">{e.therapist_response}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-muted-foreground" />
                <CardTitle>Automated System Observations</CardTitle>
              </div>
              <CardDescription>Non-diagnostic activity & rubric logs.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.automatedSystemObservations.videoProgress.map((vp) => (
                <div key={vp.video_id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                  <span>{vp.title}</span>
                  <Badge variant={vp.completed ? 'success' : 'secondary'}>
                    {vp.completed ? 'Completed' : 'In progress'}
                  </Badge>
                </div>
              ))}

              {data.automatedSystemObservations.practiceRubricLogs.map((log) => (
                <div key={log.recording_id} className="rounded-lg border border-border p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{log.activity_name}</span>
                    <Badge variant="secondary">{log.ai_result}</Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">{log.observation_summary}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </main>
  );
}
