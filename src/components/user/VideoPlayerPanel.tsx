"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  Maximize2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/tooltip";
import {
  buildLocalPracticeAnalysis,
  captureLivePracticeSample,
  type FrameCaptureContext,
  type LiveFrameSample,
} from "@/lib/live-practice-analyzer";
import type { Chapter, LivePracticeAnalysis, VideoRecord } from "@/lib/types";
import { cn, formatTimestamp } from "@/lib/utils";

interface VideoPlayerPanelProps {
  video: VideoRecord;
  currentTime: number;
  activeChapter: Chapter | undefined;
  seekRequest: { time: number; nonce: number } | null;
  onTimeUpdate: (time: number) => void;
  onSeek: (time: number) => void;
  onStartPractice?: () => void;
  onPracticeSessionComplete?: (analysis: LivePracticeAnalysis) => void;
  onPracticeAnalyzingChange?: (analyzing: boolean) => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

export function VideoPlayerPanel({
  video,
  currentTime,
  activeChapter,
  seekRequest,
  onTimeUpdate,
  onSeek,
  onStartPractice,
  onPracticeSessionComplete,
  onPracticeAnalyzingChange,
}: VideoPlayerPanelProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const webcamVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const webcamStreamRef = React.useRef<MediaStream | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const progressBarRef = React.useRef<HTMLDivElement | null>(null);

  const liveSamplesRef = React.useRef<LiveFrameSample[]>([]);
  const frameCtxRef = React.useRef<FrameCaptureContext>({
    prevWebcamPixels: null,
    prevVideoPixels: null,
  });
  const activeChapterRef = React.useRef<Chapter | undefined>(activeChapter);
  activeChapterRef.current = activeChapter;

  const [isLoadingMedia, setIsLoadingMedia] = React.useState(true);
  const [isBuffering, setIsBuffering] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [isMuted, setIsMuted] = React.useState(false);
  const [playbackRate, setPlaybackRate] = React.useState<number>(1);
  const [duration, setDuration] = React.useState<number>(video.duration || 1);
  const [hoveredPin, setHoveredPin] = React.useState<{
    label: string;
    time: number;
    percent: number;
  } | null>(null);

  // Audio/Video consent & live webcam practice state
  const [consentState, setConsentState] = React.useState<
    "pending" | "accepted" | "rejected"
  >("pending");
  const [showConsentModal, setShowConsentModal] = React.useState(false);
  const [consentError, setConsentError] = React.useState<string | null>(null);
  const [requestingMedia, setRequestingMedia] = React.useState(false);
  const [webcamStream, setWebcamStream] = React.useState<MediaStream | null>(
    null
  );
  const [liveAlignment, setLiveAlignment] = React.useState<{
    score: number;
    aligned: boolean;
  } | null>(null);

  const stopWebcam = React.useCallback(() => {
    webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
    webcamStreamRef.current = null;
    setWebcamStream(null);
    setLiveAlignment(null);
  }, []);

  React.useEffect(() => {
    return () => {
      stopWebcam();
    };
  }, [stopWebcam]);

  React.useEffect(() => {
    const camEl = webcamVideoRef.current;
    if (camEl && webcamStream) {
      camEl.srcObject = webcamStream;
    }
  }, [webcamStream]);

  // Sync metadata if browser finished loading before React hydration completed
  React.useEffect(() => {
    setDuration(video.duration || 1);
    setIsPlaying(false);
    setIsBuffering(false);
    setConsentState("pending");
    setShowConsentModal(false);
    setConsentError(null);
    liveSamplesRef.current = [];
    frameCtxRef.current = { prevWebcamPixels: null, prevVideoPixels: null };
    stopWebcam();

    const el = videoRef.current;
    if (!el) {
      setIsLoadingMedia(false);
      return;
    }

    if (el.readyState >= 1) {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
      setIsLoadingMedia(false);
      return;
    }

    setIsLoadingMedia(true);
    el.load();

    // Safety fallback so initial loader never stays stuck
    const fallbackTimer = window.setTimeout(() => {
      setIsLoadingMedia(false);
    }, 3000);

    return () => window.clearTimeout(fallbackTimer);
  }, [video.id, video.duration, stopWebcam]);

  // Live webcam vs therapy video comparison sampler while playing
  React.useEffect(() => {
    if (!isPlaying || !webcamStream) return;

    const sampleOnce = () => {
      const lessonEl = videoRef.current;
      const camEl = webcamVideoRef.current;
      if (!lessonEl || !camEl) return;

      const sample = captureLivePracticeSample({
        lessonVideo: lessonEl,
        webcamVideo: camEl,
        chapter: activeChapterRef.current,
        currentTime: lessonEl.currentTime,
        ctxState: frameCtxRef.current,
      });

      if (sample) {
        liveSamplesRef.current.push(sample);
        if (liveSamplesRef.current.length > 40) {
          // Preserve lowest-scoring samples + recent samples
          const sorted = [...liveSamplesRef.current].sort(
            (a, b) => a.alignmentScore - b.alignmentScore
          );
          const flagged = sorted.slice(0, 10);
          const recent = liveSamplesRef.current.slice(-24);
          const merged = Array.from(new Set([...flagged, ...recent])).sort(
            (a, b) => a.timestamp - b.timestamp
          );
          liveSamplesRef.current = merged;
        }
        setLiveAlignment({
          score: sample.alignmentScore,
          aligned: sample.alignmentScore >= 72 && sample.issue === null,
        });
      }
    };

    const initialTimer = window.setTimeout(sampleOnce, 700);
    const interval = window.setInterval(sampleOnce, 1600);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [isPlaying, webcamStream]);

  const finalizePracticeSession = React.useCallback(async () => {
    const hadWebcam = Boolean(webcamStreamRef.current);
    stopWebcam();
    if (!hadWebcam) return;

    // Capture one final snapshot if needed before stream stopped was handled; build from collected samples
    const baseAnalysis = buildLocalPracticeAnalysis(
      video,
      liveSamplesRef.current
    );
    liveSamplesRef.current = [];
    frameCtxRef.current = { prevWebcamPixels: null, prevVideoPixels: null };

    onPracticeAnalyzingChange?.(true);
    try {
      const res = await fetch("/api/ai/practice-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysis: baseAnalysis }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          analysis?: LivePracticeAnalysis;
        };
        onPracticeSessionComplete?.(data.analysis ?? baseAnalysis);
        return;
      }
    } catch {
      // Fall back to deterministic analysis
    } finally {
      onPracticeAnalyzingChange?.(false);
    }

    onPracticeSessionComplete?.(baseAnalysis);
  }, [
    onPracticeAnalyzingChange,
    onPracticeSessionComplete,
    stopWebcam,
    video,
  ]);

  React.useEffect(() => {
    if (!seekRequest || !videoRef.current) return;
    const el = videoRef.current;
    const target = Math.max(0, Math.min(seekRequest.time, el.duration || duration));
    el.currentTime = target;
    onTimeUpdate(target);
    if (consentState === "pending") {
      setShowConsentModal(true);
      return;
    }
    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekRequest]);

  const playVideoElement = () => {
    const el = videoRef.current;
    if (!el) return;
    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => undefined);
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      if (consentState === "pending") {
        setConsentError(null);
        setShowConsentModal(true);
        return;
      }
      playVideoElement();
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleAcceptConsent = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setConsentError("Camera and microphone API unavailable in this browser.");
      return;
    }

