"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Chapter, VideoRecord } from "@/lib/types";
import { cn, formatTimestamp } from "@/lib/utils";

interface VideoPlayerPanelProps {
  video: VideoRecord;
  currentTime: number;
  activeChapter: Chapter | undefined;
  seekRequest: { time: number; nonce: number } | null;
  onTimeUpdate: (time: number) => void;
  onSeek: (time: number) => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

export function VideoPlayerPanel({
  video,
  currentTime,
  activeChapter,
  seekRequest,
  onTimeUpdate,
  onSeek,
}: VideoPlayerPanelProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const progressBarRef = React.useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = React.useState(false);
  const [isMuted, setIsMuted] = React.useState(false);
  const [playbackRate, setPlaybackRate] = React.useState<number>(1);
  const [duration, setDuration] = React.useState<number>(video.duration || 1);
  const [hoveredPin, setHoveredPin] = React.useState<{
    label: string;
    time: number;
    percent: number;
  } | null>(null);

  React.useEffect(() => {
    setDuration(video.duration || 1);
    setIsPlaying(false);
  }, [video.id, video.duration]);

  React.useEffect(() => {
    if (!seekRequest || !videoRef.current) return;
    const el = videoRef.current;
    const clamped = Math.max(0, Math.min(seekRequest.time, el.duration || duration));
    el.currentTime = clamped;
    onTimeUpdate(clamped);
    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekRequest]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => undefined);
    } else {
      el.pause();
      setIsPlaying(false);
    }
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
        {/* Video Viewport */}
        <div className="relative aspect-video w-full bg-slate-950">
          <video
            ref={videoRef}
            key={video.id}
            src={`/api/videos/${video.id}/stream`}
            poster={video.posterDataUrl}
            playsInline
            preload="metadata"
            onClick={togglePlay}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
            }}
            onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            className="h-full w-full cursor-pointer object-contain"
          />

          {/* Floating Active Step Pill */}
          <AnimatePresence mode="wait">
            {activeChapter && (
              <motion.div
                key={activeChapter.id}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-slate-950 shadow-md"
              >
                <span className="h-2 w-2 rounded-full bg-indigo-600" />
                <span className="text-indigo-600">
                  Step {String(activeChapter.index).padStart(2, "0")}
                </span>
                <span className="max-w-[220px] truncate sm:max-w-[340px]">
                  {activeChapter.title}
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Center Play Button when paused */}
          <AnimatePresence>
            {!isPlaying && (
              <motion.button
                type="button"
                aria-label="Play video"
                onClick={togglePlay}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-slate-950 shadow-xl transition-transform hover:scale-105 cursor-pointer"
              >
                <Play className="ml-0.5 h-6 w-6 fill-slate-950" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {/* Light-Mode Breakpoint Timeline & Minimal Controls */}
        <div className="border-t border-slate-200 bg-white px-4 py-3">
          <div className="relative mb-2.5 pt-1.5">
            {hoveredPin && (
              <div
                style={{ left: `${Math.min(92, Math.max(8, hoveredPin.percent))}%` }}
                className="pointer-events-none absolute -top-7 z-20 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-950 px-2 py-0.5 text-[11px] font-bold text-white shadow-md"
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
                        label: `Step ${ch.index}: ${ch.title}`,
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
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => handleSkip(-10)}
                aria-label="Rewind 10 seconds"
                className="h-8 w-8"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => handleSkip(10)}
                aria-label="Forward 10 seconds"
                className="h-8 w-8"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </Button>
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
              <span className="ml-1 text-xs font-bold text-slate-800 tabular-nums">
                {formatTimestamp(currentTime)}{" "}
                <span className="font-medium text-slate-400">
                  / {formatTimestamp(duration)}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={cycleSpeed}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-bold text-slate-800 transition hover:bg-slate-100 tabular-nums cursor-pointer"
              >
                {playbackRate}x
              </button>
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
            </div>
          </div>
        </div>
      </div>

      {/* Minimal Bold Title Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="default">{video.category}</Badge>
            <span className="text-xs font-bold text-slate-500 tabular-nums">
              {video.chapters.length} Chapters · {video.analysis.totalBreakpoints} Breakpoints
            </span>
          </div>
          <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-950 sm:text-xl">
            {video.title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!prevChapter}
            onClick={() => prevChapter && onSeek(prevChapter.startTime)}
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={!nextChapter}
            onClick={() => nextChapter && onSeek(nextChapter.startTime)}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
