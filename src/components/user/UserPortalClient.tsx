"use client";

import * as React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowRight,
  Camera,
  Film,
  PlayCircle,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { AiSupportSection } from "@/components/user/AiSupportSection";
import { ChaptersAccordionPanel } from "@/components/user/ChaptersAccordionPanel";
import { PracticePanel } from "@/components/user/PracticePanel";
import { StepRatingsBar } from "@/components/user/StepRatingsBar";
import { VideoPlayerPanel } from "@/components/user/VideoPlayerPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  LivePracticeAnalysis,
  PracticeSubmission,
  VideoRecord,
} from "@/lib/types";
import { cn, formatTimestamp } from "@/lib/utils";

interface UserPortalClientProps {
  initialVideos: VideoRecord[];
  initialVideoId?: string;
  initialTab?: "watch" | "practice";
  initialSubmissions?: PracticeSubmission[];
}

export function UserPortalClient({
  initialVideos,
  initialVideoId,
  initialTab = "watch",
  initialSubmissions = [],
}: UserPortalClientProps) {
  const [videos] = React.useState<VideoRecord[]>(initialVideos);
  const [submissions, setSubmissions] =
    React.useState<PracticeSubmission[]>(initialSubmissions);
  const [activeTab, setActiveTab] = React.useState<"watch" | "practice">(
    initialTab
  );
  const [isComparing, setIsComparing] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string>(
    (initialVideoId && initialVideos.some((v) => v.id === initialVideoId)
      ? initialVideoId
      : initialVideos[0]?.id) || ""
  );

  React.useEffect(() => {
    if (initialVideoId && videos.some((v) => v.id === initialVideoId)) {
      setSelectedId(initialVideoId);
      setCurrentTime(0);
      setSeekRequest(null);
    }
  }, [initialVideoId, videos]);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [seekRequest, setSeekRequest] = React.useState<{
    time: number;
    nonce: number;
  } | null>(null);
  const [livePracticeAnalysis, setLivePracticeAnalysis] =
    React.useState<LivePracticeAnalysis | null>(null);
  const [isAnalyzingPractice, setIsAnalyzingPractice] = React.useState(false);

  const selectedVideo = videos.find((v) => v.id === selectedId) ?? videos[0];
  const latestPractice = selectedVideo
    ? submissions.find((s) => s.videoId === selectedVideo.id)
    : undefined;

  const handleSelectVideo = (id: string) => {
    setSelectedId(id);
    setCurrentTime(0);
    setSeekRequest(null);
    setLivePracticeAnalysis(null);
  };

  const handleSeek = React.useCallback((timestamp: number) => {
    setActiveTab("watch");
    setSeekRequest((prev) => ({
      time: timestamp,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const handlePracticeSubmitted = (submission: PracticeSubmission) => {
    setSubmissions((prev) => [submission, ...prev]);
  };

  if (!selectedVideo) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto mt-12 max-w-md"
      >
        <Card className="border-slate-200 bg-white text-center">
          <CardContent className="flex flex-col items-center gap-4 p-8">
            <motion.div
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"
            >
              <UploadCloud className="h-7 w-7" />
            </motion.div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-950">
              No Lessons Yet
            </h1>
            <Link href="/admin">
              <Button size="lg">
                <ShieldCheck className="h-4 w-4" />
                Admin Studio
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
    <div className="space-y-5 pb-8">
      {/* Top Controls Bar: Lesson Switcher + Watch / Practice Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {videos.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2">
            <Film className="h-4 w-4 text-indigo-600" />
            {videos.map((vid) => {
              const active = vid.id === selectedVideo.id;
              return (
                <button
                  key={vid.id}
                  type="button"
                  onClick={() => handleSelectVideo(vid.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer",
                    active
                      ? "border-slate-950 bg-slate-950 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                  )}
                >
                  <span className="max-w-[160px] truncate">{vid.title}</span>
                  <span className="opacity-70 tabular-nums">
                    {formatTimestamp(vid.duration)}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Film className="h-4 w-4 text-indigo-600" />
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "watch" | "practice")}
        >
          <TabsList>
            <TabsTrigger value="watch">
              <PlayCircle className="h-3.5 w-3.5" />
              Watch
            </TabsTrigger>
            <TabsTrigger value="practice">
              <Camera className="h-3.5 w-3.5" />
              Practice
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Single-Page Tabbed Lessons Section in 70:30 Layout */}
      <section aria-label="Therapy lesson and practice">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Left 70% Column: Video/Practice + Video Steps (scrolls while AI Support stays sticky) */}
          <div className="w-full space-y-5 lg:w-[70%]">
            <AnimatePresence mode="wait" initial={false}>
              {activeTab === "watch" ? (
                <motion.div
                  key={`watch-${selectedVideo.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <VideoPlayerPanel
                    video={selectedVideo}
                    currentTime={currentTime}
                    activeChapter={activeChapter}
                    seekRequest={seekRequest}
                    onTimeUpdate={setCurrentTime}
                    onSeek={handleSeek}
                    onStartPractice={() => setActiveTab("practice")}
                    onPracticeSessionComplete={setLivePracticeAnalysis}
                    onPracticeAnalyzingChange={setIsAnalyzingPractice}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key={`practice-${selectedVideo.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <PracticePanel
                    lesson={selectedVideo}
                    onSubmitted={handlePracticeSubmitted}
                    onComparingChange={setIsComparing}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Video Steps & Practice Ratings inside the 70% Video Column */}
            <div aria-label="Video steps" className="space-y-3">
              <ChaptersAccordionPanel
                chapters={selectedVideo.chapters}
                currentTime={currentTime}
                activeChapterId={activeChapter?.id}
                chapterRatings={latestPractice?.chapterRatings}
                onSeek={handleSeek}
              />
              <StepRatingsBar
                submission={latestPractice}
                isComparing={isComparing}
              />
            </div>
          </div>

          {/* Right 30% Column: Sticky AI Support */}
          <div className="w-full lg:sticky lg:top-[4.5rem] lg:w-[30%]">
            <div className="h-[620px] lg:h-[calc(100dvh-5.5rem)]">
              <AiSupportSection
                video={selectedVideo}
                currentTime={currentTime}
                onSeek={handleSeek}
                practiceAnalysis={livePracticeAnalysis}
                isAnalyzingPractice={isAnalyzingPractice}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
