"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowRight,
  ArrowUp,
  AudioLines,
  Camera,
  Check,
  Copy,
  FileText,
  ImagePlus,
  Loader2,
  MessageSquare,
  Mic,
  Plus,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { AiSupportMessageItem } from "@/components/features/ai-support/AiSupportMessageItem";
import { useVoiceCapture } from "@/components/features/ai-support/useVoiceCapture";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Card } from "@/components/ui/card";
import type { FrogMascotState } from "@/components/ui/frog-mascot";
import { LiquidFlipText } from "@/components/ui/liquid-text";
import { SiriWave } from "@/components/ui/siri-wave";
import { Textarea } from "@/components/ui/textarea";
import { PANEL_SWITCH_VARIANTS } from "@/shared/constants/motion";

const FrogMascotStage = dynamic(
  () =>
    import("@/components/ui/frog-mascot-stage").then(
      (mod) => mod.FrogMascotStage
    ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden
        className="h-11 w-11 animate-pulse rounded-full bg-slate-100"
      />
    ),
  }
);
import { MAX_CHAT_IMAGES } from "@/shared/constants/therapy";
import type {
  ChatMessage,
  LivePracticeAnalysis,
  PracticeCheckAlert,
  SupportCitation,
  VideoRecord,
} from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import { formatTimestamp, stripMarkdownBold } from "@/shared/utils/format";
import { compressImageFile } from "@/client/media/image-compress";

interface AiSupportSectionProps {
  video: VideoRecord;
  currentTime: number;
  onSeek: (timestamp: number) => void;
  practiceAnalysis?: LivePracticeAnalysis | null;
  isAnalyzingPractice?: boolean;
  practiceCheckAlert?: PracticeCheckAlert | null;
  videoCompletedNonce?: number;
}

interface AttachedImage {
  id: string;
  name: string;
  dataUrl: string;
}

const BOT_TAGLINES = [
  "Watch & Practice",
  "Step by Step",
  "Live Feedback",
  "Calm Guidance",
];

const MASCOT_STATUS_LABELS: Partial<Record<FrogMascotState, string | null>> = {
  idle: null,
  working: "Listening…",
  thinking: "Thinking…",
  done: "Speaking…",
  limit: "Notice",
};

