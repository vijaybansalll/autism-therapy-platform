"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Film, ShieldCheck, UploadCloud } from "lucide-react";
import { AiSupportSection } from "@/components/user/AiSupportSection";
import { ChaptersAccordionPanel } from "@/components/user/ChaptersAccordionPanel";
import { VideoPlayerPanel } from "@/components/user/VideoPlayerPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { VideoRecord } from "@/lib/types";
import { cn, formatTimestamp } from "@/lib/utils";

interface UserPortalClientProps {
  initialVideos: VideoRecord[];
  initialVideoId?: string;
}

export function UserPortalClient({
  initialVideos,
  initialVideoId,
}: UserPortalClientProps) {
  const [videos] = React.useState<VideoRecord[]>(initialVideos);
  const [selectedId, setSelectedId] = React.useState<string>(
    (initialVideoId && initialVideos.some((v) => v.id === initialVideoId)
      ? initialVideoId
      : initialVideos[0]?.id) || ""
  );
  const [currentTime, setCurrentTime] = React.useState(0);
  const [seekRequest, setSeekRequest] = React.useState<{
    time: number;
    nonce: number;
  } | null>(null);

  const selectedVideo = videos.find((v) => v.id === selectedId) ?? videos[0];

  const handleSelectVideo = (id: string) => {
    setSelectedId(id);
    setCurrentTime(0);
    setSeekRequest(null);
  };

  const handleSeek = React.useCallback((timestamp: number) => {
    setSeekRequest((prev) => ({
      time: timestamp,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  if (!selectedVideo) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto mt-12 max-w-lg"
      >
        <Card className="border-slate-200 bg-white text-center">
          <CardContent className="flex flex-col items-center gap-4 p-8">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <UploadCloud className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-extrabold tracking-tight text-slate-950">
                No videos published yet
              </h1>
              <p className="text-sm font-medium text-slate-500">
                Upload a video in Admin Studio to auto-generate chapters and breakpoints.
              </p>
            </div>
            <Link href="/admin">
              <Button size="lg">
                <ShieldCheck className="h-4 w-4" />
                Open Admin Studio
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  const activeChapter =
    selectedVideo.chapters.find(
      (c) => currentTime >= c.startTime && currentTime < c.endTime
    ) ?? selectedVideo.chapters[0];

  return (
    <div className="space-y-6 pb-10">
      {/* Minimal Video Switcher (only when multiple videos exist) */}
      {videos.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            <Film className="h-3.5 w-3.5 text-indigo-600" />
            Videos
          </span>
          {videos.map((vid) => {
            const active = vid.id === selectedVideo.id;
            return (
              <button
                key={vid.id}
                type="button"
                onClick={() => handleSelectVideo(vid.id)}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-bold transition cursor-pointer",
                  active
                    ? "border-slate-950 bg-slate-950 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                )}
              >
                <span className="max-w-[180px] truncate">{vid.title}</span>
                <span className="opacity-70 tabular-nums">
                  {formatTimestamp(vid.duration)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 70:30 Layout (70% Video Left, 30% Accordion Chapters Right) */}
      <section aria-label="Video player and chapters">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <div className="w-full lg:w-[70%]">
            <VideoPlayerPanel
              video={selectedVideo}
              currentTime={currentTime}
              activeChapter={activeChapter}
              seekRequest={seekRequest}
              onTimeUpdate={setCurrentTime}
              onSeek={handleSeek}
            />
          </div>

          <div className="w-full lg:w-[30%]">
            <ChaptersAccordionPanel
              chapters={selectedVideo.chapters}
              currentTime={currentTime}
              activeChapterId={activeChapter?.id}
              onSeek={handleSeek}
            />
          </div>
        </div>
      </section>

      {/* AI Chat & Voice Support Section */}
      <AiSupportSection
        video={selectedVideo}
        currentTime={currentTime}
        onSeek={handleSeek}
      />
    </div>
  );
}
