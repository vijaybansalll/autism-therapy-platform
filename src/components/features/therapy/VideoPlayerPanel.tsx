"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Captions,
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
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/tooltip";
import { isImproperPracticeCheckpoint } from "@/shared/constants/ratings";
import { VIDEO_PLAYBACK_SPEEDS } from "@/shared/constants/therapy";
import type {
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
          video.chapters.find((c) => t >= c.startTime && t < c.endTime) ??
          video.chapters[0]
        : video.chapters.find((c) => t >= c.startTime && t < c.endTime) ??
          video.chapters[0];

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
            `Summarize "${video.title}"`,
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
        followUps: [`Summarize "${video.title}"`, "What should I focus on?"],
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

  const progressPct = Math.min(
    100,
    Math.max(0, (currentTime / Math.max(1, duration)) * 100)
  );

  const summaryText = video.description || video.analysis?.overview || "";

  return (
    <div
      ref={containerRef}
      onKeyDown={handleContainerKeyDown}
      className="surface-card overflow-hidden rounded-2xl bg-slate-950"
    >
      <div className="group relative aspect-video w-full overflow-hidden bg-slate-950">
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

        {/* Top dark gradient overlay with title & description */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-slate-950/90 via-slate-950/55 to-transparent px-4 pb-10 pt-3.5 sm:px-5 sm:pt-4">
          <h1 className="font-display truncate text-sm font-semibold tracking-tight text-white drop-shadow-xs sm:text-base">
            {video.title}
          </h1>
          {summaryText && (
            <p className="mt-1 line-clamp-2 max-w-2xl text-[11px] leading-snug text-slate-200/90 sm:text-xs">
              {summaryText}
            </p>
          )}
        </div>

        <AnimatePresence initial={false}>
          {(isLoadingMedia || isBuffering) && (
            <motion.div
              initial={{ opacity: 1, scale: 1 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              className="pointer-events-none absolute inset-0 z-20 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-indigo-600 shadow-lg"
            >
              <Loader2 className="h-6 w-6 animate-spin" />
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
              className="absolute inset-0 z-10 m-auto flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-white/95 text-slate-950 shadow-lg"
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
                "pointer-events-none absolute inset-x-3 bottom-20 z-10 flex justify-center sm:bottom-[5.25rem]",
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
              className="absolute bottom-20 right-3 z-20 w-36 overflow-hidden rounded-xl border-2 border-white/90 bg-slate-900 shadow-lg sm:bottom-[5.25rem] sm:w-44"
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
                  title="Finish practice & compare in AI Support"
                  className="absolute bottom-1.5 right-1.5 cursor-pointer rounded-full bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-semibold text-white transition hover:bg-indigo-600"
                >
                  Finish &amp; Compare
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom dark gradient overlay with video controls */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-transparent px-3.5 pb-3 pt-10 sm:px-4"
        >
          <div className="mb-2 pt-1">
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
              className="relative h-1.5 w-full cursor-pointer rounded-full bg-white/25 transition-all hover:h-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <div
                style={{ width: `${progressPct}%` }}
                className="relative h-full rounded-full bg-indigo-400 transition-[width] duration-100 ease-linear"
              >
                <span className="absolute -right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100" />
              </div>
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
                  className="h-8 w-8 text-white hover:bg-white/15 hover:text-white"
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
                  className="h-8 w-8 text-white/90 hover:bg-white/15 hover:text-white"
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
                  className="h-8 w-8 text-white/90 hover:bg-white/15 hover:text-white"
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
                  className="h-8 w-8 text-white/90 hover:bg-white/15 hover:text-white"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4 text-slate-300" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </Button>
              </ActionTooltip>
              <span className="ml-1 text-xs font-semibold text-white tabular-nums">
                {formatTimestamp(currentTime)}
                <span className="font-medium text-slate-300">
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
                    "inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition backdrop-blur-xs",
                    showCaptions
                      ? "border-indigo-400/60 bg-indigo-500/35 text-white hover:bg-indigo-500/50"
                      : "border-white/20 bg-white/10 text-slate-200 hover:bg-white/20 hover:text-white"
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
                  className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/20 tabular-nums"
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
                  className="h-8 w-8 text-white/90 hover:bg-white/15 hover:text-white"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </Button>
              </ActionTooltip>
            </div>
          </div>
        </div>

        <PracticeConsentModal
          open={showConsentModal}
          requesting={requestingMedia}
          error={consentError}
          onAccept={handleAcceptConsent}
          onDecline={handleRejectConsent}
          onClose={() => setShowConsentModal(false)}
        />
      </div>
    </div>
  );
}
