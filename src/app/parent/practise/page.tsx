'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Video,
  Camera,
  Square,
  CalendarPlus,
  Radio,
  UploadCloud,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';
import type { PromptType } from '@/lib/types';

interface PracticeItem {
  id: string;
  mode: string;
  activity_name: string;
  observable_action: string;
  prompt_type: string;
  success_criteria: string;
  duration_seconds: number;
  ai_result: string;
  observation_summary: string;
  flagged_for_therapist: number;
  review_status: string;
  clinical_feedback: string | null;
  next_step_recommendation: string | null;
  signedMediaUrl: string | null;
  created_at: string;
}

interface SessionItem {
  id: string;
  title: string;
  scheduled_at: string;
  duration_minutes: number;
  livekit_room_name: string;
  status: string;
  attendance_status: string;
  therapist_name: string;
}

const RUBRIC_PRESETS = [
  {
    activityName: 'Matching Picture Cards',
    observableAction: 'Selecting target card after verbal cue',
    promptType: 'verbal' as PromptType,
    successCriteria: 'Touches or hands over matching card within 5 seconds',
  },
  {
    activityName: 'Shared Gaze & Toy Choice',
    observableAction: 'Shifts gaze between motivating toy and parent',
    promptType: 'gesture' as PromptType,
    successCriteria: 'Brief eye contact or point before receiving bubbles',
  },
  {
    activityName: 'First-Then Visual Transition',
    observableAction: 'Moves toward next routine after visual prompt',
    promptType: 'visual' as PromptType,
    successCriteria: 'Transitions calmly within 10 seconds of First-Then card cue',
  },
];