export function AiSupportSection({
  video,
  currentTime,
  onSeek,
  practiceAnalysis,
  isAnalyzingPractice = false,
  practiceCheckAlert = null,
  videoCompletedNonce = 0,
}: AiSupportSectionProps) {
  const [input, setInput] = React.useState("");
  const [attachedImages, setAttachedImages] = React.useState<AttachedImage[]>(
    []
  );
  const [plusMenuOpen, setPlusMenuOpen] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = React.useState(false);
  const [liveVoiceOpen, setLiveVoiceOpen] = React.useState(false);
  const [transcriptOpen, setTranscriptOpen] = React.useState(false);
  const [copiedTranscript, setCopiedTranscript] = React.useState(false);

  const [messages, setMessages] = React.useState<ChatMessage[]>([]);

  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const plusMenuRef = React.useRef<HTMLDivElement | null>(null);
  const copyTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);
  const uploadInputRef = React.useRef<HTMLInputElement | null>(null);
  const cameraInputRef = React.useRef<HTMLInputElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const lastSessionIdRef = React.useRef<string | null>(null);
  const lastAlertIdRef = React.useRef<string | null>(null);
  const lastCompletedNonceRef = React.useRef(0);
  const liveVoiceOpenRef = React.useRef(false);
  liveVoiceOpenRef.current = liveVoiceOpen;
  const isLoadingRef = React.useRef(false);
  isLoadingRef.current = isLoading;
  const messagesRef = React.useRef<ChatMessage[]>([]);
  messagesRef.current = messages;

  const speakRef = React.useRef<(text: string) => void>(() => undefined);
  const setVoiceStatusRef = React.useRef<
    (status: "idle" | "listening" | "thinking" | "speaking") => void
  >(() => undefined);
  const liveSessionActiveRef = React.useRef(false);

  const sendMessage = React.useCallback(
    async (
      text: string,
      inputMode: "text" | "voice" = "text",
      imagesOverride?: AttachedImage[]
    ) => {
      const trimmed = text.trim();
      const imagesToSend = imagesOverride ?? attachedImages;
      if (!trimmed && imagesToSend.length === 0) return;
      if (isLoadingRef.current) return;

      setHasInteracted(true);
      isLoadingRef.current = true;
      const imageUrls = imagesToSend.map((img) => img.dataUrl);
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: trimmed,
        inputMode,
        images: imageUrls.length > 0 ? imageUrls : undefined,
        createdAt: new Date().toISOString(),
      };

      const historySnapshot = messagesRef.current.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      setMessages((prev) => [...prev, userMsg]);
      if (inputMode === "text") setInput("");
      if (!imagesOverride) setAttachedImages([]);
      setNotice(null);
      setIsLoading(true);
      if (inputMode === "voice") setVoiceStatusRef.current("thinking");

      try {
        const res = await fetch("/api/ai/support", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId: video.id,
            message: trimmed,
            images: imageUrls,
            currentTime,
            history: historySnapshot,
            practiceSession: practiceAnalysis
              ? {
                  overallScore: practiceAnalysis.overallScore,
                  overallRating: practiceAnalysis.overallRating,
                  summary: practiceAnalysis.summary,
                  improvementPoints: practiceAnalysis.improvementPoints,
                  checkpoints: practiceAnalysis.mismatches.map((m) => ({
                    timestamp: m.timestamp,
                    chapterIndex: m.chapterIndex,
                    chapterTitle: m.chapterTitle,
                    breakpointLabel: m.breakpointLabel,
                    alignmentScore: m.alignmentScore,
                    visualMatchScore: m.visualMatchScore,
                    ragSimilarityScore: m.ragSimilarityScore,
                    videoMovement: m.videoMovement,
                    webcamMovement: m.webcamMovement,
                    matchedElements: m.matchedElements,
                    missingElements: m.missingElements,
                    issue: m.issue,
                    improvementPoints: m.improvementPoints,
                  })),
                }
              : undefined,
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

        if (inputMode === "voice" || liveVoiceOpenRef.current) {
          speakRef.current(data.voiceSummary || replyText);
        }
      } catch {
        const errReply = "Network issue. Please try again.";
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: errReply,
            inputMode,
            createdAt: new Date().toISOString(),
          },
        ]);
        if (inputMode === "voice" && liveSessionActiveRef.current) {
          speakRef.current(errReply);
        } else if (inputMode === "voice") {
          setVoiceStatusRef.current("idle");
        }
      } finally {
        isLoadingRef.current = false;
        setIsLoading(false);
      }
    },
    [attachedImages, currentTime, practiceAnalysis, video.id]
  );

  const handleVoiceTranscript = React.useCallback(
    async (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;
      if (input.trim() && !liveVoiceOpenRef.current) {
        setInput((prev) => `${prev.trim()} ${clean}`);
        setVoiceStatusRef.current("idle");
      } else {
        await sendMessage(clean, "voice");
      }
    },
    [input, sendMessage]
  );

  const {
    liveSessionActive,
    voiceStatus,
    setVoiceStatus,
    interimTranscript,
    recordingSeconds,
    activeStream,
    speakText,
    stopVoiceSession,
    toggleSpeak,
  } = useVoiceCapture({
    onTranscriptReady: handleVoiceTranscript,
    onNotice: setNotice,
  });

  liveSessionActiveRef.current = liveSessionActive;
  speakRef.current = speakText;
  setVoiceStatusRef.current = setVoiceStatus;

  React.useEffect(() => {
    setMessages([]);
    setHasInteracted(false);
    setLiveVoiceOpen(false);
    setTranscriptOpen(false);
    lastSessionIdRef.current = null;
    lastAlertIdRef.current = null;
    lastCompletedNonceRef.current = 0;
    stopVoiceSession();
  }, [video.id, stopVoiceSession]);

  React.useEffect(() => {
    if (!practiceCheckAlert) return;
    if (lastAlertIdRef.current === practiceCheckAlert.id) return;
    lastAlertIdRef.current = practiceCheckAlert.id;
    setHasInteracted(true);

    setMessages((prev) => [
      ...prev,
      {
        id: `chk-${practiceCheckAlert.id}`,
        role: "assistant",
        inputMode: "text",
        createdAt: new Date().toISOString(),
        content: practiceCheckAlert.message,
        followUps: practiceCheckAlert.followUps,
      },
    ]);

    if (liveVoiceOpenRef.current) {
      speakRef.current(practiceCheckAlert.message);
    }
  }, [practiceCheckAlert]);

  React.useEffect(() => {
    if (!practiceAnalysis) return;
    if (lastSessionIdRef.current === practiceAnalysis.sessionId) return;
    lastSessionIdRef.current = practiceAnalysis.sessionId;
    setHasInteracted(true);
    setLiveVoiceOpen(true);
    setTranscriptOpen(false);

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
                "How can I improve my practice alignment?",
                "Compare my webcam elements with the video",
                "Summarize my webcam practice score",
              ]
            : [
                `Summarize "${video.title}"`,
                "What happened in my webcam practice?",
              ],
      },
    ]);

    const tip = practiceAnalysis.improvementPoints?.[0] ?? "";
    const firstMistake = practiceAnalysis.mismatches?.[0]?.issue ?? "";
    const matchIntro = `${Math.round(practiceAnalysis.overallScore)}% match.`;
    speakRef.current(
      `${matchIntro} ${practiceAnalysis.summary} ${firstMistake && !practiceAnalysis.summary.includes(firstMistake) ? firstMistake : tip}`.trim()
    );
  }, [practiceAnalysis]);

  // Open Live Voice automatically when the therapy video ends; speaks completion if watch-only
  React.useEffect(() => {
    if (videoCompletedNonce === 0) return;
    if (lastCompletedNonceRef.current === videoCompletedNonce) return;
    lastCompletedNonceRef.current = videoCompletedNonce;
    setLiveVoiceOpen(true);
    setTranscriptOpen(false);

    const timer = window.setTimeout(() => {
      if (isAnalyzingPractice || lastSessionIdRef.current) return;
      const completionMsg = `You finished watching "${video.title}". Ask me anything about this lesson.`;
      setHasInteracted(true);
      setMessages((prev) => [
        ...prev,
        {
          id: `done-${video.id}-${videoCompletedNonce}`,
          role: "assistant",
          inputMode: "text",
          createdAt: new Date().toISOString(),
          content: completionMsg,
          followUps: [`Summarize "${video.title}"`, "What should I focus on?"],
        },
      ]);
      speakRef.current(completionMsg);
    }, 360);

    return () => window.clearTimeout(timer);
  }, [videoCompletedNonce, isAnalyzingPractice, video.id, video.title]);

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

  const addImageFiles = React.useCallback(async (files: FileList | File[]) => {
    const incoming = Array.from(files).filter((f) =>
      f.type.startsWith("image/")
    );
    if (incoming.length === 0) return;

    setNotice(null);
    const prepared: AttachedImage[] = [];
    for (const file of incoming) {
      const dataUrl = await compressImageFile(file, {
        mode: "fit",
        targetSize: 1024,
        quality: 0.82,
      });
      prepared.push({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name || "image",
        dataUrl,
      });
    }

    setAttachedImages((prev) => {
      const next = [...prev, ...prepared];
      if (next.length > MAX_CHAT_IMAGES) {
        setNotice(`Up to ${MAX_CHAT_IMAGES} images can be attached at once.`);
      }
      return next.slice(0, MAX_CHAT_IMAGES);
    });
  }, []);

  const removeAttachedImage = (id: string) => {
    setAttachedImages((prev) => prev.filter((img) => img.id !== id));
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

  const lastAssistantMsg = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");
  const lastAssistantId = lastAssistantMsg?.id;
  const lastVoiceUserMsg = [...messages]
    .reverse()
    .find((m) => m.role === "user" && m.inputMode === "voice");
  const snapshotMessage = [...messages]
    .reverse()
    .find(
      (m) =>
        m.role === "assistant" &&
        m.practiceAnalysis &&
        m.practiceAnalysis.mismatches.length > 0
    );
  const sharedSnapshotsCount =
    snapshotMessage?.practiceAnalysis?.mismatches.length ?? 0;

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

  const liveWaveStatus =
    isAnalyzingPractice || isLoading ? "thinking" : voiceStatus;

  const isInitialView =
    !hasInteracted &&
    messages.length === 0 &&
    !isLoading &&
    !isAnalyzingPractice;

  const handleToggleLiveVoice = () => {
    if (liveVoiceOpen) {
      stopVoiceSession();
      setLiveVoiceOpen(false);
    } else {
      setTranscriptOpen(false);
      setLiveVoiceOpen(true);
    }
  };

  const handleViewSnapshots = () => {
    stopVoiceSession();
    setTranscriptOpen(false);
    setLiveVoiceOpen(false);
    setHasInteracted(true);
    window.setTimeout(() => {
      const container = scrollContainerRef.current;
      if (!container) return;
      const target = container.querySelector<HTMLElement>(
        '[data-snapshot-proof="true"]'
      );
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else {
        container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
      }
    }, 80);
  };

  const handleCopyTranscript = async () => {
    const lines = messages
      .filter((m) => m.content.trim())
      .map((m) => {
        const who =
          m.role === "user"
            ? m.inputMode === "voice"
              ? "You (Voice)"
              : "You"
            : "AI Support";
        return `${who}: ${stripMarkdownBold(m.content)}`;
      })
      .join("\n\n");
    if (!lines) return;
    try {
      await navigator.clipboard.writeText(lines);
      setCopiedTranscript(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedTranscript(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section aria-labelledby="ai-support-heading" className="h-full min-h-0">
      <Card className="relative flex h-full min-h-0 flex-col overflow-hidden border-slate-200/90 bg-white">
        <header className="flex min-h-[48px] shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-3.5 py-2">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                liveVoiceOpen ? "animate-pulse bg-indigo-600" : "bg-emerald-500"
              )}
              aria-hidden
            />
            <h2
              id="ai-support-heading"
              className="font-display text-sm font-semibold tracking-tight text-slate-950"
            >
              {liveVoiceOpen ? "Live Voice" : "AI Support"}
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setTranscriptOpen((v) => !v)}
                aria-pressed={transcriptOpen}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold transition",
                  transcriptOpen
                    ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                )}
              >
                <FileText className="h-3 w-3" />
                <span>Transcript</span>
              </button>
            )}

            {!liveVoiceOpen && !isInitialView && (
              <FrogMascotStage
                embedded
                name="Voice AI"
                size={38}
                showTag={false}
                statusLabels={MASCOT_STATUS_LABELS}
                state={mascotState}
                showFocusButton={false}
                className="w-auto"
              />
            )}
          </div>
        </header>

        {liveVoiceOpen && !transcriptOpen && sharedSnapshotsCount > 0 && (
          <div
            role="status"
            className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-200/90 bg-amber-50/90 px-3.5 py-2 text-xs text-amber-950"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Camera className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span className="truncate font-medium">
                AI shared {sharedSnapshotsCount} practice{" "}
                {sharedSnapshotsCount === 1 ? "snapshot" : "snapshots"}
              </span>
            </div>
            <button
              type="button"
              onClick={handleViewSnapshots}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-amber-900 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-slate-950"
            >
              <span>View Snapshots</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}

        <div
          ref={scrollContainerRef}
          className="min-h-0 flex-1 overflow-y-auto bg-white px-3.5 py-4"
        >
          {transcriptOpen ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                <span className="text-xs font-semibold text-slate-800">
                  Voice &amp; Chat Transcript ({messages.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyTranscript()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-950"
                  >
                    {copiedTranscript ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTranscriptOpen(false)}
                    className="cursor-pointer rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-950"
                  >
                    Back
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {messages.map((m) => (
                  <div
                    key={`tr-${m.id}`}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      <span>
                        {m.role === "user"
                          ? m.inputMode === "voice"
                            ? "You (Voice)"
                            : "You"
                          : "AI Support"}
                      </span>
                      <div className="flex items-center gap-2">
                        {m.role === "assistant" && (
                          <button
                            type="button"
                            onClick={() =>
                              speakText(stripMarkdownBold(m.content))
                            }
                            className="inline-flex cursor-pointer items-center gap-0.5 text-indigo-600 hover:text-indigo-800"
                          >
                            <Volume2 className="h-3 w-3" />
                            <span>Listen</span>
                          </button>
                        )}
                        <span className="font-normal tabular-nums text-slate-400">
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                    <p className="whitespace-pre-line leading-relaxed text-slate-800">
                      {stripMarkdownBold(m.content)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : liveVoiceOpen ? (
            <motion.div
              key="live-voice-stage"
              variants={PANEL_SWITCH_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="flex min-h-full w-full flex-col items-center justify-center gap-4 py-4 text-center"
            >
              <SiriWave
                status={liveWaveStatus}
                mediaStream={activeStream}
                className="h-44 sm:h-48"
              />

              <div className="w-full space-y-2.5 px-1">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-700 tabular-nums">
                  {liveSessionActive && (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  )}
                  {isAnalyzingPractice
                    ? "Reviewing your practice…"
                    : voiceStatus === "listening"
                      ? `Listening… ${formatTimestamp(recordingSeconds)}`
                      : voiceStatus === "thinking" || isLoading
                        ? "Thinking…"
                        : voiceStatus === "speaking"
                          ? "AI Speaking…"
                          : liveSessionActive
                            ? "Live Session Active"
                            : "Live Voice Ready"}
                </span>

                {voiceStatus === "listening" && interimTranscript.trim() ? (
                  <p className="rounded-xl border border-rose-200/80 bg-rose-50/60 px-3 py-2 text-xs leading-relaxed text-slate-800">
                    <span className="mr-1 font-semibold text-rose-700">
                      You:
                    </span>
                    {interimTranscript}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {lastVoiceUserMsg && (
                      <p className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-left text-xs leading-relaxed text-slate-700">
                        <span className="mr-1 font-semibold text-slate-900">
                          You:
                        </span>
                        {stripMarkdownBold(lastVoiceUserMsg.content)}
                      </p>
                    )}
                    {lastAssistantMsg && (
                      <p className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-left text-xs leading-relaxed text-slate-800">
                        <span className="mr-1 font-semibold text-indigo-700">
                          AI:
                        </span>
                        {stripMarkdownBold(lastAssistantMsg.content)}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          ) : isInitialView ? (
            <motion.div
              key="initial-bot-center"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 px-2 text-center"
            >
              <FrogMascotStage
                embedded
                name="Voice AI"
                size={140}
                showTag={false}
                statusLabels={MASCOT_STATUS_LABELS}
                state={mascotState}
                showFocusButton={false}
              />
              <LiquidFlipText texts={BOT_TAGLINES} />
            </motion.div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => (
                <AiSupportMessageItem
                  key={msg.id}
                  message={msg}
                  showFollowUps={
                    msg.role === "assistant" &&
                    msg.id === lastAssistantId &&
                    Boolean(msg.followUps?.length) &&
                    !isLoading
                  }
                  onSeek={onSeek}
                  onSelectFollowUp={(q) => void sendMessage(q, "text", [])}
                  onSpeak={(text) => speakText(text)}
                />
              ))}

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

        {liveVoiceOpen && !transcriptOpen ? (
          <footer className="shrink-0 border-t border-slate-200/80 bg-white px-3.5 py-3">
            <AlertBanner
              variant="warning"
              message={notice}
              onDismiss={() => setNotice(null)}
              className="mb-2.5 px-3 py-1.5 text-[11px]"
            />
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void toggleSpeak()}
                disabled={
                  voiceStatus === "thinking" ||
                  isLoading ||
                  isAnalyzingPractice
                }
                className={cn(
                  "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-5 text-xs font-semibold transition disabled:pointer-events-none disabled:opacity-50",
                  voiceStatus === "speaking"
                    ? "bg-indigo-600 text-white hover:bg-indigo-700"
                    : liveSessionActive
                      ? "bg-rose-600 text-white hover:bg-rose-700"
                      : "bg-slate-950 text-white hover:bg-indigo-600"
                )}
              >
                {voiceStatus === "speaking" ? (
                  <>
                    <Volume2 className="h-4 w-4" />
                    <span>
                      {liveSessionActive ? "Tap to Interrupt" : "Stop Speaking"}
                    </span>
                  </>
                ) : voiceStatus === "thinking" ||
                  isLoading ||
                  isAnalyzingPractice ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Please Wait</span>
                  </>
                ) : liveSessionActive ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-white" />
                    <span>End Live</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    <span>Tap to Speak</span>
                  </>
                )}
              </button>

              {liveSessionActive && voiceStatus === "speaking" && (
                <button
                  type="button"
                  onClick={stopVoiceSession}
                  className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  <Square className="h-3 w-3 fill-rose-600" />
                  <span>End Live</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleLiveVoice}
                className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Normal Chat</span>
              </button>
            </div>
          </footer>
        ) : !liveVoiceOpen && (
        <footer className="shrink-0 border-t border-slate-200/80 bg-white p-3">
          <AlertBanner
            variant="warning"
            message={notice}
            onDismiss={() => setNotice(null)}
            className="mb-2 px-3 py-1.5 text-[11px]"
          />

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
              void sendMessage(input, "text");
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              "relative rounded-2xl border bg-slate-50/60 transition-all focus-within:border-slate-400 focus-within:bg-white",
              isDragging
                ? "border-indigo-400 bg-indigo-50/40 ring-2 ring-indigo-500/15"
                : "border-slate-200"
            )}
          >
            {attachedImages.length > 0 && (
              <div className="flex flex-wrap gap-2 px-3 pt-2.5">
                {attachedImages.map((img) => (
                  <div key={img.id} className="group relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="h-14 w-14 rounded-xl border border-slate-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeAttachedImage(img.id)}
                      aria-label={`Remove ${img.name}`}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-950 hover:text-white"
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
                  void sendMessage(input, "text");
                }
              }}
              placeholder={
                voiceStatus === "listening"
                  ? "Listening… speak now"
                  : "Message AI Support…"
              }
              rows={1}
              className="min-h-[40px] max-h-[112px] w-full resize-none border-0 bg-transparent px-3.5 pb-1 pt-2.5 text-[13px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus-visible:ring-0"
            />

            <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
              <div ref={plusMenuRef} className="relative">
                <button
                  type="button"
                  aria-label="Attach image"
                  aria-expanded={plusMenuOpen}
                  onClick={() => setPlusMenuOpen((v) => !v)}
                  className={cn(
                    "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition",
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
                      className="absolute bottom-10 left-0 z-30 w-44 rounded-xl border border-slate-200 bg-white p-1.5"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          uploadInputRef.current?.click();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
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
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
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
                  onClick={handleToggleLiveVoice}
                  aria-pressed={liveVoiceOpen}
                  aria-label="Toggle live voice chat"
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition",
                    liveVoiceOpen
                      ? "border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                      : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700"
                  )}
                >
                  <AudioLines className="h-3.5 w-3.5" />
                  <span>Live</span>
                </button>

                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label="Send message"
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-slate-950 px-3 text-xs font-medium text-white transition hover:bg-slate-800 disabled:pointer-events-none disabled:opacity-35"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span>Send</span>
                </button>
              </div>
            </div>
          </form>
        </footer>
        )}
      </Card>
    </section>
  );
}
