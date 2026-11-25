'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Square, CalendarPlus, Radio, UploadCloud, Loader2 } from 'lucide-react';
import { useParentPortal } from '@/components/ParentPortalProvider';
import { fetchWithCache } from '@/lib/client-cache';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { PromptType } from '@/lib/types';

interface PracticeItem {
  id: string;
  activity_name: string;
  observable_action: string;
  prompt_type: string;
  ai_result: string;
  review_status: string;
  clinical_feedback: string | null;
  signedMediaUrl: string | null;
}

interface SessionItem {
  id: string;
  title: string;
  scheduled_at: string;
  livekit_room_name: string;
  status: string;
  therapist_name: string;
}

const RUBRIC_PRESETS = [
  {
    activityName: 'Matching Picture Cards',
    observableAction: 'Selecting target card after verbal cue',
    promptType: 'verbal' as PromptType,
    successCriteria: 'Touches matching card within 5s',
  },
  {
    activityName: 'Shared Gaze & Toy Choice',
    observableAction: 'Shifts gaze between toy and parent',
    promptType: 'gesture' as PromptType,
    successCriteria: 'Eye contact or point before reward',
  },
  {
    activityName: 'First-Then Visual Transition',
    observableAction: 'Moves toward next routine after cue',
    promptType: 'visual' as PromptType,
    successCriteria: 'Transitions calmly within 10s',
  },
];