    setRequestingMedia(true);
    setConsentError(null);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 360 } },
          audio: true,
        });
      } catch {
        // Fallback to video-only if microphone isn't available
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 360 } },
        });
      }

      webcamStreamRef.current = stream;
      setWebcamStream(stream);
      liveSamplesRef.current = [];
      frameCtxRef.current = { prevWebcamPixels: null, prevVideoPixels: null };
      setConsentState("accepted");
      setShowConsentModal(false);
      playVideoElement();
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      setConsentError(
        name === "NotAllowedError" || name === "PermissionDeniedError"
          ? "Camera/microphone permission was denied. Allow access in your browser or choose Decline to watch only."
          : "Could not access camera. Check your device or choose Decline to watch only."
      );
    } finally {
      setRequestingMedia(false);
    }
  };

  const handleRejectConsent = () => {
    stopWebcam();
    setConsentState("rejected");
    setShowConsentModal(false);
    setConsentError(null);
    playVideoElement();
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
  };

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate as (typeof SPEEDS)[number]);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const handleSkip = (delta: number) => {
    const target = Math.max(0, Math.min(duration, currentTime + delta));
    onSeek(target);
  };

  const handleFullscreen = () => {
    const node = containerRef.current;
    if (!node) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    } else {
      node.requestFullscreen().catch(() => undefined);
    }
  };

  const handleBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = progressBarRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  const activeIndex = video.chapters.findIndex((c) => c.id === activeChapter?.id);
  const prevChapter = activeIndex > 0 ? video.chapters[activeIndex - 1] : null;
  const nextChapter =
    activeIndex >= 0 && activeIndex < video.chapters.length - 1
      ? video.chapters[activeIndex + 1]
      : null;

  const progressPct = Math.min(
    100,
    Math.max(0, (currentTime / Math.max(1, duration)) * 100)
  );

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={containerRef}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="relative aspect-video w-full bg-slate-950">
          <video
            ref={videoRef}
            key={video.id}
            src={`/api/videos/${video.id}/stream`}
            poster={video.posterDataUrl}
            playsInline
            preload="auto"
            onClick={togglePlay}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
              setIsLoadingMedia(false);
              setIsBuffering(false);
            }}
            onCanPlay={() => {
              setIsLoadingMedia(false);
              setIsBuffering(false);
            }}
            onWaiting={() => setIsBuffering(true)}
            onPlaying={() => {
              setIsPlaying(true);
              setIsLoadingMedia(false);
              setIsBuffering(false);
            }}
            onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              void finalizePracticeSession();
            }}
            onError={() => {
              setIsLoadingMedia(false);
              setIsBuffering(false);
            }}
            className="h-full w-full cursor-pointer object-contain"
          />

          {/* Centered Loader while initial media/buffering loads (section remains visible) */}
          <AnimatePresence initial={false}>
            {(isLoadingMedia || isBuffering) && (
              <motion.div
                initial={{ opacity: 1, scale: 1 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                className="pointer-events-none absolute inset-0 m-auto z-20 flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-indigo-600 shadow-xl"
              >
                <Loader2 className="h-6 w-6 animate-spin" />
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait" initial={false}>
            {activeChapter && (
              <motion.div
                key={activeChapter.id}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-950 shadow-md"
              >
                <span className="h-2 w-2 rounded-full bg-indigo-600" />
                <span className="text-indigo-600 tabular-nums">
                  {String(activeChapter.index).padStart(2, "0")}
                </span>
                <span className="max-w-[200px] truncate sm:max-w-[300px]">
                  {activeChapter.title}
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {!isPlaying && !isLoadingMedia && !isBuffering && !showConsentModal && (
              <motion.button
                type="button"
                aria-label="Play video"
                onClick={togglePlay}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.95 }}
                className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-slate-950 shadow-xl cursor-pointer"
              >
                <Play className="ml-0.5 h-6 w-6 fill-slate-950" />
              </motion.button>
            )}
          </AnimatePresence>

          {/* Bottom-Right Corner Practice Webcam Overlay */}
          <AnimatePresence>
            {webcamStream && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 8 }}
                transition={{ duration: 0.2 }}
                className="absolute bottom-3 right-3 z-20 w-36 overflow-hidden rounded-xl border-2 border-white/90 bg-slate-900 shadow-2xl sm:w-44"
              >
                <div className="relative aspect-video w-full">
                  <video
                    ref={webcamVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full scale-x-[-1] object-cover"
                  />

                  <div className="pointer-events-none absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-slate-950/75 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
                    <span>
                      {liveAlignment
                        ? liveAlignment.aligned
                          ? "Aligned"
                          : "Adjust"
                        : "Practice"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      videoRef.current?.pause();
                      setIsPlaying(false);
                      void finalizePracticeSession();
                    }}
                    title="Finish practice & send analysis to AI Support"
                    className="absolute bottom-1.5 right-1.5 rounded-full bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold text-white transition hover:bg-indigo-600 cursor-pointer"
                  >
                    Finish
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Audio/Video Practice Consent Modal */}
          <AnimatePresence>
            {showConsentModal && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 8 }}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="practice-consent-title"
                  className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
                >
                  <button
                    type="button"
                    aria-label="Close consent dialog"
                    onClick={() => setShowConsentModal(false)}
                    className="absolute right-3.5 top-3.5 rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  <div className="mb-3 flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Camera className="h-5 w-5" />
                    </div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <Mic className="h-5 w-5" />
                    </div>
                  </div>

                  <h3
                    id="practice-consent-title"
                    className="text-base font-semibold tracking-tight text-slate-950"
                  >
                    Audio &amp; Video Practice Consent
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                    Allow your webcam and microphone during playback so we can
                    compare your therapy movements live with the lesson and
                    share feedback in AI Support when the session ends.
                  </p>

                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      Webcam automatically stops when the video session ends.
                    </span>
                  </div>

                  {consentError && (
                    <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      {consentError}
                    </p>
                  )}

                  <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleRejectConsent}
                      disabled={requestingMedia}
                      className="rounded-full text-xs sm:text-sm"
                    >
                      Decline (Watch Only)
                    </Button>
                    <Button
                      type="button"
                      onClick={handleAcceptConsent}
                      disabled={requestingMedia}
                      className="rounded-full text-xs sm:text-sm"
                    >
                      {requestingMedia ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Enabling…
                        </>
                      ) : (
                        <>
                          <Camera className="h-3.5 w-3.5" />
                          Accept &amp; Start
                        </>
                      )}
                    </Button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="border-t border-slate-200 bg-white px-4 py-3">
          <div className="relative mb-2.5 pt-1.5">
            {hoveredPin && (
              <div
                style={{ left: `${Math.min(92, Math.max(8, hoveredPin.percent))}%` }}
                className="pointer-events-none absolute -top-7 z-20 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-950 px-2 py-0.5 text-[11px] font-semibold text-white shadow-md"
              >
                <span className="text-indigo-300 tabular-nums">
                  {formatTimestamp(hoveredPin.time)}
                </span>{" "}
                · {hoveredPin.label}
              </div>
            )}

            <div
              ref={progressBarRef}
              onClick={handleBarClick}
              role="slider"
              aria-label="Video timeline"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
              className="relative h-2 w-full cursor-pointer rounded-full bg-slate-200 transition-all hover:h-2.5"
            >
              {video.chapters.slice(1).map((ch) => {
                const pct = Math.min(100, (ch.startTime / Math.max(1, duration)) * 100);
                return (
                  <div
                    key={ch.id}
                    style={{ left: `${pct}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-white"
                  />
                );
              })}

              <div
                style={{ width: `${progressPct}%` }}
                className="h-full rounded-full bg-indigo-600"
              />

              {video.chapters.map((ch) => {
                const pct = Math.min(
                  99,
                  Math.max(0, (ch.startTime / Math.max(1, duration)) * 100)
                );
                const isActive = activeChapter?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    aria-label={`Jump to Step ${ch.index}: ${ch.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSeek(ch.startTime);
                    }}
                    onMouseEnter={() =>
                      setHoveredPin({
                        label: ch.title,
                        time: ch.startTime,
                        percent: pct,
                      })
                    }
                    onMouseLeave={() => setHoveredPin(null)}
                    style={{ left: `${pct}%` }}
                    className={cn(
                      "absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform hover:scale-125 cursor-pointer",
                      isActive
                        ? "border-white bg-indigo-600 ring-2 ring-indigo-600/30"
                        : "border-white bg-slate-500 hover:bg-indigo-600"
                    )}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <ActionTooltip label={isPlaying ? "Pause" : "Play"}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={togglePlay}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="h-8 w-8 text-slate-950"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </Button>
              </ActionTooltip>
              <ActionTooltip label="Rewind 10s">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => handleSkip(-10)}
                  aria-label="Rewind 10s"
                  className="h-8 w-8"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </ActionTooltip>
              <ActionTooltip label="Forward 10s">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => handleSkip(10)}
                  aria-label="Forward 10s"
                  className="h-8 w-8"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </Button>
              </ActionTooltip>
              <ActionTooltip label={isMuted ? "Unmute" : "Mute"}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleMute}
                  aria-label={isMuted ? "Unmute" : "Mute"}
                  className="h-8 w-8"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4 text-slate-400" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </Button>
              </ActionTooltip>
              <span className="ml-1 text-xs font-semibold text-slate-800 tabular-nums">
                {formatTimestamp(currentTime)}
                <span className="font-medium text-slate-400">
                  {" "}
                  / {formatTimestamp(duration)}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <ActionTooltip label="Playback speed">
                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 tabular-nums cursor-pointer"
                >
                  {playbackRate}x
                </button>
              </ActionTooltip>
              <ActionTooltip label="Fullscreen">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleFullscreen}
                  aria-label="Fullscreen"
                  className="h-8 w-8"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </Button>
              </ActionTooltip>
            </div>
          </div>
        </div>
      </div>

      {/* Minimal Icon-First Title Bar */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="truncate text-base font-semibold tracking-tight text-slate-950 sm:text-lg">
            {video.title}
          </h1>
          <ActionTooltip label={`${video.chapters.length} chapters`}>
            <Badge variant="secondary" className="shrink-0 tabular-nums">
              <Layers className="h-3 w-3 text-indigo-600" />
              {video.chapters.length}
            </Badge>
          </ActionTooltip>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <ActionTooltip label="Previous step">
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={!prevChapter}
              aria-label="Previous step"
              onClick={() => prevChapter && onSeek(prevChapter.startTime)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </ActionTooltip>
          <ActionTooltip label="Next step">
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={!nextChapter}
              aria-label="Next step"
              onClick={() => nextChapter && onSeek(nextChapter.startTime)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </ActionTooltip>
          {onStartPractice && (
            <ActionTooltip label="Record practice & get rated">
              <Button type="button" size="sm" onClick={onStartPractice}>
                <Video className="h-3.5 w-3.5" />
                Practice
              </Button>
            </ActionTooltip>
          )}
        </div>
      </div>
    </div>
  );
}
