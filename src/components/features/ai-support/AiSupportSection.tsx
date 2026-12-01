"use client";

import * as React from "react";
import dynamic from "next/dynamic";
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
import { AiSupportMessageItem } from "@/components/features/ai-support/AiSupportMessageItem";
import { useVoiceCapture } from "@/components/features/ai-support/useVoiceCapture";
import { Card } from "@/components/ui/card";
import type { FrogMascotState } from "@/components/ui/frog-mascot";
import { LiquidFlipText } from "@/components/ui/liquid-text";
import { Textarea } from "@/components/ui/textarea";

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
import { formatTimestamp } from "@/shared/utils/format";
import { compressImageFile } from "@/client/media/image-compress";

interface AiSupportSectionProps {
  video: VideoRecord;
  currentTime: number;
  onSeek: (timestamp: number) => void;
  practiceAnalysis?: LivePracticeAnalysis | null;
  isAnalyzingPractice?: boolean;
  practiceCheckAlert?: PracticeCheckAlert | null;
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

  const [messages, setMessages] = React.useState<ChatMessage[]>([]);

  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const plusMenuRef = React.useRef<HTMLDivElement | null>(null);
  const uploadInputRef = React.useRef<HTMLInputElement | null>(null);
  const cameraInputRef = React.useRef<HTMLInputElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const lastSessionIdRef = React.useRef<string | null>(null);
  const lastAlertIdRef = React.useRef<string | null>(null);

  const speakRef = React.useRef<(text: string) => void>(() => undefined);
  const setVoiceStatusRef = React.useRef<
    (status: "idle" | "listening" | "thinking" | "speaking") => void
  >(() => undefined);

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
            history: messages.slice(-8).map((m) => ({
              role: m.role,
              content: m.content,
            })),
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

        if (inputMode === "voice") {
          speakRef.current(data.voiceSummary || replyText);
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
        if (inputMode === "voice") setVoiceStatusRef.current("idle");
      } finally {
        setIsLoading(false);
      }
    },
    [attachedImages, currentTime, isLoading, messages, practiceAnalysis, video.id]
  );

  const handleVoiceTranscript = React.useCallback(
    async (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;
      if (input.trim()) {
        setInput((prev) => `${prev.trim()} ${clean}`);
        setVoiceStatusRef.current("idle");
      } else {
        await sendMessage(clean, "voice");
      }
    },
    [input, sendMessage]
  );

  const {
    voiceStatus,
    setVoiceStatus,
    interimTranscript,
    recordingSeconds,
    speakText,
    toggleSpeak,
  } = useVoiceCapture({
    onTranscriptReady: handleVoiceTranscript,
    onNotice: setNotice,
  });

  speakRef.current = speakText;
  setVoiceStatusRef.current = setVoiceStatus;

  React.useEffect(() => {
    setMessages([]);
    setHasInteracted(false);
    lastSessionIdRef.current = null;
    lastAlertIdRef.current = null;
  }, [video.id]);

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
  }, [practiceCheckAlert]);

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
                "Compare my webcam elements with the video",
                "Summarize my webcam practice score",
              ]
            : [
                "Summarize this video's steps",
                "What happened in my webcam practice?",
              ],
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
    messages.length === 0 &&
    !isLoading &&
    !isAnalyzingPractice &&
    voiceStatus === "idle";

  const mascotStatusLabel = MASCOT_STATUS_LABELS[mascotState] ?? null;

  return (
    <section aria-labelledby="ai-support-heading" className="h-full min-h-0">
      <Card className="relative flex h-full min-h-0 flex-col overflow-hidden border-slate-200/90 bg-white">
        <header className="flex min-h-[48px] shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 py-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
            <h2
              id="ai-support-heading"
              className="font-display text-sm font-semibold tracking-tight text-slate-950"
            >
              AI Support
            </h2>
          </div>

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
                <FrogMascotStage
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

        <div
          ref={scrollContainerRef}
          className="min-h-0 flex-1 overflow-y-auto bg-white px-3.5 py-4"
        >
          {isInitialView ? (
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

        <footer className="shrink-0 border-t border-slate-200/80 bg-white p-3">
          {notice && (
            <p
              role="status"
              aria-live="polite"
              className="mb-2 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] font-medium text-amber-800"
            >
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
                  onClick={() => void toggleSpeak()}
                  disabled={voiceStatus === "thinking"}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-50",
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
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-slate-950 px-3 text-xs font-medium text-white transition hover:bg-slate-800 disabled:pointer-events-none disabled:opacity-35"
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
