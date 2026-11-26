"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AudioLines,
  Bot,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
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

const VOICE_BARS = [0.35, 0.75, 0.5, 0.95, 0.6, 0.85, 0.45, 0.9, 0.55, 0.7];

export function AiSupportSection({
  video,
  currentTime,
  onSeek,
}: AiSupportSectionProps) {
  const [mode, setMode] = React.useState<SupportMode>("chat");
  const [input, setInput] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [autoSpeak, setAutoSpeak] = React.useState(true);
  const [voiceStatus, setVoiceStatus] = React.useState<VoiceStatus>("idle");
  const [interimTranscript, setInterimTranscript] = React.useState("");
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const [voiceNotice, setVoiceNotice] = React.useState<string | null>(null);

  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);
  const latestTranscriptRef = React.useRef<string>("");
  const bottomRef = React.useRef<HTMLDivElement | null>(null);

  const [messages, setMessages] = React.useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      role: "assistant",
      inputMode: "text",
      createdAt: new Date().toISOString(),
      content: `Ask about **"${video.title}"** (${video.chapters.length} steps) or switch to **Voice** mode.`,
      citations: video.chapters.slice(0, 3).map((c) => ({
        timestamp: c.startTime,
        label: `Step ${c.index}`,
        chapterId: c.id,
      })),
      followUps: ["Summarize all steps", "Current step", "List breakpoints"],
    },
  ]);

  React.useEffect(() => {
    setMessages([
      {
        id: `welcome-${video.id}`,
        role: "assistant",
        inputMode: "text",
        createdAt: new Date().toISOString(),
        content: `Ask about **"${video.title}"** (${video.chapters.length} steps) or switch to **Voice** mode.`,
        citations: video.chapters.slice(0, 3).map((c) => ({
          timestamp: c.startTime,
          label: `Step ${c.index}`,
          chapterId: c.id,
        })),
        followUps: ["Summarize all steps", "Current step", "List breakpoints"],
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

  React.useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakText = React.useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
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
      if (!trimmed || isLoading) return;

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
            content: "Network issue reaching AI Support.",
            inputMode,
            createdAt: new Date().toISOString(),
          },
        ]);
        if (inputMode === "voice") setVoiceStatus("idle");
      } finally {
        setIsLoading(false);
      }
    },
    [autoSpeak, currentTime, isLoading, messages, speakText, video.id]
  );

  const toggleVoiceCapture = () => {
    if (voiceStatus === "listening") {
      recognitionRef.current?.stop();
      return;
    }

    if (voiceStatus === "speaking") {
      stopSpeaking();
      return;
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

    if (!SpeechRec) {
      setVoiceNotice("Speech recognition unavailable in this browser. Use quick prompts or Chat mode.");
      return;
    }

    setVoiceNotice(null);
    latestTranscriptRef.current = "";
    setInterimTranscript("");

    const recognition = new SpeechRec();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript;
      }
      latestTranscriptRef.current = combined.trim();
      setInterimTranscript(combined.trim());
    };

    recognition.onerror = (event) => {
      setVoiceStatus("idle");
      setVoiceNotice(
        event.error === "not-allowed"
          ? "Microphone permission denied."
          : "Audio capture failed. Try again."
      );
    };

    recognition.onend = () => {
      const spoken = latestTranscriptRef.current.trim();
      setInterimTranscript("");
      if (spoken) {
        sendMessage(spoken, "voice");
      } else {
        setVoiceStatus("idle");
      }
    };

    recognitionRef.current = recognition;
    setVoiceStatus("listening");
    recognition.start();
  };

  return (
    <section aria-labelledby="ai-support-heading" className="mt-6">
      <Card className="border-slate-200 bg-white">
        <CardContent className="p-5">
          {/* Minimal Bold Header */}
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950 text-white">
                <Bot className="h-4 w-4" />
              </div>
              <h2
                id="ai-support-heading"
                className="text-base font-extrabold tracking-tight text-slate-950 sm:text-lg"
              >
                AI Chat &amp; Voice Support
              </h2>
              <Badge variant="default" className="tabular-nums">
                @ {formatTimestamp(currentTime)}
              </Badge>
            </div>

            <div className="relative inline-flex self-start rounded-full border border-slate-200 bg-slate-100 p-1">
              {(
                [
                  { id: "chat", label: "AI Chat", icon: MessageSquare },
                  { id: "voice", label: "Voice", icon: AudioLines },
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
                      "relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold transition-colors cursor-pointer",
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
          </div>

          <AnimatePresence mode="wait">
            {mode === "voice" ? (
              <motion.div
                key="voice-panel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12"
              >
                <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center lg:col-span-5">
                  <button
                    type="button"
                    onClick={toggleVoiceCapture}
                    aria-label={
                      voiceStatus === "listening"
                        ? "Stop voice recording"
                        : "Start voice support"
                    }
                    className={cn(
                      "flex h-20 w-20 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 cursor-pointer",
                      voiceStatus === "listening"
                        ? "border-rose-500 bg-rose-50 text-rose-600"
                        : voiceStatus === "speaking"
                          ? "border-indigo-500 bg-indigo-50 text-indigo-600"
                          : "border-slate-300 bg-white text-slate-950 shadow-sm"
                    )}
                  >
                    {voiceStatus === "thinking" ? (
                      <Loader2 className="h-7 w-7 animate-spin" />
                    ) : voiceStatus === "listening" ? (
                      <MicOff className="h-7 w-7" />
                    ) : voiceStatus === "speaking" ? (
                      <Volume2 className="h-7 w-7" />
                    ) : (
                      <Mic className="h-7 w-7" />
                    )}
                  </button>

                  <div className="my-3 flex h-8 items-center justify-center gap-1.5">
                    {VOICE_BARS.map((heightFactor, idx) => (
                      <motion.span
                        key={idx}
                        animate={{
                          height:
                            voiceStatus === "listening" || voiceStatus === "speaking"
                              ? [
                                  `${Math.round(heightFactor * 12)}px`,
                                  `${Math.round(heightFactor * 30)}px`,
                                  `${Math.round(heightFactor * 10)}px`,
                                ]
                              : "6px",
                        }}
                        transition={{
                          duration: 0.6,
                          repeat: Infinity,
                          delay: idx * 0.06,
                        }}
                        className={cn(
                          "w-1 rounded-full",
                          voiceStatus === "listening"
                            ? "bg-rose-500"
                            : voiceStatus === "speaking"
                              ? "bg-indigo-600"
                              : "bg-slate-300"
                        )}
                      />
                    ))}
                  </div>

                  <p className="text-sm font-bold text-slate-950">
                    {voiceStatus === "listening"
                      ? `Listening ${formatTimestamp(recordingSeconds)}`
                      : voiceStatus === "thinking"
                        ? "Thinking..."
                        : voiceStatus === "speaking"
                          ? "Speaking (tap to stop)"
                          : "Tap to speak"}
                  </p>
                  {interimTranscript && (
                    <p className="mt-1 text-xs font-medium text-slate-600">
                      {interimTranscript}
                    </p>
                  )}

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAutoSpeak((v) => !v)}
                      className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      {autoSpeak ? (
                        <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      Auto-speak: {autoSpeak ? "On" : "Off"}
                    </button>
                    {voiceStatus === "speaking" && (
                      <Button type="button" variant="outline" size="sm" onClick={stopSpeaking}>
                        Stop
                      </Button>
                    )}
                  </div>

                  {voiceNotice && (
                    <p className="mt-3 text-xs font-medium text-amber-700">
                      {voiceNotice}
                    </p>
                  )}
                </div>

                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:col-span-7">
                  <ScrollArea className="h-[230px] pr-2">
                    <div className="space-y-2.5">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={cn(
                            "rounded-xl px-3.5 py-2.5 text-xs sm:text-sm",
                            msg.role === "user"
                              ? "ml-8 bg-slate-950 font-medium text-white"
                              : "mr-4 border border-slate-200 bg-white font-medium text-slate-800"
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
                                  className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                                >
                                  <span className="tabular-nums">
                                    {formatTimestamp(c.timestamp)}
                                  </span>
                                  <span>{c.label}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                      <div ref={bottomRef} />
                    </div>
                  </ScrollArea>

                  <div className="flex flex-wrap gap-1.5 border-t border-slate-200 pt-2.5">
                    {["Summarize steps", "Current step", "Breakpoints"].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendMessage(prompt, "voice")}
                        className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="chat-panel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="mt-4 flex flex-col gap-3"
              >
                <ScrollArea className="h-[260px] rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="space-y-3">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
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
                                  className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                                >
                                  <span className="tabular-nums">
                                    {formatTimestamp(c.timestamp)}
                                  </span>
                                  <span>{c.label}</span>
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
                                className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}

                    {isLoading && (
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                        Thinking...
                      </div>
                    )}
                    <div ref={bottomRef} />
                  </div>
                </ScrollArea>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage(input, "text");
                  }}
                  className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-white p-2 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500"
                >
                  <Textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendMessage(input, "text");
                      }
                    }}
                    placeholder={`Ask about "${video.title}"...`}
                    className="min-h-[42px] resize-none border-0 bg-transparent px-2 py-1.5 text-sm focus-visible:ring-0"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => {
                      setMode("voice");
                      toggleVoiceCapture();
                    }}
                    aria-label="Voice input"
                    className="shrink-0"
                  >
                    <Mic className="h-4 w-4 text-indigo-600" />
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!input.trim() || isLoading}
                    className="h-9 shrink-0 px-4"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </Button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>
    </section>
  );
}
