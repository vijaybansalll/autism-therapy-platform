'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Play,
  Pause,
  CheckCircle2,
  Mic,
  MicOff,
  Send,
  Volume2,
  AlertTriangle,
  Sparkles,
  BookOpen,
  Lock,
  Search,
  Subtitles,
  RotateCcw,
} from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';
import type { UserRole, VideoChapter, VideoFAQ } from '@/lib/types';

interface VideoItem {
  id: string;
  title: string;
  category: string;
  target_audience: string;
  duration_seconds: number;
  summary: string;
  transcript: string;
  chapters: VideoChapter[];
  faqs: VideoFAQ[];
  completion: { watched_seconds: number; completed: number };
}

interface AiMessage {
  id: string;
  question: string;
  answer: string;
  inputMode: 'text' | 'voice';
  timestampSec: number;
  escalated: boolean;
  safetyReason: string | null;
  citations: {
    videoId: string;
    videoTitle: string;
    startSec: number;
    timestampLabel: string;
    sourceType: string;
  }[];
}

function formatSec(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function ParentLearnPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ fullName: string; role: UserRole } | null>(null);
  const [child, setChild] = useState<{
    id: string;
    first_name: string;
    consents: Record<string, boolean>;
  } | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [activeVideoId, setActiveVideoId] = useState<string>('');
  const [signedToken, setSignedToken] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [unlockNotice, setUnlockNotice] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    async function load() {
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

      const vRes = await fetch(
        `/api/therapy/videos${firstChild ? `?childId=${firstChild.id}` : ''}`
      );
      const vData = await vRes.json();
      const vList = (vData.videos || []) as VideoItem[];
      setVideos(vList);

      const urlParams = new URLSearchParams(window.location.search);
      const requestedId = urlParams.get('videoId');
      const initialId =
        requestedId && vList.some((v) => v.id === requestedId)
          ? requestedId
          : vList[0]?.id || '';
      if (initialId) {
        setActiveVideoId(initialId);
      }
    }
    load();
  }, [router]);

  const filteredVideos = videos.filter((v) => {
    const matchesCat = selectedCategory === 'all' || v.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      v.title.toLowerCase().includes(q) ||
      v.summary.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const activeVideo = videos.find((v) => v.id === activeVideoId) || null;

  useEffect(() => {
    if (!activeVideoId || !child) return;
    setPlaying(false);
    const vid = videos.find((v) => v.id === activeVideoId);
    const resumeAt =
      vid && vid.completion.completed === 0 && vid.completion.watched_seconds > 0
        ? Math.min(vid.completion.watched_seconds, vid.duration_seconds)
        : 0;
    setCurrentTime(resumeAt);

    fetch(`/api/therapy/videos/${activeVideoId}?childId=${child.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.signedPlaybackToken) setSignedToken(d.signedPlaybackToken);
        else setSignedToken(null);
      })
      .catch(() => setSignedToken(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoId, child]);

  useEffect(() => {
    if (!playing || !activeVideo) return;
    const timer = setInterval(() => {
      setCurrentTime((t) => {
        if (t + 1 >= activeVideo.duration_seconds) {
          setPlaying(false);
          return activeVideo.duration_seconds;
        }
        return t + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [playing, activeVideo]);

  // Draw animated video canvas + optional live closed captions
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeVideo) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f3f3a');
    grad.addColorStop(1, '#134e4a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const pulse = 34 + Math.sin(currentTime * 0.9) * 8;
    ctx.beginPath();
    ctx.arc(w - 90, 75, pulse, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(94, 234, 212, 0.16)';
    ctx.fill();

    ctx.fillStyle = '#99f6e4';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(`CLINICALLY APPROVED • ${activeVideo.category.toUpperCase()}`, 28, 38);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px sans-serif';
    ctx.fillText(activeVideo.title, 28, 74);

    const activeChapter =
      [...activeVideo.chapters].reverse().find((ch) => currentTime >= ch.timeSec) ||
      activeVideo.chapters[0];

    if (activeChapter) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(28, 98, w - 56, 92);
      ctx.fillStyle = '#5eead4';
      ctx.font = '600 13px sans-serif';
      ctx.fillText(`CHAPTER @ ${formatSec(activeChapter.timeSec)}: ${activeChapter.title}`, 44, 126);
      ctx.fillStyle = '#e2f2ef';
      ctx.font = '400 14px sans-serif';
      ctx.fillText(activeChapter.summary.slice(0, 78), 44, 156);
    }

    if (captionsOn) {
      const lines = activeVideo.transcript.split('\n').filter(Boolean);
      const lineIdx = Math.min(
        lines.length - 1,
        Math.floor((currentTime / Math.max(1, activeVideo.duration_seconds)) * lines.length)
      );
      const captionText = lines[lineIdx] || '';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillRect(28, h - 78, w - 56, 42);
      ctx.fillStyle = '#ffffff';
      ctx.font = '500 13px sans-serif';
      ctx.fillText(captionText.slice(0, 86), 40, h - 52);
    }

    ctx.fillStyle = '#ccfbf1';
    ctx.font = '500 12px monospace';
    ctx.fillText(
      `${playing ? 'PLAYING' : 'PAUSED'}  ${formatSec(currentTime)} / ${formatSec(activeVideo.duration_seconds)}`,
      28,
      h - 14
    );
  }, [activeVideo, currentTime, playing, captionsOn]);

  async function saveProgress(completed: boolean) {
    if (!activeVideo || !child) return;
    const res = await fetch(`/api/therapy/videos/${activeVideo.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        childId: child.id,
        watchedSeconds: completed ? activeVideo.duration_seconds : currentTime,
        completed,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setVideos((prev) =>
        prev.map((v) =>
          v.id === activeVideo.id
            ? {
                ...v,
                completion: {
                  watched_seconds: completed ? v.duration_seconds : currentTime,
                  completed: completed ? 1 : v.completion.completed,
                },
              }
            : v
        )
      );
      if (completed) {
        setUnlockNotice(
          data.nextUnlockedVideo
            ? `Video marked completed! Next unlocked module: "${data.nextUnlockedVideo.title}".`
            : 'Video marked completed and logged to your child’s progress timeline!'
        );
      } else {
        setUnlockNotice(`Saved resume position at ${formatSec(currentTime)}.`);
      }
    }
  }

  async function submitAiQuestion(qText: string, mode: 'text' | 'voice') {
    if (!child || !qText.trim()) return;
    setAsking(true);
    setAiError(null);
    try {
      const endpoint = mode === 'voice' ? '/api/ai/voice' : '/api/ai/chat';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          childId: child.id,
          videoId: activeVideo?.id ?? null,
          videoTimestampSec: currentTime,
          inputMode: mode,
          question: qText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'AI request blocked.');
        return;
      }
      const newMsg: AiMessage = {
        id: data.conversationId,
        question: qText.trim(),
        answer: data.answer,
        inputMode: mode,
        timestampSec: currentTime,
        escalated: data.escalated,
        safetyReason: data.safetyReason,
        citations: data.citations || [],
      };
      setMessages((prev) => [newMsg, ...prev]);
      setQuestion('');

      if (mode === 'voice' && speakReplies && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(data.answer.replace(/\*\*/g, ''));
        utter.lang = 'en-AU';
        window.speechSynthesis.speak(utter);
      }
    } finally {
      setAsking(false);
    }
  }

  function replaySection(videoId: string, startSec: number) {
    setActiveVideoId(videoId);
    setTimeout(() => {
      setCurrentTime(startSec);
      setPlaying(true);
    }, 100);
  }

  function startVoiceInput() {
    if (!child?.consents.voice_interactions) {
      setAiError('Voice Interactions consent is withdrawn. Enable it under Child & Consents.');
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      const sampleVoicePrompt = 'How long should I wait after holding up the two toys?';
      setQuestion(sampleVoicePrompt);
      submitAiQuestion(sampleVoicePrompt, 'voice');
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRec as any)();
    recognition.lang = 'en-AU';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event: { results: { transcript: string }[][] }) => {
      const transcript = event.results[0][0].transcript;
      setQuestion(transcript);
      setListening(false);
      submitAiQuestion(transcript, 'voice');
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  }

  if (!user) return <div className="p-8 text-center text-sm text-slate-500">Loading library…</div>;

  const canUseTherapy = Boolean(child?.consents.therapy_services);
  const categories = ['all', ...Array.from(new Set(videos.map((v) => v.category)))];

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <PortalNav userName={user.fullName} role={user.role} activeChildName={child?.first_name} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-teal-950">
              Therapy Video Library & Grounded AI Assistant
            </h1>
            <p className="text-sm text-slate-600">
              Step 7: Search, filter, resume playback with captions, and ask timestamp-aware AI questions.
            </p>
          </div>
          {!canUseTherapy && (
            <Link
              href="/parent/consents"
              className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Grant Core Therapy Consent to Stream
            </Link>
          )}
        </div>

        {/* Search & Category Filter */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search approved therapy modules…"
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  selectedCategory === cat
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat === 'all' ? 'All Categories' : cat}
              </button>
            ))}
          </div>
        </div>

        {unlockNotice && (
          <div className="rounded-xl border border-teal-300 bg-teal-50 p-3.5 text-sm font-medium text-teal-900">
            {unlockNotice}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap gap-2">
              {filteredVideos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setActiveVideoId(v.id)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    v.id === activeVideoId
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-teal-50'
                  }`}
                >
                  {v.title} {v.completion.completed === 1 ? '✓' : ''}
                </button>
              ))}
            </div>

            {activeVideo && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                {!canUseTherapy || !signedToken ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-xl bg-slate-100 p-6 text-center">
                    <Lock className="h-8 w-8 text-slate-500" />
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      Signed Playback Locked
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Requires an active subscription and Core Therapy Services consent.
                    </p>
                  </div>
                ) : (
                  <>
                    <canvas
                      ref={canvasRef}
                      width={720}
                      height={310}
                      className="w-full rounded-xl border border-teal-900/20"
                    />
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (playing) saveProgress(false);
                            setPlaying((p) => !p);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                          {playing ? 'Pause' : currentTime > 0 ? 'Resume' : 'Play'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCaptionsOn((c) => !c)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold ${
                            captionsOn
                              ? 'border-teal-700 bg-teal-50 text-teal-900'
                              : 'border-slate-200 text-slate-600'
                          }`}
                        >
                          <Subtitles className="h-4 w-4" /> CC
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={activeVideo.duration_seconds}
                          value={currentTime}
                          onChange={(e) => setCurrentTime(Number(e.target.value))}
                          className="w-32 accent-teal-700 sm:w-44"
                        />
                        <span className="font-mono text-xs text-slate-600">
                          {formatSec(currentTime)} / {formatSec(activeVideo.duration_seconds)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => saveProgress(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {activeVideo.completion.completed === 1
                          ? 'Completed ✓'
                          : 'Mark Completed'}
                      </button>
                    </div>
                  </>
                )}

                <div className="mt-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Video Chapters (Click to Seek)
                  </h3>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {activeVideo.chapters.map((ch) => (
                      <button
                        key={ch.timeSec}
                        type="button"
                        onClick={() => setCurrentTime(ch.timeSec)}
                        className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-3 text-left hover:border-teal-600"
                      >
                        <p className="font-mono text-[11px] font-bold text-teal-700">
                          {formatSec(ch.timeSec)}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-teal-950">{ch.title}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-teal-900">
                      <BookOpen className="h-4 w-4" /> Approved Transcript
                    </div>
                    <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                      {activeVideo.transcript}
                    </pre>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-4">
                    <h4 className="text-xs font-bold text-teal-900">Therapist-Reviewed FAQs</h4>
                    <div className="mt-2 space-y-2.5 text-xs">
                      {activeVideo.faqs.map((f) => (
                        <div key={f.question}>
                          <p className="font-semibold text-teal-950">{f.question}</p>
                          <p className="mt-0.5 text-slate-600">{f.answer}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-teal-700" />
                <h2 className="text-base font-bold text-teal-950">Grounded AI Coaching Assistant</h2>
              </div>
              <button
                type="button"
                onClick={() => setSpeakReplies((s) => !s)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Voice Reply: {speakReplies ? 'On' : 'Off'}
              </button>
            </div>

            <div className="mt-2 rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-900">
              <strong>Context Captured:</strong>{' '}
              {activeVideo ? `${activeVideo.title} @ ${formatSec(currentTime)}` : 'General'}
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Answers strictly from clinically approved transcripts & FAQs. Diagnostic, medication, or out-of-scope queries automatically escalate to your assigned therapist.
            </p>

            {aiError && (
              <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                {aiError}
              </div>
            )}

            <form
              className="mt-3 space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                submitAiQuestion(question, 'text');
              }}
            >
              <textarea
                rows={2}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about this chapter or test safety escalation…"
                className="w-full rounded-xl border border-slate-300 p-3 text-xs"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={asking || !question.trim()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {asking ? 'Checking approved sources…' : 'Ask AI (Text)'}
                </button>
                <button
                  type="button"
                  onClick={startVoiceInput}
                  disabled={asking}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                    listening
                      ? 'border-red-500 bg-red-50 text-red-700'
                      : 'border-teal-700 text-teal-800 hover:bg-teal-50'
                  }`}
                >
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  {listening ? 'Listening…' : 'Ask by Voice'}
                </button>
              </div>
            </form>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  submitAiQuestion('How long should I wait after holding up the two toys?', 'text')
                }
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] text-slate-700 hover:bg-slate-200"
              >
                Sample: 5-second wait
              </button>
              <button
                type="button"
                onClick={() =>
                  submitAiQuestion('Can you diagnose what level of autism my child has?', 'text')
                }
                className="rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] text-amber-900 hover:bg-amber-200"
              >
                Test Safety Escalation
              </button>
            </div>

            <div className="mt-4 max-h-[420px] space-y-3 overflow-y-auto pr-1">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    m.escalated
                      ? 'border-amber-300 bg-amber-50/70'
                      : 'border-slate-200 bg-[#f9fbfa]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      You ({m.inputMode}) @ {formatSec(m.timestampSec)}
                    </span>
                    {m.escalated && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2 py-0.5 font-semibold text-amber-950">
                        <AlertTriangle className="h-3 w-3" /> Escalated to Therapist
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-semibold text-teal-950">{m.question}</p>
                  <p className="mt-2 whitespace-pre-wrap leading-relaxed text-slate-800">
                    {m.answer}
                  </p>
                  {m.citations.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {m.citations.map((c, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => replaySection(c.videoId, c.startSec)}
                          className="inline-flex items-center gap-1 rounded-md bg-teal-100 px-2 py-1 text-[10px] font-semibold text-teal-900 hover:bg-teal-200"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Replay: {c.videoTitle} ({c.timestampLabel})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
