"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { PracticeConsentModal } from "@/components/features/therapy/PracticeConsentModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/tooltip";
import { isImproperPracticeCheckpoint } from "@/shared/constants/ratings";
import { VIDEO_PLAYBACK_SPEEDS } from "@/shared/constants/therapy";
import type {
  Chapter,
  LivePracticeAnalysis,
  PracticeCheckAlert,
  VideoRecord,
} from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import { formatTimestamp } from "@/shared/utils/format";
import {
  buildLocalPracticeAnalysis,
  captureLivePracticeSample,
  extractVideoBreakpoints,
  runInitialWebcamCheck,
  type FrameCaptureContext,
  type LiveFrameSample,
} from "@/client/practice/live-analyzer";

interface VideoPlayerPanelProps {
  video: VideoRecord;
  currentTime: number;
  activeChapter: Chapter | undefined;
  seekRequest: { time: number; nonce: number } | null;
  onTimeUpdate: (time: number) => void;
  onSeek: (time: number) => void;
  onPracticeSessionComplete?: (analysis: LivePracticeAnalysis) => void;
  onPracticeAnalyzingChange?: (analyzing: boolean) => void;
  onPracticeCheckAlert?: (alert: PracticeCheckAlert) => void;
  onVideoCompleted?: () => void;
}

