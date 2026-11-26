"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AudioLines,
  Bot,
  Clock,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { FrogMascotState } from "@/components/ui/ai-bot";
import FrogMascotDemo from "@/components/ui/demo";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ActionTooltip } from "@/components/ui/tooltip";
import type { ChatMessage, SupportCitation, VideoRecord } from "@/lib/types";
import { cn, formatTimestamp } from "@/lib/utils";

interface AiSupportSectionProps {
  video: VideoRecord;
  currentTime: number;
  onSeek: (timestamp: number) => void;
}

type SupportMode = "chat" | "voice";
type VoiceStatus = "idle" | "listening" | "thinking" | "speaking";

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

const BAR_WEIGHTS = [0.45, 0.75, 0.6, 0.95, 0.8, 1.0, 0.7, 0.9, 0.55, 0.65];

const VOICE_MASCOT_LABELS: Partial<Record<FrogMascotState, string | null>> = {
  idle: null,
  working: "Listening…",
  thinking: "Thinking…",
  done: "Speaking…",
  limit: "Check mic",
};

export function AiSupportSection({
  video,
  currentTime,
  onSeek,
}: AiSupportSectionProps) {
  const [mode, setMode] = React.useState<SupportMode>("voice");
  const [input, setInput] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [autoSpeak, setAutoSpeak] = React.useState(true);
  const [voiceStatus, setVoiceStatus] = React.useState<VoiceStatus>("idle");
  const [interimTranscript, setInterimTranscript] = React.useState("");
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const [audioLevel, setAudioLevel] = React.useState(0);
  const [lastAudioUrl, setLastAudioUrl] = React.useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = React.useState<string | null>(null);

  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<BlobPart[]>([]);
  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const latestTranscriptRef = React.useRef<string>("");
  const isStoppingRef = React.useRef(false);
  const bottomRef = React.useRef<HTMLDivElement | null>(null);

  const [messages, setMessages] = React.useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      role: "assistant",
      inputMode: "text",
      createdAt: new Date().toISOString(),
      content: `${video.title} (${video.chapters.length} steps)`,
      citations: video.chapters.slice(0, 3).map((c) => ({
        timestamp: c.startTime,
        label: `${String(c.index).padStart(2, "0")}`,
        chapterId: c.id,
      })),
      followUps: ["Summarize", "Current step", "Breakpoints"],
    },
  ]);

  React.useEffect(() => {
    setMessages([
      {
        id: `welcome-${video.id}`,
        role: "assistant",
        inputMode: "text",
        createdAt: new Date().toISOString(),
        content: `${video.title} (${video.chapters.length} steps)`,
        citations: video.chapters.slice(0, 3).map((c) => ({
          timestamp: c.startTime,
          label: `${String(c.index).padStart(2, "0")}`,
          chapterId: c.id,
        })),
        followUps: ["Summarize", "Current step", "Breakpoints"],
      },
    ]);
  }, [video.id, video.title, video.chapters]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, isLoading]);

  React.useEffect(() => {
    if (voiceStatus !== "listening") {
      setRecordingSeconds(0);
      return;
    }
    const interval = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [voiceStatus]);

  const cleanupAudioHardware = React.useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setAudioLevel(0);

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }

    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;

    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => undefined);
    }
    audioCtxRef.current = null;
  }, []);

  React.useEffect(() => {
    return () => {
      cleanupAudioHardware();
      if (lastAudioUrl) URL.revokeObjectURL(lastAudioUrl);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [cleanupAudioHardware, lastAudioUrl]);

  const speakText = React.useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setVoiceStatus("idle");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    utterance.onstart = () => setVoiceStatus("speaking");
    utterance.onend = () => setVoiceStatus("idle");
    utterance.onerror = () => setVoiceStatus("idle");
    window.speechSynthesis.speak(utterance);
  }, []);

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceStatus("idle");
  };

  const sendMessage = React.useCallback(
    async (text: string, inputMode: "text" | "voice" = "text") => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: trimmed,
        inputMode,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, userMsg]);
      if (inputMode === "text") setInput("");
      setIsLoading(true);
      if (inputMode === "voice") setVoiceStatus("thinking");

      try {
        const res = await fetch("/api/ai/support", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId: video.id,
            message: trimmed,
            currentTime,
            history: messages.slice(-8).map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          voiceSummary?: string;
          citations?: SupportCitation[];
          followUps?: string[];
          error?: string;
        };

        const replyText =
          data.reply ?? data.error ?? "Unable to respond right now.";

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: replyText,
            inputMode,
            createdAt: new Date().toISOString(),
            citations: data.citations ?? [],
            followUps: data.followUps ?? [],
          },
        ]);

        if (inputMode === "voice" && autoSpeak) {
          speakText(data.voiceSummary || replyText);
        } else if (inputMode === "voice") {
          setVoiceStatus("idle");
        }
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: "Network issue.",
            inputMode,
            createdAt: new Date().toISOString(),
          },
        ]);
        if (inputMode === "voice") setVoiceStatus("idle");
      } finally {
        setIsLoading(false);
      }
    },
    [autoSpeak, currentTime, messages, speakText, video.id]
  );

  const finishVoiceCapture = React.useCallback(
    async (targetMode: SupportMode) => {
      if (isStoppingRef.current) return;
      isStoppingRef.current = true;

      const spokenFromSpeechApi = latestTranscriptRef.current.trim();
      const recorder = mediaRecorderRef.current;

      // Stop SpeechRecognition & audio meter
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setAudioLevel(0);

      // Wait briefly for MediaRecorder to flush final audio chunk if active
      let audioBlob: Blob | null = null;
      if (recorder && recorder.state !== "inactive") {
        audioBlob = await new Promise<Blob | null>((resolve) => {
          const timer = window.setTimeout(() => {
            resolve(
              audioChunksRef.current.length > 0
                ? new Blob(audioChunksRef.current, { type: "audio/webm" })
                : null
            );
          }, 800);

          recorder.onstop = () => {
            window.clearTimeout(timer);
            resolve(
              audioChunksRef.current.length > 0
                ? new Blob(audioChunksRef.current, { type: "audio/webm" })
                : null
            );
          };
          try {
            recorder.stop();
          } catch {
            window.clearTimeout(timer);
            resolve(null);
          }
        });
      }

      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => undefined);
      }
      audioCtxRef.current = null;
      mediaRecorderRef.current = null;
      setInterimTranscript("");

      if (audioBlob && audioBlob.size > 0) {
        if (lastAudioUrl) URL.revokeObjectURL(lastAudioUrl);
        setLastAudioUrl(URL.createObjectURL(audioBlob));
      }

      // Path 1: Use SpeechRecognition transcript if captured
      if (spokenFromSpeechApi) {
        if (targetMode === "chat") {
          setInput((prev) =>
            prev.trim() ? `${prev.trim()} ${spokenFromSpeechApi}` : spokenFromSpeechApi
          );
          setVoiceStatus("idle");
        } else {
          await sendMessage(spokenFromSpeechApi, "voice");
        }
        isStoppingRef.current = false;
        return;
      }

      // Path 2: Fallback to server transcription if audio was recorded
      if (audioBlob && audioBlob.size > 400) {
        setVoiceStatus("thinking");
        try {
          const formData = new FormData();
          formData.append(
            "audio",
            new File([audioBlob], `voice-${Date.now()}.webm`, {
              type: audioBlob.type || "audio/webm",
            })
          );
          const res = await fetch("/api/ai/transcribe", {
            method: "POST",
            body: formData,
          });
          const data = (await res.json()) as {
            transcript?: string;
            transcribed?: boolean;
            reason?: string;
          };

          if (data.transcribed && data.transcript) {
            if (targetMode === "chat") {
              setInput((prev) =>
                prev.trim() ? `${prev.trim()} ${data.transcript}` : data.transcript!
              );
              setVoiceStatus("idle");
            } else {
              await sendMessage(data.transcript, "voice");
            }
            isStoppingRef.current = false;
            return;
          }

          setVoiceStatus("idle");
          setVoiceNotice(
            data.reason === "no-api-key"
              ? "Audio recorded! Browser live speech-to-text is blocked/offline—add OPENAI_API_KEY or type below."
              : "No speech detected. Please speak closer to your mic."
          );
        } catch {
          setVoiceStatus("idle");
          setVoiceNotice("Could not transcribe audio clip.");
        }
      } else {
        setVoiceStatus("idle");
        setVoiceNotice("No audio captured. Tap Speak and talk into your microphone.");
      }

      isStoppingRef.current = false;
    },
    [lastAudioUrl, sendMessage]
  );

  const startVoiceCapture = async (targetMode: SupportMode) => {
    if (voiceStatus === "listening") {
      await finishVoiceCapture(targetMode);
      return;
    }

    if (voiceStatus === "speaking") {
      stopSpeaking();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceNotice("Microphone API unavailable in this browser.");
      return;
    }

    setVoiceNotice(null);
    latestTranscriptRef.current = "";
    setInterimTranscript("");
    audioChunksRef.current = [];
    isStoppingRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Real-time Web Audio API mic level meter
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        audioCtxRef.current = ctx;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!mediaStreamRef.current) return;
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          const avg = sum / Math.max(1, dataArray.length);
          setAudioLevel(Math.min(1, avg / 95));
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }

      // Real MediaRecorder audio capture
      if (typeof MediaRecorder !== "undefined") {
        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : "";
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        mediaRecorderRef.current = recorder;
        recorder.start(200);
      }

      // Optional live Web Speech API alongside MediaRecorder
      const SpeechRec =
        (
          window as unknown as {
            SpeechRecognition?: new () => BrowserSpeechRecognition;
            webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
          }
        ).webkitSpeechRecognition;

      if (SpeechRec) {
        try {
          const recognition = new SpeechRec();
          recognition.lang = "en-US";
          recognition.interimResults = true;
          recognition.continuous = true;

          recognition.onresult = (event) => {
            const parts: string[] = [];
            for (let i = 0; i < event.results.length; i++) {
              const t = event.results[i][0]?.transcript?.trim();
              if (t) parts.push(t);
            }
            const combined = parts.join(" ").trim();
            latestTranscriptRef.current = combined;
            setInterimTranscript(combined);
          };

          recognition.onerror = () => {
            // Keep MediaRecorder running even if browser cloud SpeechRecognition fails
          };

          recognition.onend = () => {
            // Do not abort MediaRecorder early; user clicks Stop or finishes cleanly
          };

          recognitionRef.current = recognition;
          recognition.start();
        } catch {
          // Ignore SpeechRecognition start errors; MediaRecorder handles capture
        }
      }

      setVoiceStatus("listening");
    } catch (err) {
      cleanupAudioHardware();
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setVoiceNotice("Microphone permission denied in browser.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setVoiceNotice("No microphone device found.");
      } else {
        setVoiceNotice("Could not access microphone.");
      }
      setVoiceStatus("idle");
    }
  };

  return (
    <section
      aria-labelledby="ai-support-heading"
      className="sticky top-14 z-30 mt-6 h-[calc(100dvh-3.5rem)] min-h-[480px] pb-3"
    >
      <Card className="flex h-full flex-col overflow-hidden border-slate-200 bg-white shadow-sm">
        {/* Sticky AI Support Header */}
        <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-md sm:px-5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950 text-white">
              <Bot className="h-4 w-4" />
            </div>
            <h2
              id="ai-support-heading"
              className="text-base font-semibold tracking-tight text-slate-950"
            >
              AI Support
            </h2>
            <Badge variant="default" className="tabular-nums">
              <Clock className="h-3 w-3" />
              {formatTimestamp(currentTime)}
            </Badge>
          </div>

          <div className="relative inline-flex rounded-full border border-slate-200 bg-slate-100 p-1">
            {(
              [
                { id: "voice", label: "Voice", icon: AudioLines },
                { id: "chat", label: "Chat", icon: MessageSquare },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={cn(
                    "relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                    active ? "text-slate-950" : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="ai-support-mode-pill"
                      transition={{ type: "spring", stiffness: 450, damping: 34 }}
                      className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm ring-1 ring-slate-200"
                    />
                  )}
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Scrollable Full-Height Body */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50/70 p-4 sm:p-5">
          <AnimatePresence mode="wait" initial={false}>
            {mode === "voice" ? (
              <motion.div
                key="voice-body"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="grid h-full grid-cols-1 gap-4 lg:grid-cols-12"
              >
                <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-5 text-center lg:col-span-5">
                  <FrogMascotDemo
                    embedded
                    name="Voice AI"
                    size={168}
                    statusLabels={VOICE_MASCOT_LABELS}
                    state={
                      voiceStatus === "listening"
                        ? "working"
                        : voiceStatus === "thinking"
                          ? "thinking"
                          : voiceStatus === "speaking"
                            ? "done"
                            : voiceNotice
                              ? "limit"
                              : "idle"
                    }
                    className="mb-2"
                  />

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => startVoiceCapture("voice")}
                    aria-label={
                      voiceStatus === "listening"
                        ? "Stop recording"
                        : "Start voice input"
                    }
                    className={cn(
                      "flex h-16 w-16 items-center justify-center rounded-full border-2 shadow-sm cursor-pointer",
                      voiceStatus === "listening"
                        ? "border-rose-500 bg-rose-50 text-rose-600"
                        : voiceStatus === "speaking"
                          ? "border-indigo-500 bg-indigo-50 text-indigo-600"
                          : "border-slate-300 bg-slate-50 text-slate-950"
                    )}
                  >
                    {voiceStatus === "thinking" ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : voiceStatus === "listening" ? (
                      <Square className="h-5 w-5 fill-rose-600" />
                    ) : voiceStatus === "speaking" ? (
                      <Volume2 className="h-6 w-6" />
                    ) : (
                      <Mic className="h-6 w-6" />
                    )}
                  </motion.button>

                  {/* Reactive Microphone Audio Level Bars */}
                  <div className="my-3 flex h-8 items-center justify-center gap-1.5">
                    {BAR_WEIGHTS.map((weight, idx) => {
                      const activeHeight =
                        voiceStatus === "listening"
                          ? Math.max(8, Math.round((0.25 + audioLevel * 0.9) * weight * 38))
                          : voiceStatus === "speaking"
                            ? Math.round(weight * 28)
                            : 6;
                      return (
                        <motion.span
                          key={idx}
                          animate={{ height: `${activeHeight}px` }}
                          transition={{ duration: 0.12 }}
                          className={cn(
                            "w-1.5 rounded-full",
                            voiceStatus === "listening"
                              ? "bg-rose-500"
                              : voiceStatus === "speaking"
                                ? "bg-indigo-600"
                                : "bg-slate-300"
                          )}
                        />
                      );
                    })}
                  </div>

                  {voiceStatus === "listening" && (
                    <Badge variant="destructive" className="tabular-nums">
                      REC {formatTimestamp(recordingSeconds)}
                    </Badge>
                  )}

                  {interimTranscript && (
                    <p className="mt-2 max-w-xs text-xs font-semibold text-slate-700">
                      &ldquo;{interimTranscript}&rdquo;
                    </p>
                  )}

                  {lastAudioUrl && voiceStatus === "idle" && (
                    <audio
                      src={lastAudioUrl}
                      controls
                      className="mt-3 h-8 w-full max-w-[240px]"
                    />
                  )}

                  {voiceNotice && (
                    <p className="mt-2 max-w-xs text-xs font-semibold text-amber-700">
                      {voiceNotice}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-7">
                  <div className="space-y-3">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={cn(
                          "rounded-xl px-3.5 py-2.5 text-xs sm:text-sm",
                          msg.role === "user"
                            ? "ml-8 bg-slate-950 font-medium text-white"
                            : "mr-4 border border-slate-200 bg-slate-50 font-medium text-slate-800"
                        )}
                      >
                        <p className="whitespace-pre-line leading-relaxed">
                          {msg.content.replace(/\*\*/g, "")}
                        </p>
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {msg.citations.map((c, idx) => (
                              <button
                                key={`${msg.id}-vc-${idx}`}
                                type="button"
                                onClick={() => onSeek(c.timestamp)}
                                className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer tabular-nums"
                              >
                                {formatTimestamp(c.timestamp)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                    {isLoading && (
                      <div className="mr-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <Skeleton className="h-3 w-3/4" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    )}
                    <div ref={bottomRef} />
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="chat-body"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-3"
              >
                {messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={msg.id.startsWith("welcome") ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      "flex flex-col gap-1.5",
                      msg.role === "user" ? "items-end" : "items-start"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed sm:max-w-[75%] sm:text-sm",
                        msg.role === "user"
                          ? "bg-slate-950 font-medium text-white"
                          : "border border-slate-200 bg-white font-medium text-slate-800 shadow-xs"
                      )}
                    >
                      <div className="whitespace-pre-line">
                        {msg.content.replace(/\*\*/g, "")}
                      </div>

                      {msg.citations && msg.citations.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
                          {msg.citations.map((c, idx) => (
                            <button
                              key={`${msg.id}-cite-${idx}`}
                              type="button"
                              onClick={() => onSeek(c.timestamp)}
                              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer tabular-nums"
                            >
                              {formatTimestamp(c.timestamp)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {msg.followUps && msg.followUps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.followUps.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => sendMessage(q, "text")}
                            className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                ))}

                {isLoading && (
                  <div className="max-w-[65%] space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5">
                    <Skeleton className="h-3 w-48" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                )}
                <div ref={bottomRef} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Sticky AI Support Footer */}
        <footer className="z-20 shrink-0 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md sm:px-5">
          {mode === "voice" ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {["Summarize", "Current step", "Breakpoints"].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt, "voice")}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <ActionTooltip label={autoSpeak ? "Auto-speak On" : "Auto-speak Off"}>
                  <button
                    type="button"
                    onClick={() => setAutoSpeak((v) => !v)}
                    aria-label="Toggle auto speak"
                    className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    {autoSpeak ? (
                      <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                    )}
                    {autoSpeak ? "On" : "Off"}
                  </button>
                </ActionTooltip>
                {voiceStatus === "speaking" && (
                  <Button type="button" variant="outline" size="sm" onClick={stopSpeaking}>
                    Stop
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => startVoiceCapture("voice")}
                  variant={voiceStatus === "listening" ? "destructive" : "default"}
                >
                  {voiceStatus === "listening" ? (
                    <MicOff className="h-3.5 w-3.5" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                  {voiceStatus === "listening" ? "Stop" : "Speak"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {voiceNotice && (
                <p className="px-1 text-[11px] font-semibold text-amber-700">
                  {voiceNotice}
                </p>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input, "text");
                }}
                className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-white p-2 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500"
              >
                <Textarea
                  value={
                    voiceStatus === "listening" && interimTranscript
                      ? `${input ? `${input} ` : ""}${interimTranscript}`
                      : input
                  }
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage(input, "text");
                    }
                  }}
                  placeholder={
                    voiceStatus === "listening"
                      ? "Listening... speak now"
                      : "Ask..."
                  }
                  className="min-h-[40px] max-h-[120px] resize-none border-0 bg-transparent px-2 py-1.5 text-sm focus-visible:ring-0"
                />
                <ActionTooltip
                  label={
                    voiceStatus === "listening"
                      ? "Stop dictation"
                      : "Dictate with mic"
                  }
                >
                  <Button
                    type="button"
                    variant={voiceStatus === "listening" ? "destructive" : "outline"}
                    size="icon"
                    onClick={() => startVoiceCapture("chat")}
                    aria-label={
                      voiceStatus === "listening"
                        ? "Stop voice dictation"
                        : "Voice dictation"
                    }
                    className="shrink-0"
                  >
                    {voiceStatus === "listening" ? (
                      <Square className="h-3.5 w-3.5 fill-white" />
                    ) : (
                      <Mic className="h-4 w-4 text-indigo-600" />
                    )}
                  </Button>
                </ActionTooltip>
                <ActionTooltip label="Send message">
                  <Button
                    type="submit"
                    size="icon"
                    disabled={!input.trim() || isLoading}
                    aria-label="Send message"
                    className="h-9 w-9 shrink-0"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </ActionTooltip>
              </form>
            </div>
          )}
        </footer>
      </Card>
    </section>
  );
}
