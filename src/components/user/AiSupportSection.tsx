"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowUp,
  Camera,
  ImagePlus,
  Loader2,
  Mic,
  Plus,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import type { FrogMascotState } from "@/components/ui/ai-bot";
import FrogMascotDemo from "@/components/ui/demo";
import { Textarea } from "@/components/ui/textarea";
import type {
  ChatMessage,
  LivePracticeAnalysis,
  SupportCitation,
  VideoRecord,
} from "@/lib/types";
import {
  formatRatingLabel,
  getRatingBadgeClasses,
} from "@/lib/rating-ui";
import { cn, formatTimestamp } from "@/lib/utils";

interface AiSupportSectionProps {
  video: VideoRecord;
  currentTime: number;
  onSeek: (timestamp: number) => void;
  practiceAnalysis?: LivePracticeAnalysis | null;
  isAnalyzingPractice?: boolean;
}

type VoiceStatus = "idle" | "listening" | "thinking" | "speaking";

interface AttachedImage {
  id: string;
  name: string;
  dataUrl: string;
}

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

const MAX_IMAGES = 4;

const MASCOT_STATUS_LABELS: Partial<Record<FrogMascotState, string | null>> = {
  idle: null,
  working: "Listening…",
  thinking: "Thinking…",
  done: "Speaking…",
  limit: "Notice",
};

async function fileToCompressedDataUrl(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });

  if (typeof document === "undefined") return rawUrl;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

function buildWelcomeMessage(video: VideoRecord): ChatMessage {
  const faqPrompts =
    video.faqs && video.faqs.length > 0
      ? video.faqs.slice(0, 3).map((f) => f.question)
      : ["Summarize", "Current step", "Breakpoints"];

  return {
    id: `welcome-${video.id}`,
    role: "assistant",
    inputMode: "text",
    createdAt: new Date().toISOString(),
    content: `Ask about "${video.title}" (${video.chapters.length} steps), attach an image, or use Speak.`,
    citations: video.chapters.slice(0, 3).map((c) => ({
      timestamp: c.startTime,
      label: `${String(c.index).padStart(2, "0")}`,
      chapterId: c.id,
    })),
    followUps: faqPrompts,
  };
}