export default function ParentPractisePage() {
  const { activeChild, selectedChildId, toast } = useParentPortal();
  const [recordings, setRecordings] = useState<PracticeItem[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [activeRoom, setActiveRoom] = useState<SessionItem | null>(null);

  const [mode, setMode] = useState<'live_supported' | 'record_and_review'>('record_and_review');
  const [presetIdx, setPresetIdx] = useState(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recordedBlobBase64, setRecordedBlobBase64] = useState<string | null>(null);
  const [parentNotes, setParentNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [sessionTitle, setSessionTitle] = useState('Home Routine Check-In');
  const [scheduledAt, setScheduledAt] = useState(() => new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 16));

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  async function refreshPractice() {
    if (!selectedChildId) return;
    await Promise.all([
      fetchWithCache<{ recordings: PracticeItem[] }>(
        `practice:${selectedChildId}`,
        `/api/practice?childId=${selectedChildId}`,
        (d) => setRecordings(d.recordings || [])
      ),
      fetchWithCache<{ sessions: SessionItem[] }>(
        `sessions:${selectedChildId}`,
        `/api/live-sessions?childId=${selectedChildId}`,
        (d) => setSessions(d.sessions || [])
      ),
    ]);
  }

  useEffect(() => {
    refreshPractice();
    return () => {
      if (mediaStreamRef.current) mediaStreamRef.current.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChildId]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  async function startExplicitCamera() {
    if (!activeChild?.consents.camera_access) {
      toast('Camera consent is withdrawn', 'warning');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      mediaStreamRef.current = stream;
      setCameraActive(true);
      if (videoPreviewRef.current) videoPreviewRef.current.srcObject = stream;
      if (mode === 'record_and_review' && typeof MediaRecorder !== 'undefined') {
        chunksRef.current = [];
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        mr.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: 'video/webm' });
          const reader = new FileReader();
          reader.onloadend = () => {
            if (typeof reader.result === 'string') setRecordedBlobBase64(reader.result);
          };
          reader.readAsDataURL(blob);
        };
        mr.start();
        mediaRecorderRef.current = mr;
      }
      setRecSeconds(0);
      setIsRecording(true);
    } catch {
      setCameraActive(true);
      setIsRecording(true);
      setRecSeconds(5);
      toast('Running simulated parent-initiated timer');
    }
  }

  function stopCameraAndRecording() {
    setIsRecording(false);
    setCameraActive(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }

  async function submitPractice() {
    if (!activeChild) return;
    setSubmitting(true);
    const preset = RUBRIC_PRESETS[presetIdx];
    try {
      const res = await fetch('/api/practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          childId: activeChild.id,
          mode,
          activityName: preset.activityName,
          observableAction: preset.observableAction,
          promptType: preset.promptType,
          successCriteria: preset.successCriteria,
          durationSeconds: Math.max(recSeconds, 6),
          parentNotes,
          cameraInitiatedByParent: true,
          mediaBase64: recordedBlobBase64,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || 'Submission failed', 'error');
        return;
      }
      setParentNotes('');
      setRecordedBlobBase64(null);
      toast(`Rubric: ${data.analysis.aiResult} (Pending review)`);
      await refreshPractice();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBookSession(e: React.FormEvent) {
    e.preventDefault();
    if (!activeChild) return;
    const res = await fetch('/api/live-sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        childId: activeChild.id,
        title: sessionTitle,
        scheduledAt: new Date(scheduledAt).toISOString(),
        durationMinutes: 45,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      toast(`Booked room ${data.roomName}`);
      await refreshPractice();
    } else {
      toast(data.error || 'Booking failed', 'error');
    }
  }

  const preset = RUBRIC_PRESETS[presetIdx];

  return (
    <>
      {(cameraActive || isRecording) && (
        <div className="sticky top-14 z-20 flex items-center justify-center gap-3 bg-destructive px-4 py-1.5 text-xs font-semibold text-destructive-foreground">
          <span className="h-2 w-2 rounded-full bg-white animate-recording-dot" />
          RECORDING ACTIVE — {recSeconds}s
          <Button size="sm" variant="secondary" className="h-6 px-2 text-[11px]" onClick={stopCameraAndRecording}>
            Stop
          </Button>
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Practise & Live Sessions</h1>
          <p className="text-sm text-muted-foreground">Parent-controlled camera practice and LiveKit telehealth.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <CardTitle>Home Practice</CardTitle>
              <TabsList>
                <TabsTrigger active={mode === 'record_and_review'} onClick={() => setMode('record_and_review')}>
                  Record & Review
                </TabsTrigger>
                <TabsTrigger active={mode === 'live_supported'} onClick={() => setMode('live_supported')}>
                  Live-Supported
                </TabsTrigger>
              </TabsList>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select value={presetIdx} onChange={(e) => setPresetIdx(Number(e.target.value))}>
                {RUBRIC_PRESETS.map((p, i) => (
                  <option key={p.activityName} value={i}>
                    {p.activityName} ({p.promptType})
                  </option>
                ))}
              </Select>

              <div className="grid gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-muted-foreground">Action:</span> {preset.observableAction}
                </div>
                <div>
                  <span className="text-muted-foreground">Prompt:</span> {preset.promptType}
                </div>
                <div>
                  <span className="text-muted-foreground">Criteria:</span> {preset.successCriteria}
                </div>
              </div>

              <div className="rounded-lg bg-zinc-950 p-4 text-center text-white">
                {cameraActive ? (
                  <video ref={videoPreviewRef} autoPlay muted playsInline className="mx-auto max-h-44 rounded" />
                ) : (
                  <div className="py-5 text-xs text-zinc-400">
                    <Camera className="mx-auto mb-1.5 h-6 w-6" />
                    Camera & mic are OFF
                  </div>
                )}
                <div className="mt-3">
                  {!cameraActive ? (
                    <Button size="sm" onClick={startExplicitCamera}>
                      <Radio className="h-3.5 w-3.5" /> Start Camera
                    </Button>
                  ) : (
                    <Button size="sm" variant="destructive" onClick={stopCameraAndRecording}>
                      <Square className="h-3.5 w-3.5" /> Stop ({recSeconds}s)
                    </Button>
                  )}
                </div>
              </div>

              <Textarea rows={2} value={parentNotes} onChange={(e) => setParentNotes(e.target.value)} placeholder="Optional notes…" />

              <Button disabled={submitting} onClick={submitPractice} className="w-full">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                {submitting ? 'Submitting…' : 'Submit Practice'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Live Telehealth</CardTitle>
              <CardDescription>Book & join LiveKit rooms.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleBookSession} className="space-y-2.5">
                <Input required value={sessionTitle} onChange={(e) => setSessionTitle(e.target.value)} />
                <Input type="datetime-local" required value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
                <Button type="submit" size="sm" className="w-full">
                  <CalendarPlus className="h-3.5 w-3.5" /> Book 45m Session
                </Button>
              </form>

              <div className="space-y-2">
                {sessions.map((s) => (
                  <div key={s.id} className="space-y-1.5 rounded-lg border border-border p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{s.title}</span>
                      <Badge variant="outline">{s.status}</Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{new Date(s.scheduled_at).toLocaleString('en-AU')}</p>
                    {s.status === 'scheduled' && (
                      <Button size="sm" variant="secondary" onClick={() => setActiveRoom(s)}>
                        Join {s.livekit_room_name}
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              {activeRoom && (
                <Alert variant="info" className="justify-between">
                  <span>Connected: {activeRoom.livekit_room_name}</span>
                  <Button size="sm" variant="outline" onClick={() => setActiveRoom(null)}>
                    Leave
                  </Button>
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Rubric History</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Activity</TableHead>
                  <TableHead>Prompt</TableHead>
                  <TableHead>AI Result</TableHead>
                  <TableHead>Review</TableHead>
                  <TableHead>Feedback</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recordings.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <p className="font-medium">{r.activity_name}</p>
                      {r.signedMediaUrl && (
                        <a href={r.signedMediaUrl} target="_blank" rel="noreferrer" className="text-[11px] text-primary underline">
                          Signed Clip
                        </a>
                      )}
                    </TableCell>
                    <TableCell className="uppercase">{r.prompt_type}</TableCell>
                    <TableCell>
                      <Badge variant={r.ai_result === 'Observed' ? 'success' : 'warning'}>{r.ai_result}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{r.review_status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.review_status === 'Feedback Released' ? r.clinical_feedback : 'Pending'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