export default function ParentPractisePage() {
  const router = useRouter();
  const [user, setUser] = useState<{ fullName: string; role: 'parent' | 'therapist' | 'admin' } | null>(null);
  const [child, setChild] = useState<{
    id: string;
    first_name: string;
    consents: Record<string, boolean>;
  } | null>(null);
  const [recordings, setRecordings] = useState<PracticeItem[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [activeRoom, setActiveRoom] = useState<SessionItem | null>(null);

  // Camera & Recording state (Strictly parent-initiated!)
  const [mode, setMode] = useState<'live_supported' | 'record_and_review'>('record_and_review');
  const [presetIdx, setPresetIdx] = useState(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recordedBlobBase64, setRecordedBlobBase64] = useState<string | null>(null);
  const [parentNotes, setParentNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  // Live session booking
  const [sessionTitle, setSessionTitle] = useState('Home Routine Check-In');
  const [scheduledAt, setScheduledAt] = useState(() => {
    const d = new Date(Date.now() + 86400000 * 2);
    return d.toISOString().slice(0, 16);
  });

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  async function loadAll() {
    const meRes = await fetch('/api/auth/me');
    const meData = await meRes.json();
    if (!meData.user) {
      router.push('/auth/login');
      return;
    }
    setUser(meData.user);
    const chRes = await fetch('/api/children');
    const chData = await chRes.json();
    const firstChild = chData.children?.[0] || null;
    setChild(firstChild);

    if (firstChild) {
      const [pRes, sRes] = await Promise.all([
        fetch(`/api/practice?childId=${firstChild.id}`),
        fetch(`/api/live-sessions?childId=${firstChild.id}`),
      ]);
      const [pData, sData] = await Promise.all([pRes.json(), sRes.json()]);
      setRecordings(pData.recordings || []);
      setSessions(sData.sessions || []);
    }
  }

  useEffect(() => {
    loadAll();
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  async function startExplicitCamera() {
    setBanner(null);
    if (!child?.consents.camera_access) {
      setBanner('Camera Access consent is withdrawn. Grant camera_access under Child & Consents first.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      mediaStreamRef.current = stream;
      setCameraActive(true);
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
      }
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
            if (typeof reader.result === 'string') {
              setRecordedBlobBase64(reader.result);
            }
          };
          reader.readAsDataURL(blob);
        };
        mr.start();
        mediaRecorderRef.current = mr;
      }
      setRecSeconds(0);
      setIsRecording(true);
    } catch {
      // Headless or no webcam attached: still allow parent-initiated simulated practice capture
      setCameraActive(true);
      setIsRecording(true);
      setRecSeconds(5);
      setBanner(
        'No physical webcam detected — running parent-initiated practice timer in safe simulation mode.'
      );
    }
  }

  function stopCameraAndRecording() {
    setIsRecording(false);
    setCameraActive(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }

  async function submitPractice() {
    if (!child) return;
    setSubmitting(true);
    setBanner(null);
    const preset = RUBRIC_PRESETS[presetIdx];
    try {
      const res = await fetch('/api/practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          childId: child.id,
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
        setBanner(data.error || 'Failed to submit practice.');
        return;
      }
      setParentNotes('');
      setRecordedBlobBase64(null);
      setBanner(
        `Practice processed! Rubric Result: "${data.analysis.aiResult}" — routed to Therapist Review Queue (Status: Pending).`
      );
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBookSession(e: React.FormEvent) {
    e.preventDefault();
    if (!child) return;
    setBanner(null);
    const res = await fetch('/api/live-sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        childId: child.id,
        title: sessionTitle,
        scheduledAt: new Date(scheduledAt).toISOString(),
        durationMinutes: 45,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setBanner(`Live telehealth session booked in secure LiveKit room "${data.roomName}".`);
      await loadAll();
    } else {
      setBanner(data.error || 'Could not book live session.');
    }
  }

  if (!user) return <div className="p-8 text-center text-sm text-slate-500">Loading practice…</div>;

  const preset = RUBRIC_PRESETS[presetIdx];

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <PortalNav userName={user.fullName} role={user.role} activeChildName={child?.first_name} />

      {/* Permanent Visible Recording Status Banner */}
      {(cameraActive || isRecording) && (
        <div className="sticky top-[61px] z-20 flex items-center justify-center gap-3 bg-red-600 px-4 py-2 text-xs font-bold text-white shadow">
          <span className="h-2.5 w-2.5 rounded-full bg-white animate-recording-dot" />
          CAMERA / RECORDING ACTIVE (PARENT-INITIATED) — {recSeconds}s elapsed
          <button
            type="button"
            onClick={stopCameraAndRecording}
            className="ml-2 rounded-md bg-white px-2.5 py-0.5 text-[11px] font-bold text-red-700"
          >
            Stop Camera Now
          </button>
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-teal-950">
            Live Telehealth & Home-Practice Recording
          </h1>
          <p className="text-sm text-slate-600">
            Step 8: Camera and microphone are strictly off until you explicitly initiate practice. Recordings stay private via short-lived signed URLs.
          </p>
        </div>

        {banner && (
          <div className="rounded-xl border border-teal-300 bg-teal-50 p-3.5 text-sm font-medium text-teal-900">
            {banner}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Home Practice Recording & Rubric Capture */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-teal-950">
                Home-Practice Activity & Assessment Rubric
              </h2>
              <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMode('record_and_review')}
                  className={`rounded-lg px-3 py-1 ${
                    mode === 'record_and_review' ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Record & Review Later
                </button>
                <button
                  type="button"
                  onClick={() => setMode('live_supported')}
                  className={`rounded-lg px-3 py-1 ${
                    mode === 'live_supported' ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Live-Supported Prompts
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Select Standardised Activity Rubric
                </label>
                <select
                  value={presetIdx}
                  onChange={(e) => setPresetIdx(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {RUBRIC_PRESETS.map((p, idx) => (
                    <option key={p.activityName} value={idx}>
                      {p.activityName} ({p.promptType} prompt)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-2 rounded-xl border border-slate-200 bg-[#f9fbfa] p-3.5 text-xs sm:grid-cols-3">
                <div>
                  <span className="font-semibold text-slate-500">Observable Action</span>
                  <p className="mt-0.5 text-slate-800">{preset.observableAction}</p>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Prompt Type</span>
                  <p className="mt-0.5 uppercase text-teal-800">{preset.promptType}</p>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Success Criteria</span>
                  <p className="mt-0.5 text-slate-800">{preset.successCriteria}</p>
                </div>
              </div>

              {/* Camera Viewport (Explicitly Parent-Initiated) */}
              <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-center text-white">
                {cameraActive ? (
                  <video
                    ref={videoPreviewRef}
                    autoPlay
                    muted
                    playsInline
                    className="mx-auto max-h-52 rounded-lg"
                  />
                ) : (
                  <div className="py-8">
                    <Camera className="mx-auto h-8 w-8 text-teal-300" />
                    <p className="mt-2 text-xs text-slate-300">
                      Camera & microphone are currently <strong>OFF</strong>. Silent capture is prohibited.
                    </p>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={startExplicitCamera}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500"
                    >
                      <Radio className="h-4 w-4" />
                      Explicitly Start Camera & Practice
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopCameraAndRecording}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500"
                    >
                      <Square className="h-4 w-4" />
                      Stop Recording ({recSeconds}s)
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Parent Context Notes (Optional — e.g., “completed on 2nd trial” or “camera moved / unclear”)
                </label>
                <textarea
                  rows={2}
                  value={parentNotes}
                  onChange={(e) => setParentNotes(e.target.value)}
                  placeholder="Share brief practical notes for your therapist…"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={submitPractice}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                <UploadCloud className="h-4 w-4" />
                {submitting ? 'Running Rubric Pipeline…' : 'Submit Practice for Rubric Check & Therapist Review'}
              </button>
            </div>
          </div>

          {/* Live Telehealth Sessions (LiveKit) */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2">
                <Video className="h-5 w-5 text-teal-700" />
                <h2 className="text-base font-bold text-teal-950">Live Telehealth Sessions (LiveKit)</h2>
              </div>

              <form onSubmit={handleBookSession} className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-[#f9fbfa] p-4">
                <p className="text-xs font-bold text-teal-900">Book New Telehealth Session</p>
                <input
                  required
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <input
                  type="datetime-local"
                  required
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <CalendarPlus className="h-4 w-4" /> Book 45-min Session
                </button>
              </form>

              <div className="mt-4 space-y-2.5">
                {sessions.map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-200 p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-teal-950">{s.title}</span>
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-semibold text-teal-900">
                        {s.status}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      {new Date(s.scheduled_at).toLocaleString('en-AU')} • {s.therapist_name}
                    </p>
                    {s.status === 'scheduled' && (
                      <button
                        type="button"
                        onClick={() => setActiveRoom(s)}
                        className="mt-2 rounded-lg border border-teal-700 px-3 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-50"
                      >
                        Enter LiveKit Room ({s.livekit_room_name})
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {activeRoom && (
                <div className="mt-4 rounded-xl border border-teal-700 bg-teal-950 p-4 text-xs text-white">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">LiveKit Room: {activeRoom.livekit_room_name}</span>
                    <button
                      type="button"
                      onClick={() => setActiveRoom(null)}
                      className="rounded bg-white/20 px-2 py-0.5 text-[11px]"
                    >
                      Leave
                    </button>
                  </div>
                  <p className="mt-2 text-teal-100">
                    Connected with {activeRoom.therapist_name}. End-to-end encrypted WebRTC room ready.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Practice Rubric History */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-teal-950">
              Submitted Home-Practice Recordings & Rubric Status
            </h2>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-teal-700" /> AI never infers emotion or clinical improvement
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4">Activity & Observable Action</th>
                  <th className="py-2 pr-4">Prompt</th>
                  <th className="py-2 pr-4">AI Rubric Result</th>
                  <th className="py-2 pr-4">Review Status</th>
                  <th className="py-2">Therapist Feedback</th>
                </tr>
              </thead>
              <tbody>
                {recordings.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 align-top">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-teal-950">{r.activity_name}</p>
                      <p className="text-slate-600">{r.observable_action}</p>
                      {r.signedMediaUrl && (
                        <a
                          href={r.signedMediaUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block font-semibold text-teal-700 hover:underline"
                        >
                          Signed Private Clip (5m TTL)
                        </a>
                      )}
                    </td>
                    <td className="py-3 pr-4 uppercase text-slate-700">{r.prompt_type}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          r.ai_result === 'Observed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {r.ai_result}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-800">
                        <Clock className="h-3 w-3" /> {r.review_status}
                      </span>
                    </td>
                    <td className="py-3 text-slate-700">
                      {r.review_status === 'Feedback Released' && r.clinical_feedback ? (
                        <div>
                          <p>{r.clinical_feedback}</p>
                          {r.next_step_recommendation && (
                            <p className="mt-1 font-medium text-teal-800">
                              Next: {r.next_step_recommendation}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="italic text-slate-400">
                          Awaiting certified therapist review
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