export function AiSupportSection({
  video,
  currentTime,
  onSeek,
  practiceAnalysis,
  isAnalyzingPractice = false,
}: AiSupportSectionProps) {
  const [input, setInput] = React.useState("");
  const [attachedImages, setAttachedImages] = React.useState<AttachedImage[]>(
    []
  );
  const [plusMenuOpen, setPlusMenuOpen] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [voiceStatus, setVoiceStatus] = React.useState<VoiceStatus>("idle");
  const [interimTranscript, setInterimTranscript] = React.useState("");
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = React.useState(false);

  const [messages, setMessages] = React.useState<ChatMessage[]>(() => [
    buildWelcomeMessage(video),
  ]);

  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const plusMenuRef = React.useRef<HTMLDivElement | null>(null);
  const uploadInputRef = React.useRef<HTMLInputElement | null>(null);
  const cameraInputRef = React.useRef<HTMLInputElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<BlobPart[]>([]);
  const latestTranscriptRef = React.useRef<string>("");
  const isStoppingRef = React.useRef(false);
  const lastSessionIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    setMessages([buildWelcomeMessage(video)]);
    setHasInteracted(false);
    lastSessionIdRef.current = null;
  }, [video.id, video.title, video.chapters, video.faqs]);

  React.useEffect(() => {
    if (!practiceAnalysis) return;
    if (lastSessionIdRef.current === practiceAnalysis.sessionId) return;
    lastSessionIdRef.current = practiceAnalysis.sessionId;
    setHasInteracted(true);

    setMessages((prev) => [
      ...prev,
      {
        id: `pa-${practiceAnalysis.sessionId}`,
        role: "assistant",
        inputMode: "text",
        createdAt: practiceAnalysis.completedAt,
        content: practiceAnalysis.summary,
        practiceAnalysis,
        followUps:
          practiceAnalysis.mismatches.length > 0
            ? [
                `How can I improve Step ${practiceAnalysis.mismatches[0].chapterIndex}?`,
                "Summarize the key focus cues",
              ]
            : ["Summarize all steps", "What should I practice next?"],
      },
    ]);
  }, [practiceAnalysis]);

  React.useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, isLoading, isAnalyzingPractice]);

  React.useEffect(() => {
    if (!plusMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        plusMenuRef.current &&
        !plusMenuRef.current.contains(e.target as Node)
      ) {
        setPlusMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlusMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [plusMenuOpen]);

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
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }

    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
  }, []);

  React.useEffect(() => {
    return () => {
      cleanupAudioHardware();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [cleanupAudioHardware]);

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

  const stopSpeaking = React.useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceStatus("idle");
  }, []);

  const addImageFiles = React.useCallback(async (files: FileList | File[]) => {
    const incoming = Array.from(files).filter((f) =>
      f.type.startsWith("image/")
    );
    if (incoming.length === 0) return;

    setNotice(null);
    const prepared: AttachedImage[] = [];
    for (const file of incoming) {
      const dataUrl = await fileToCompressedDataUrl(file);
      prepared.push({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name || "image",
        dataUrl,
      });
    }

    setAttachedImages((prev) => {
      const next = [...prev, ...prepared];
      if (next.length > MAX_IMAGES) {
        setNotice(`Up to ${MAX_IMAGES} images can be attached at once.`);
      }
      return next.slice(0, MAX_IMAGES);
    });
  }, []);

  const removeAttachedImage = (id: string) => {
    setAttachedImages((prev) => prev.filter((img) => img.id !== id));
  };

  const sendMessage = React.useCallback(
    async (
      text: string,
      inputMode: "text" | "voice" = "text",
      imagesOverride?: AttachedImage[]
    ) => {
      const trimmed = text.trim();
      const imagesToSend = imagesOverride ?? attachedImages;
      if (!trimmed && imagesToSend.length === 0) return;
      if (isLoading) return;

      setHasInteracted(true);
      const imageUrls = imagesToSend.map((img) => img.dataUrl);
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: trimmed,
        inputMode,
        images: imageUrls.length > 0 ? imageUrls : undefined,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, userMsg]);
      if (inputMode === "text") setInput("");
      if (!imagesOverride) setAttachedImages([]);
      setNotice(null);
      setIsLoading(true);
      if (inputMode === "voice") setVoiceStatus("thinking");

      try {
        const res = await fetch("/api/ai/support", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId: video.id,
            message: trimmed,
            images: imageUrls,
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

        if (inputMode === "voice") {
          speakText(data.voiceSummary || replyText);
        }
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: "Network issue. Please try again.",
            inputMode,
            createdAt: new Date().toISOString(),
          },
        ]);
        if (inputMode === "voice") setVoiceStatus("idle");
      } finally {
        setIsLoading(false);
      }
    },
    [attachedImages, currentTime, isLoading, messages, speakText, video.id]
  );

  const finishVoiceCapture = React.useCallback(async () => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;

    const spokenFromSpeechApi = latestTranscriptRef.current.trim();
    const recorder = mediaRecorderRef.current;

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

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
    mediaRecorderRef.current = null;
    setInterimTranscript("");

    const deliverTranscript = async (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;
      if (input.trim()) {
        setInput((prev) => `${prev.trim()} ${clean}`);
        setVoiceStatus("idle");
      } else {
        await sendMessage(clean, "voice");
      }
    };

    if (spokenFromSpeechApi) {
      await deliverTranscript(spokenFromSpeechApi);
      isStoppingRef.current = false;
      return;
    }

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
          await deliverTranscript(data.transcript);
          isStoppingRef.current = false;
          return;
        }

        setVoiceStatus("idle");
        setNotice(
          data.reason === "no-api-key"
            ? "Speech-to-text unavailable offline. Type your question below."
            : "No speech detected. Try speaking closer to the mic."
        );
      } catch {
        setVoiceStatus("idle");
        setNotice("Could not transcribe audio clip.");
      }
    } else {
      setVoiceStatus("idle");
      setNotice("No audio captured. Tap Speak and talk into your microphone.");
    }

    isStoppingRef.current = false;
  }, [input, sendMessage]);

  const handleSpeakToggle = async () => {
    if (voiceStatus === "listening") {
      await finishVoiceCapture();
      return;
    }

    if (voiceStatus === "speaking") {
      stopSpeaking();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice("Microphone API unavailable in this browser.");
      return;
    }

    setNotice(null);
    latestTranscriptRef.current = "";
    setInterimTranscript("");
    audioChunksRef.current = [];
    isStoppingRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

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
            // Keep MediaRecorder running if SpeechRecognition fails
          };
          recognition.onend = () => {
            // User controls stop
          };

          recognitionRef.current = recognition;
          recognition.start();
        } catch {
          // Ignore SpeechRecognition start errors
        }
      }

      setVoiceStatus("listening");
    } catch (err) {
      cleanupAudioHardware();
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setNotice("Microphone permission denied in browser.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setNotice("No microphone device found.");
      } else {
        setNotice("Could not access microphone.");
      }
      setVoiceStatus("idle");
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.files;
    if (items && items.length > 0) {
      const hasImage = Array.from(items).some((f) =>
        f.type.startsWith("image/")
      );
      if (hasImage) {
        e.preventDefault();
        await addImageFiles(items);
      }
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      await addImageFiles(e.dataTransfer.files);
    }
  };

  const lastAssistantId = [...messages]
    .reverse()
    .find((m) => m.role === "assistant")?.id;

  const canSend =
    (input.trim().length > 0 || attachedImages.length > 0) && !isLoading;

  const mascotState: FrogMascotState =
    voiceStatus === "listening"
      ? "working"
      : isLoading || isAnalyzingPractice || voiceStatus === "thinking"
        ? "thinking"
        : voiceStatus === "speaking"
          ? "done"
          : notice
            ? "limit"
            : "idle";

  const isInitialView =
    !hasInteracted &&
    messages.length <= 1 &&
    !isLoading &&
    !isAnalyzingPractice &&
    voiceStatus === "idle";

  const mascotStatusLabel = MASCOT_STATUS_LABELS[mascotState] ?? null;

  return (
    <section aria-labelledby="ai-support-heading" className="h-full min-h-0">
      <Card className="relative flex h-full min-h-0 flex-col overflow-hidden border-slate-200/90 bg-white shadow-sm">
        {/* Minimal Title-Only Header; Top-Right AI Bot appears after prompt/change */}
        <header className="flex min-h-[46px] shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 py-2">
          <h2
            id="ai-support-heading"
            className="text-sm font-semibold tracking-tight text-slate-950"
          >
            AI Support
          </h2>

          <AnimatePresence>
            {!isInitialView && (
              <motion.div
                initial={{ opacity: 0, scale: 0.75, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.75 }}
                transition={{ duration: 0.2 }}
                className="flex items-center gap-1.5"
              >
                {mascotStatusLabel && (
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                    {mascotStatusLabel}
                  </span>
                )}
                <FrogMascotDemo
                  embedded
                  name="Voice AI"
                  size={44}
                  showTag={false}
                  statusLabels={MASCOT_STATUS_LABELS}
                  state={mascotState}
                  showFocusButton={false}
                  className="w-auto"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        {/* Scrollable Chat Stream / Centered Initial AI Bot View */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-y-auto bg-white px-3.5 py-4"
        >
          {isInitialView ? (
            <motion.div
              key="initial-bot-center"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className="flex h-full min-h-[260px] flex-col items-center justify-center gap-4 px-2 text-center"
            >
              <FrogMascotDemo
                embedded
                name="Voice AI"
                size={140}
                showTag={false}
                statusLabels={MASCOT_STATUS_LABELS}
                state={mascotState}
                showFocusButton={false}
              />

              <div className="max-w-[260px] space-y-2.5">
                <p className="text-xs leading-relaxed text-slate-500">
                  {messages[0]?.content}
                </p>

                {messages[0]?.followUps && messages[0].followUps.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {messages[0].followUps.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendMessage(q, "text", [])}
                        className="rounded-full border border-slate-200/90 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ) : (
            <div className="space-y-4">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const showFollowUps =
                !isUser &&
                msg.id === lastAssistantId &&
                msg.followUps &&
                msg.followUps.length > 0 &&
                !isLoading;

              return (
                <motion.div
                  key={msg.id}
                  initial={
                    msg.id.startsWith("welcome") ? false : { opacity: 0, y: 6 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className={cn(
                    "flex flex-col gap-1.5",
                    isUser ? "items-end" : "items-start"
                  )}
                >
                  {isUser && msg.images && msg.images.length > 0 && (
                    <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5">
                      {msg.images.map((src, idx) => (
                        <img
                          key={`${msg.id}-img-${idx}`}
                          src={src}
                          alt={`Uploaded attachment ${idx + 1}`}
                          className="h-20 w-20 rounded-xl border border-slate-200 object-cover shadow-xs"
                        />
                      ))}
                    </div>
                  )}

                  {msg.content && (
                    <div
                      className={cn(
                        "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
                        isUser
                          ? "rounded-br-sm bg-slate-950 text-white"
                          : "rounded-bl-sm border border-slate-200/80 bg-slate-50/80 text-slate-800"
                      )}
                    >
                      <div className="whitespace-pre-line">
                        {msg.content.replace(/\*\*/g, "")}
                      </div>

                      {!isUser && msg.practiceAnalysis && (
                        <div className="mt-3 space-y-2.5 border-t border-slate-200/80 pt-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Practice Analysis
                            </span>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                                getRatingBadgeClasses(
                                  msg.practiceAnalysis.overallRating
                                )
                              )}
                            >
                              {msg.practiceAnalysis.overallScore}% ·{" "}
                              {formatRatingLabel(
                                msg.practiceAnalysis.overallRating
                              )}
                            </span>
                          </div>

                          {msg.practiceAnalysis.mismatches.length > 0 && (
                            <div className="space-y-2">
                              {msg.practiceAnalysis.mismatches.map((m) => (
                                <div
                                  key={m.id}
                                  className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onSeek(m.timestamp)}
                                      className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 cursor-pointer tabular-nums"
                                    >
                                      {formatTimestamp(m.timestamp)} · Step{" "}
                                      {m.chapterIndex}
                                    </button>
                                    <span className="text-[11px] font-semibold text-amber-700 tabular-nums">
                                      {m.alignmentScore}% match
                                    </span>
                                  </div>

                                  <p className="text-xs font-medium text-slate-800">
                                    {m.issue}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    Tip: {m.suggestion}
                                  </p>

                                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() => onSeek(m.timestamp)}
                                      className="group overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-left cursor-pointer"
                                    >
                                      <img
                                        src={m.webcamSnapshot}
                                        alt={`Webcam practice at ${formatTimestamp(m.timestamp)}`}
                                        className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                                      />
                                      <div className="px-1.5 py-1 text-[10px] font-semibold text-slate-600">
                                        Your Practice
                                      </div>
                                    </button>

                                    {m.videoSnapshot && (
                                      <button
                                        type="button"
                                        onClick={() => onSeek(m.timestamp)}
                                        className="group overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-left cursor-pointer"
                                      >
                                        <img
                                          src={m.videoSnapshot}
                                          alt={`Therapy video at ${formatTimestamp(m.timestamp)}`}
                                          className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                                        />
                                        <div className="px-1.5 py-1 text-[10px] font-semibold text-slate-600">
                                          Video ({formatTimestamp(m.timestamp)})
                                        </div>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {!isUser && msg.citations && msg.citations.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2">
                          {msg.citations.map((c, idx) => (
                            <button
                              key={`${msg.id}-cite-${idx}`}
                              type="button"
                              onClick={() => onSeek(c.timestamp)}
                              className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700 cursor-pointer tabular-nums"
                            >
                              {formatTimestamp(c.timestamp)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {showFollowUps && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {msg.followUps!.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => sendMessage(q, "text", [])}
                          className="rounded-full border border-slate-200/90 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 cursor-pointer"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })}

            {(isLoading || isAnalyzingPractice) && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-600">
                  {isAnalyzingPractice && (
                    <span>Analyzing practice session</span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                  </span>
                </div>
              </div>
            )}
            </div>
          )}
        </div>

        {/* Bottom Prompt Composer Bar */}
        <footer className="shrink-0 border-t border-slate-200/80 bg-white p-3">
          {notice && (
            <p className="mb-2 px-1 text-[11px] font-medium text-amber-700">
              {notice}
            </p>
          )}

          {voiceStatus === "listening" && (
            <div className="mb-2 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-[11px] font-medium text-rose-700">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                Listening…
              </span>
              <span className="tabular-nums">
                {formatTimestamp(recordingSeconds)}
              </span>
            </div>
          )}

          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={async (e) => {
              if (e.target.files?.length) {
                await addImageFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={async (e) => {
              if (e.target.files?.length) {
                await addImageFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input, "text");
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              "relative rounded-2xl border bg-slate-50/60 transition-all focus-within:border-slate-400 focus-within:bg-white focus-within:shadow-xs",
              isDragging
                ? "border-indigo-400 bg-indigo-50/40 ring-2 ring-indigo-500/15"
                : "border-slate-200"
            )}
          >
            {/* Attached Image Previews */}
            {attachedImages.length > 0 && (
              <div className="flex flex-wrap gap-2 px-3 pt-2.5">
                {attachedImages.map((img) => (
                  <div key={img.id} className="group relative">
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="h-14 w-14 rounded-xl border border-slate-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeAttachedImage(img.id)}
                      aria-label={`Remove ${img.name}`}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:bg-slate-950 hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <Textarea
              ref={textareaRef}
              value={
                voiceStatus === "listening" && interimTranscript
                  ? `${input ? `${input} ` : ""}${interimTranscript}`
                  : input
              }
              onChange={(e) => setInput(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(input, "text");
                }
              }}
              placeholder={
                voiceStatus === "listening"
                  ? "Listening… speak now"
                  : "Message AI Support…"
              }
              rows={1}
              className="min-h-[40px] max-h-[112px] w-full resize-none border-0 bg-transparent px-3.5 pt-2.5 pb-1 text-[13px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus-visible:ring-0"
            />

            {/* Bottom Controls Row: + Image Dropdown (Left) | Speak & Send (Right) */}
            <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
              <div ref={plusMenuRef} className="relative">
                <button
                  type="button"
                  aria-label="Attach image"
                  aria-expanded={plusMenuOpen}
                  onClick={() => setPlusMenuOpen((v) => !v)}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border transition cursor-pointer",
                    plusMenuOpen
                      ? "border-slate-300 bg-slate-100 text-slate-950"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                  )}
                >
                  <Plus
                    className={cn(
                      "h-4 w-4 transition-transform duration-150",
                      plusMenuOpen && "rotate-45"
                    )}
                  />
                </button>

                <AnimatePresence>
                  {plusMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.96 }}
                      transition={{ duration: 0.14 }}
                      role="menu"
                      className="absolute bottom-10 left-0 z-30 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          uploadInputRef.current?.click();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
                      >
                        <ImagePlus className="h-4 w-4 text-slate-500" />
                        <span>Upload image</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          cameraInputRef.current?.click();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
                      >
                        <Camera className="h-4 w-4 text-slate-500" />
                        <span>Take photo</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSpeakToggle}
                  disabled={voiceStatus === "thinking"}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition cursor-pointer disabled:pointer-events-none disabled:opacity-50",
                    voiceStatus === "listening"
                      ? "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      : voiceStatus === "speaking"
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                  )}
                >
                  {voiceStatus === "listening" ? (
                    <>
                      <Square className="h-3 w-3 fill-rose-600" />
                      <span>Stop</span>
                    </>
                  ) : voiceStatus === "speaking" ? (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Stop</span>
                    </>
                  ) : voiceStatus === "thinking" ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Wait</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" />
                      <span>Speak</span>
                    </>
                  )}
                </button>

                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label="Send message"
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-slate-950 px-3 text-xs font-medium text-white transition hover:bg-slate-800 disabled:pointer-events-none disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span>Send</span>
                </button>
              </div>
            </div>
          </form>
        </footer>
      </Card>
    </section>
  );
}