export function VideoPlayerPanel({
  video,
  currentTime,
  activeChapter,
  seekRequest,
  onTimeUpdate,
  onSeek,
  onPracticeSessionComplete,
  onPracticeAnalyzingChange,
  onPracticeCheckAlert,
  onVideoCompleted,
}: VideoPlayerPanelProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const webcamVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const webcamStreamRef = React.useRef<MediaStream | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const progressBarRef = React.useRef<HTMLDivElement | null>(null);

  const liveSamplesRef = React.useRef<LiveFrameSample[]>([]);
  const capturedBreakpointIdsRef = React.useRef<Set<string>>(new Set());
  const initialCheckDoneRef = React.useRef(false);
  const frameCtxRef = React.useRef<FrameCaptureContext>({
    prevWebcamPixels: null,
    prevVideoPixels: null,
  });
  const activeChapterRef = React.useRef<Chapter | undefined>(activeChapter);
  activeChapterRef.current = activeChapter;

  const targetBreakpoints = React.useMemo(
    () => extractVideoBreakpoints(video),
    [video]
  );
  const targetBreakpointsRef = React.useRef(targetBreakpoints);
  targetBreakpointsRef.current = targetBreakpoints;

  const [isLoadingMedia, setIsLoadingMedia] = React.useState(true);
  const [isBuffering, setIsBuffering] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [isMuted, setIsMuted] = React.useState(false);
  const [showCaptions, setShowCaptions] = React.useState(true);
  const [playbackRate, setPlaybackRate] = React.useState<number>(1);
  const [duration, setDuration] = React.useState<number>(video.duration || 1);
  const [hoveredPin, setHoveredPin] = React.useState<{
    label: string;
    time: number;
    percent: number;
  } | null>(null);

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

  React.useEffect(() => {
    setDuration(video.duration || 1);
    setIsPlaying(false);
    setIsBuffering(false);
    setConsentState("pending");
    setShowConsentModal(false);
    setConsentError(null);
    liveSamplesRef.current = [];
    capturedBreakpointIdsRef.current.clear();
    initialCheckDoneRef.current = false;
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

    const fallbackTimer = window.setTimeout(() => {
      setIsLoadingMedia(false);
    }, 3000);

    return () => window.clearTimeout(fallbackTimer);
  }, [video.id, video.duration, stopWebcam]);

  React.useEffect(() => {
    if (!isPlaying || !webcamStream) return;

    // Single synchronized 550ms loop so video & webcam pixel deltas span identical intervals
    const tickSample = () => {
      const lessonEl = videoRef.current;
      const camEl = webcamVideoRef.current;
      if (!lessonEl || !camEl) return;

      const t = lessonEl.currentTime;
      const hit = targetBreakpointsRef.current.find(
        (bp) =>
          !capturedBreakpointIdsRef.current.has(bp.id) &&
          t >= Math.max(0, bp.timestamp - 0.35) &&
          t <= bp.timestamp + 1.5
      );

      if (hit) {
        capturedBreakpointIdsRef.current.add(hit.id);
      }

      const matchChapter = hit
        ? video.chapters.find((c) => c.index === hit.chapterIndex) ??
          activeChapterRef.current
        : activeChapterRef.current;

      const sample = captureLivePracticeSample({
        lessonVideo: lessonEl,
        webcamVideo: camEl,
        chapter: matchChapter,
        breakpoint: hit,
        currentTime: t,
        ctxState: frameCtxRef.current,
      });
      if (!sample) return;

      liveSamplesRef.current.push(sample);
      if (liveSamplesRef.current.length > 56) {
        const bpSamples = liveSamplesRef.current.filter((s) =>
          Boolean(s.breakpointId)
        );
        const sorted = [...liveSamplesRef.current]
          .filter((s) => !s.breakpointId)
          .sort((a, b) => a.alignmentScore - b.alignmentScore);
        const flagged = sorted.slice(0, 10);
        const recent = liveSamplesRef.current.slice(-24);
        liveSamplesRef.current = Array.from(
          new Set([...bpSamples, ...flagged, ...recent])
        ).sort((a, b) => a.timestamp - b.timestamp);
      }

      setLiveAlignment({
        score: sample.alignmentScore,
        aligned: sample.alignmentScore >= 72 && sample.issue === null,
      });
    };

    const primeTimer = window.setTimeout(tickSample, 120);
    const readinessTimer = window.setTimeout(() => {
      if (initialCheckDoneRef.current) return;
      const camEl = webcamVideoRef.current;
      if (!camEl) return;
      const check = runInitialWebcamCheck(camEl);
      if (check) {
        initialCheckDoneRef.current = true;
        onPracticeCheckAlert?.({
          id: `check-${check.issueType}-${Date.now()}`,
          issueType: check.issueType,
          message: check.message,
          followUps: [
            `Explain "${video.title}" Step 1`,
            "How do I fix camera framing?",
          ],
        });
      }
    }, 750);
    const interval = window.setInterval(tickSample, 550);
    return () => {
      window.clearTimeout(primeTimer);
      window.clearTimeout(readinessTimer);
      window.clearInterval(interval);
    };
  }, [isPlaying, webcamStream, video.chapters, video.title, onPracticeCheckAlert]);

  const finalizePracticeSession = React.useCallback(async () => {
    const hadWebcam = Boolean(webcamStreamRef.current);
    stopWebcam();
    if (!hadWebcam) return;

    const baseAnalysis = buildLocalPracticeAnalysis(
      video,
      liveSamplesRef.current
    );
    liveSamplesRef.current = [];
    capturedBreakpointIdsRef.current.clear();
    initialCheckDoneRef.current = false;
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

    onPracticeSessionComplete?.({
      ...baseAnalysis,
      mismatches: baseAnalysis.mismatches.filter(isImproperPracticeCheckpoint),
    });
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

  const playVideoElement = React.useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => undefined);
  }, []);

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

  const continueWithoutWebcamAnalysis = React.useCallback(
    (message: string) => {
      stopWebcam();
      liveSamplesRef.current = [];
      capturedBreakpointIdsRef.current.clear();
      initialCheckDoneRef.current = false;
      frameCtxRef.current = { prevWebcamPixels: null, prevVideoPixels: null };
      setConsentState("rejected");
      setShowConsentModal(false);
      setConsentError(null);
      onPracticeCheckAlert?.({
        id: `check-perm-${Date.now()}`,
        issueType: "permission",
        message,
        followUps: [`Summarize "${video.title}" steps`, "Show all breakpoints"],
      });
      playVideoElement();
    },
    [onPracticeCheckAlert, playVideoElement, stopWebcam, video.title]
  );

  const handleAcceptConsent = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      continueWithoutWebcamAnalysis(
        "Camera and microphone are unavailable in this browser. Playing video without webcam and mic analysis."
      );
      return;
    }

    setRequestingMedia(true);
    setConsentError(null);
    try {
      let stream: MediaStream;
      let micUnavailable = false;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 360 },
          },
          audio: true,
        });
      } catch (audioErr) {
        const audioErrName = audioErr instanceof Error ? audioErr.name : "";
        // If the user explicitly denied permission on the browser prompt, skip webcam fallback too
        if (
          audioErrName === "NotAllowedError" ||
          audioErrName === "PermissionDeniedError"
        ) {
          throw audioErr;
        }
        micUnavailable = true;
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 360 },
          },
        });
      }

      // If camera permission is revoked mid-session, keep the therapy video running without webcam/mic analysis
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener("ended", () => {
          if (webcamStreamRef.current === stream) {
            continueWithoutWebcamAnalysis(
              "Webcam access ended. Therapy video continues playing without webcam and mic analysis."
            );
          }
        });
      });

      webcamStreamRef.current = stream;
      setWebcamStream(stream);
      liveSamplesRef.current = [];
      capturedBreakpointIdsRef.current.clear();
      initialCheckDoneRef.current = false;
      frameCtxRef.current = { prevWebcamPixels: null, prevVideoPixels: null };
      setConsentState("accepted");
      setShowConsentModal(false);
      if (micUnavailable || stream.getAudioTracks().length === 0) {
        onPracticeCheckAlert?.({
          id: `check-mic-${Date.now()}`,
          issueType: "microphone",
          message:
            "Your camera is on, but the microphone is blocked or muted so voice won't be recorded.",
        });
      }
      playVideoElement();
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      const isDenied =
        name === "NotAllowedError" || name === "PermissionDeniedError";
      continueWithoutWebcamAnalysis(
        isDenied
          ? "Camera and mic access was turned off, so the video is playing normally without live checking."
          : "No camera was found, so the video is playing normally without live checking."
      );
    } finally {
      setRequestingMedia(false);
    }
  };

  const handleRejectConsent = () => {
    continueWithoutWebcamAnalysis(
      "Camera and mic access was turned off, so the video is playing normally without live checking."
    );
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
  };

  const cycleSpeed = () => {
    const idx = VIDEO_PLAYBACK_SPEEDS.indexOf(
      playbackRate as (typeof VIDEO_PLAYBACK_SPEEDS)[number]
    );
    const next = VIDEO_PLAYBACK_SPEEDS[(idx + 1) % VIDEO_PLAYBACK_SPEEDS.length];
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

  const handleSliderKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      handleSkip(-5);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      handleSkip(5);
    } else if (e.key === "Home") {
      e.preventDefault();
      onSeek(0);
    } else if (e.key === "End") {
      e.preventDefault();
      onSeek(duration);
    }
  };

  const handleContainerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.getAttribute("role") === "slider")
    ) {
      return;
    }
    if (e.key === " " || e.key.toLowerCase() === "k") {
      e.preventDefault();
      togglePlay();
    } else if (e.key.toLowerCase() === "m") {
      e.preventDefault();
      toggleMute();
    } else if (e.key.toLowerCase() === "c") {
      e.preventDefault();
      setShowCaptions((v) => !v);
    } else if (e.key.toLowerCase() === "f") {
      e.preventDefault();
      handleFullscreen();
    }
  };

  const captionCues = React.useMemo(() => {
    const stored = video.analysis?.captions ?? [];
    if (stored.length > 0) return stored;
    return video.chapters.map((ch, idx) => ({
      id: `fallback-cap-${idx + 1}`,
      startTime: ch.startTime,
      endTime: ch.endTime,
      text: ch.keyPoints[0] ? `${ch.title}: ${ch.keyPoints[0]}` : ch.summary,
    }));
  }, [video.analysis?.captions, video.chapters]);

  const activeCaption = React.useMemo(() => {
    if (!showCaptions || captionCues.length === 0) return null;
    return (
      captionCues.find(
        (c) => currentTime >= c.startTime && currentTime <= c.endTime
      ) ?? null
    );
  }, [showCaptions, captionCues, currentTime]);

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
    <div
      ref={containerRef}
      onKeyDown={handleContainerKeyDown}
      className="surface-card overflow-hidden rounded-2xl"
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
            onVideoCompleted?.();
            void finalizePracticeSession();
          }}
          onError={() => {
            setIsLoadingMedia(false);
            setIsBuffering(false);
          }}
          className="h-full w-full cursor-pointer object-contain"
        />

        <AnimatePresence initial={false}>
          {(isLoadingMedia || isBuffering) && (
            <motion.div
              initial={{ opacity: 1, scale: 1 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              className="pointer-events-none absolute inset-0 z-20 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-indigo-600"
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
              className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-950"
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
              className="absolute inset-0 m-auto flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-white text-slate-950"
            >
              <Play className="ml-0.5 h-6 w-6 fill-slate-950" />
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showCaptions && activeCaption && !showConsentModal && (
            <motion.div
              key={activeCaption.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.14 }}
              aria-live="polite"
              className={cn(
                "pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center",
                webcamStream && "pr-36 sm:pr-48"
              )}
            >
              <p className="max-w-[88%] rounded-lg bg-slate-950/85 px-3 py-1.5 text-center text-xs font-medium leading-snug text-white shadow-sm backdrop-blur-xs sm:text-sm">
                {activeCaption.text}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {webcamStream && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 8 }}
              transition={{ duration: 0.2 }}
              className="absolute bottom-3 right-3 z-20 w-36 overflow-hidden rounded-xl border-2 border-white/90 bg-slate-900 sm:w-44"
            >
              <div className="relative aspect-video w-full">
                <video
                  ref={webcamVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-full w-full scale-x-[-1] object-cover"
                />

                <div className="pointer-events-none absolute left-1.5 top-1.5 flex items-center gap-1.5 rounded-full bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 animate-pulse rounded-full",
                      liveAlignment
                        ? liveAlignment.aligned
                          ? "bg-teal-400"
                          : "bg-amber-400"
                        : "bg-rose-500"
                    )}
                  />
                  <span className="tabular-nums">
                    {liveAlignment
                      ? `${liveAlignment.aligned ? "Aligned" : "Adjust"} · ${liveAlignment.score}%`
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
                  title="Finish practice & compare breakpoints in AI Support"
                  className="absolute bottom-1.5 right-1.5 cursor-pointer rounded-full bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-semibold text-white transition hover:bg-indigo-600"
                >
                  Finish & Compare
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <PracticeConsentModal
          open={showConsentModal}
          requesting={requestingMedia}
          error={consentError}
          onAccept={handleAcceptConsent}
          onDecline={handleRejectConsent}
          onClose={() => setShowConsentModal(false)}
        />
      </div>

      <div className="border-t border-slate-200/90 bg-white px-4 py-3">
        <div className="relative mb-2.5 pt-1.5">
          <AnimatePresence>
            {hoveredPin && (
              <motion.div
                initial={{ opacity: 0, y: 3, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 2, scale: 0.96 }}
                transition={{ duration: 0.12 }}
                style={{
                  left: `${Math.min(92, Math.max(8, hoveredPin.percent))}%`,
                }}
                className="pointer-events-none absolute -top-7 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-950 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-md"
              >
                <span className="font-mono text-indigo-300 tabular-nums">
                  {formatTimestamp(hoveredPin.time)}
                </span>{" "}
                · {hoveredPin.label}
              </motion.div>
            )}
          </AnimatePresence>

          <div
            ref={progressBarRef}
            onClick={handleBarClick}
            onKeyDown={handleSliderKeyDown}
            role="slider"
            aria-label="Video timeline"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            className="relative h-2 w-full cursor-pointer rounded-full bg-slate-200 transition-all hover:h-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 focus-visible:ring-offset-2"
          >
            {video.chapters.slice(1).map((ch) => {
              const pct = Math.min(
                100,
                (ch.startTime / Math.max(1, duration)) * 100
              );
              return (
                <div
                  key={ch.id}
                  style={{ left: `${pct}%` }}
                  className="pointer-events-none absolute bottom-0 top-0 z-10 w-[2px] bg-white"
                />
              );
            })}

            <div
              style={{ width: `${progressPct}%` }}
              className="h-full rounded-full bg-indigo-600 transition-[width] duration-100 ease-linear"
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
                    "absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 transition-transform hover:scale-125",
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
            <ActionTooltip label={isPlaying ? "Pause (Space / K)" : "Play (Space / K)"}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause" : "Play"}
                className="h-8 w-8 text-slate-950"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </Button>
            </ActionTooltip>
            <ActionTooltip label="Rewind 10s (←)">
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
            <ActionTooltip label="Forward 10s (→)">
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
            <ActionTooltip label={isMuted ? "Unmute (M)" : "Mute (M)"}>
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
            <ActionTooltip
              label={showCaptions ? "Hide captions (C)" : "Show captions (C)"}
            >
              <button
                type="button"
                aria-pressed={showCaptions}
                aria-label={showCaptions ? "Hide captions" : "Show captions"}
                onClick={() => setShowCaptions((v) => !v)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition",
                  showCaptions
                    ? "border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                    : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                )}
              >
                <Captions className="h-3.5 w-3.5" />
                <span>CC</span>
              </button>
            </ActionTooltip>
            <ActionTooltip label="Playback speed">
              <button
                type="button"
                onClick={cycleSpeed}
                className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 tabular-nums"
              >
                {playbackRate}x
              </button>
            </ActionTooltip>
            <ActionTooltip label="Fullscreen (F)">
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

      <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="font-display truncate text-sm font-semibold tracking-tight text-slate-950 sm:text-base">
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
              className="h-8 w-8"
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
              className="h-8 w-8"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </ActionTooltip>
        </div>
      </div>
    </div>
  );
}
