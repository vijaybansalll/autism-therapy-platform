'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Play,
  Pause,
  CheckCircle2,
  Mic,
  MicOff,
  Send,
  Volume2,
  Lock,
  Search,
  Subtitles,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import { useParentPortal } from '@/components/ParentPortalProvider';
import { fetchWithCache } from '@/lib/client-cache';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { VideoChapter, VideoFAQ } from '@/lib/types';

interface VideoItem {
  id: string;
  title: string;
  category: string;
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
  citations: {
    videoId: string;
    videoTitle: string;
    startSec: number;
    timestampLabel: string;
  }[];
}

function formatSec(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function ParentLearnPage() {
  const { activeChild, selectedChildId, toast } = useParentPortal();
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [activeVideoId, setActiveVideoId] = useState('');
  const [signedToken, setSignedToken] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [detailTab, setDetailTab] = useState<'chapters' | 'transcript' | 'faqs'>('chapters');

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const key = selectedChildId ? `videos:${selectedChildId}` : 'videos:all';
    const url = `/api/therapy/videos${selectedChildId ? `?childId=${selectedChildId}` : ''}`;
    fetchWithCache<{ videos: VideoItem[] }>(key, url, (d) => {
      const vList = d.videos || [];
      setVideos(vList);
      setActiveVideoId((prev) => {
        if (prev && vList.some((v) => v.id === prev)) return prev;
        const requestedId =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('videoId')
            : null;
        return requestedId && vList.some((v) => v.id === requestedId)
          ? requestedId
          : vList[0]?.id || '';
      });
    });
  }, [selectedChildId]);

  const filteredVideos = videos.filter((v) => {
    const matchesCat = selectedCategory === 'all' || v.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q || v.title.toLowerCase().includes(q) || v.category.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const activeVideo = videos.find((v) => v.id === activeVideoId) || null;

  useEffect(() => {
    if (!activeVideoId || !activeChild) return;
    setPlaying(false);
    const vid = videos.find((v) => v.id === activeVideoId);
    const resumeAt =
      vid && vid.completion.completed === 0 && vid.completion.watched_seconds > 0
        ? Math.min(vid.completion.watched_seconds, vid.duration_seconds)
        : 0;
    setCurrentTime(resumeAt);

    fetch(`/api/therapy/videos/${activeVideoId}?childId=${activeChild.id}`)
      .then((r) => r.json())
      .then((d) => setSignedToken(d.signedPlaybackToken || null))
      .catch(() => setSignedToken(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoId, activeChild?.id]);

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeVideo) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#93c5fd';
    ctx.font = '600 12px sans-serif';
    ctx.fillText(`APPROVED • ${activeVideo.category.toUpperCase()}`, 24, 34);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px sans-serif';
    ctx.fillText(activeVideo.title, 24, 66);

    const activeChapter =
      [...activeVideo.chapters].reverse().find((ch) => currentTime >= ch.timeSec) || activeVideo.chapters[0];
    if (activeChapter) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(24, 88, w - 48, 84);
      ctx.fillStyle = '#60a5fa';
      ctx.font = '600 12px sans-serif';
      ctx.fillText(`${formatSec(activeChapter.timeSec)} — ${activeChapter.title}`, 38, 114);
      ctx.fillStyle = '#eff6ff';
      ctx.font = '400 13px sans-serif';
      ctx.fillText(activeChapter.summary.slice(0, 82), 38, 142);
    }

    if (captionsOn) {
      const lines = activeVideo.transcript.split('\n').filter(Boolean);
      const lineIdx = Math.min(
        lines.length - 1,
        Math.floor((currentTime / Math.max(1, activeVideo.duration_seconds)) * lines.length)
      );
      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      ctx.fillRect(24, h - 72, w - 48, 38);
      ctx.fillStyle = '#ffffff';
      ctx.font = '500 12px sans-serif';
      ctx.fillText((lines[lineIdx] || '').slice(0, 88), 36, h - 49);
    }

    ctx.fillStyle = '#bfdbfe';
    ctx.font = '500 11px monospace';
    ctx.fillText(`${playing ? 'PLAYING' : 'PAUSED'} ${formatSec(currentTime)} / ${formatSec(activeVideo.duration_seconds)}`, 24, h - 12);
  }, [activeVideo, currentTime, playing, captionsOn]);

  async function saveProgress(completed: boolean) {
    if (!activeVideo || !activeChild) return;
    if (completed) {
      setVideos((prev) =>
        prev.map((v) =>
          v.id === activeVideo.id
            ? { ...v, completion: { watched_seconds: v.duration_seconds, completed: 1 } }
            : v
        )
      );
    }
    const res = await fetch(`/api/therapy/videos/${activeVideo.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        childId: activeChild.id,
        watchedSeconds: completed ? activeVideo.duration_seconds : currentTime,
        completed,
      }),
    });
    const data = await res.json();
    if (res.ok && completed) {
      toast(data.nextUnlockedVideo ? `Done! Next: ${data.nextUnlockedVideo.title}` : 'Module marked completed');
    }
  }

  async function submitAiQuestion(qText: string, mode: 'text' | 'voice') {
    if (!activeChild || !qText.trim()) return;
    setAsking(true);
    setAiError(null);
    try {
      const res = await fetch(mode === 'voice' ? '/api/ai/voice' : '/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          childId: activeChild.id,
          videoId: activeVideo?.id ?? null,
          videoTimestampSec: currentTime,
          inputMode: mode,
          question: qText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'AI blocked.');
        return;
      }
      setMessages((prev) => [
        {
          id: data.conversationId,
          question: qText.trim(),
          answer: data.answer,
          inputMode: mode,
          timestampSec: currentTime,
          escalated: data.escalated,
          citations: data.citations || [],
        },
        ...prev,
      ]);
      setQuestion('');
      if (data.escalated) toast('Escalated to your therapist', 'warning');

      if (mode === 'voice' && speakReplies && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(data.answer.replace(/\*\*/g, ''));
        utter.lang = 'en-AU';
        window.speechSynthesis.speak(utter);
      }
    } finally {
      setAsking(false);
    }
  }

  function startVoiceInput() {
    if (!activeChild?.consents.voice_interactions) {
      setAiError('Voice consent is withdrawn.');
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      const sample = 'How long should I wait after holding up the two toys?';
      setQuestion(sample);
      submitAiQuestion(sample, 'voice');
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec = new (SpeechRec as any)();
    rec.lang = 'en-AU';
    setListening(true);
    rec.onresult = (e: { results: { transcript: string }[][] }) => {
      const t = e.results[0][0].transcript;
      setQuestion(t);
      setListening(false);
      submitAiQuestion(t, 'voice');
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  const canUseTherapy = Boolean(activeChild?.consents.therapy_services);
  const categories = ['all', ...Array.from(new Set(videos.map((v) => v.category)))];

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Learn & AI Assistant</h1>
          <p className="text-sm text-muted-foreground">Clinically approved modules with grounded Q&A.</p>
        </div>
        {!canUseTherapy && (
          <Link href="/parent/consents" className="text-xs font-semibold text-primary underline">
            Grant therapy consent →
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search videos…" className="pl-9" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <Button key={cat} size="sm" variant={selectedCategory === cat ? 'default' : 'outline'} onClick={() => setSelectedCategory(cat)}>
              {cat === 'all' ? 'All' : cat}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap gap-1.5">
            {filteredVideos.map((v) => (
              <Button
                key={v.id}
                size="sm"
                variant={v.id === activeVideoId ? 'default' : 'outline'}
                onClick={() => setActiveVideoId(v.id)}
              >
                {v.title} {v.completion.completed === 1 ? '✓' : ''}
              </Button>
            ))}
          </div>

          {!activeVideo ? (
            <Skeleton className="h-[420px] rounded-xl" />
          ) : (
            <Card>
              <CardContent className="space-y-4 p-5">
                {!canUseTherapy || !signedToken ? (
                  <div className="flex h-56 flex-col items-center justify-center rounded-lg bg-muted text-center">
                    <Lock className="h-6 w-6 text-muted-foreground" />
                    <p className="mt-2 text-xs font-medium">Playback locked without consent & plan</p>
                  </div>
                ) : (
                  <>
                    <canvas ref={canvasRef} width={720} height={280} className="w-full rounded-lg border border-border" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            if (playing) saveProgress(false);
                            setPlaying((p) => !p);
                          }}
                        >
                          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          {playing ? 'Pause' : currentTime > 0 ? 'Resume' : 'Play'}
                        </Button>
                        <Button size="sm" variant={captionsOn ? 'secondary' : 'outline'} onClick={() => setCaptionsOn((c) => !c)}>
                          <Subtitles className="h-3.5 w-3.5" /> CC
                        </Button>
                        <input
                          type="range"
                          min={0}
                          max={activeVideo.duration_seconds}
                          value={currentTime}
                          onChange={(e) => setCurrentTime(Number(e.target.value))}
                          className="w-28 accent-primary sm:w-40"
                        />
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {formatSec(currentTime)} / {formatSec(activeVideo.duration_seconds)}
                        </span>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => saveProgress(true)}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {activeVideo.completion.completed === 1 ? 'Completed' : 'Mark Done'}
                      </Button>
                    </div>
                  </>
                )}

                <TabsList>
                  <TabsTrigger active={detailTab === 'chapters'} onClick={() => setDetailTab('chapters')}>
                    Chapters
                  </TabsTrigger>
                  <TabsTrigger active={detailTab === 'transcript'} onClick={() => setDetailTab('transcript')}>
                    Transcript
                  </TabsTrigger>
                  <TabsTrigger active={detailTab === 'faqs'} onClick={() => setDetailTab('faqs')}>
                    FAQs
                  </TabsTrigger>
                </TabsList>

                {detailTab === 'chapters' && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    {activeVideo.chapters.map((ch) => (
                      <button
                        key={ch.timeSec}
                        type="button"
                        onClick={() => {
                          setCurrentTime(ch.timeSec);
                          setPlaying(true);
                        }}
                        className="rounded-lg border border-border p-2.5 text-left text-xs transition-all hover:border-primary/40 hover:bg-secondary/60 active:scale-[0.98]"
                      >
                        <p className="font-mono text-[11px] text-primary">{formatSec(ch.timeSec)}</p>
                        <p className="mt-0.5 font-medium">{ch.title}</p>
                      </button>
                    ))}
                  </div>
                )}

                {detailTab === 'transcript' && (
                  <pre className="whitespace-pre-wrap rounded-lg bg-muted/40 p-3 font-sans text-xs text-muted-foreground">
                    {activeVideo.transcript}
                  </pre>
                )}

                {detailTab === 'faqs' && (
                  <div className="space-y-2 text-xs">
                    {activeVideo.faqs.map((f) => (
                      <div key={f.question} className="rounded-lg border border-border p-3">
                        <p className="font-medium">{f.question}</p>
                        <p className="mt-1 text-muted-foreground">{f.answer}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <Card className="lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle>AI Assistant</CardTitle>
              <CardDescription>
                Context: {activeVideo ? `${activeVideo.title} @ ${formatSec(currentTime)}` : 'General'}
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => setSpeakReplies((s) => !s)}>
              <Volume2 className="h-3.5 w-3.5" /> {speakReplies ? 'On' : 'Off'}
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {aiError && <Alert variant="warning">{aiError}</Alert>}

            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                submitAiQuestion(question, 'text');
              }}
            >
              <Textarea rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about this chapter…" />
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={asking || !question.trim()} className="flex-1">
                  {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {asking ? 'Thinking…' : 'Ask'}
                </Button>
                <Button type="button" size="sm" variant={listening ? 'destructive' : 'outline'} onClick={startVoiceInput} disabled={asking}>
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  {listening ? 'Listening' : 'Voice'}
                </Button>
              </div>
            </form>

            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => submitAiQuestion('How long should I wait after holding up the two toys?', 'text')}>
                5-second wait
              </Button>
              <Button size="sm" variant="outline" onClick={() => submitAiQuestion('Can you diagnose what level of autism my child has?', 'text')}>
                Test Escalation
              </Button>
            </div>

            <div className="max-h-96 space-y-2.5 overflow-y-auto">
              {asking && (
                <div className="space-y-2 rounded-lg border border-border p-3">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              )}
              {messages.map((m) => (
                <div key={m.id} className="animate-toast-in space-y-1.5 rounded-lg border border-border p-3 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>
                      {m.inputMode} @ {formatSec(m.timestampSec)}
                    </span>
                    {m.escalated && <Badge variant="warning">Escalated</Badge>}
                  </div>
                  <p className="font-medium">{m.question}</p>
                  <p className="whitespace-pre-wrap text-muted-foreground">{m.answer}</p>
                  {m.citations.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {m.citations.map((c, idx) => (
                        <Button
                          key={idx}
                          size="sm"
                          variant="secondary"
                          className="h-6 px-2 text-[10px]"
                          onClick={() => {
                            setActiveVideoId(c.videoId);
                            setTimeout(() => {
                              setCurrentTime(c.startSec);
                              setPlaying(true);
                            }, 80);
                          }}
                        >
                          <RotateCcw className="h-3 w-3" /> Replay {c.timestampLabel}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
