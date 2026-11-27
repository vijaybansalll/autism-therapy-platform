"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Film,
  Layers,
  Play,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { AiSupportSection } from "@/components/user/AiSupportSection";
import { ChaptersAccordionPanel } from "@/components/user/ChaptersAccordionPanel";
import { StepRatingsBar } from "@/components/user/StepRatingsBar";
import { VideoPlayerPanel } from "@/components/user/VideoPlayerPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type {
  LivePracticeAnalysis,
  PracticeSubmission,
  VideoRecord,
} from "@/lib/types";
import { formatTimestamp } from "@/lib/utils";

interface UserPortalClientProps {
  initialVideos: VideoRecord[];
  initialVideoId?: string;
  initialTab?: "watch" | "practice";
  initialSubmissions?: PracticeSubmission[];
}

export function UserPortalClient({
  initialVideos,
  initialVideoId,
  initialSubmissions = [],
}: UserPortalClientProps) {
  const router = useRouter();
  const [videos] = React.useState<VideoRecord[]>(initialVideos);
  const [submissions] = React.useState<PracticeSubmission[]>(initialSubmissions);
  const [selectedId, setSelectedId] = React.useState<string | null>(() =>
    initialVideoId && initialVideos.some((v) => v.id === initialVideoId)
      ? initialVideoId
      : null
  );

  React.useEffect(() => {
    if (initialVideoId && videos.some((v) => v.id === initialVideoId)) {
      setSelectedId(initialVideoId);
      setCurrentTime(0);
      setSeekRequest(null);
      setLivePracticeAnalysis(null);
    } else if (!initialVideoId) {
      setSelectedId(null);
      setCurrentTime(0);
      setSeekRequest(null);
      setLivePracticeAnalysis(null);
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

  const selectedVideo = selectedId
    ? videos.find((v) => v.id === selectedId) ?? null
    : null;

  const latestPractice = selectedVideo
    ? submissions.find((s) => s.videoId === selectedVideo.id)
    : undefined;

  const handleOpenTherapy = (id: string) => {
    setSelectedId(id);
    setCurrentTime(0);
    setSeekRequest(null);
    setLivePracticeAnalysis(null);
    router.push(`/?video=${encodeURIComponent(id)}`, { scroll: true });
  };

  const handleBackToTherapies = () => {
    setSelectedId(null);
    setCurrentTime(0);
    setSeekRequest(null);
    setLivePracticeAnalysis(null);
    router.push("/", { scroll: true });
  };

  const handleSeek = React.useCallback((timestamp: number) => {
    setSeekRequest((prev) => ({
      time: timestamp,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  if (videos.length === 0) {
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
              No Therapies Yet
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

  // Therapies Catalog View (Default when no therapy is opened)
  if (!selectedVideo) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 pb-12">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200/80 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                Therapies
              </h1>
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">
                {videos.length}
              </span>
            </div>
            <p className="text-sm text-slate-500">
              Select a guided therapy session to open the video lesson and AI
              Support assistant.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((vid, idx) => (
            <motion.button
              key={vid.id}
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.04 }}
              onClick={() => handleOpenTherapy(vid.id)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-left shadow-xs transition-all hover:border-slate-300 hover:shadow-md cursor-pointer"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                {vid.posterDataUrl ? (
                  <img
                    src={vid.posterDataUrl}
                    alt={vid.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-500">
                    <Film className="h-8 w-8" />
                  </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />

                <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs tabular-nums">
                  <Clock className="h-3 w-3" />
                  {formatTimestamp(vid.duration)}
                </span>

                <span className="absolute inset-0 m-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-slate-950 opacity-0 shadow-lg transition-all duration-200 group-hover:scale-105 group-hover:opacity-100">
                  <Play className="ml-0.5 h-4 w-4 fill-slate-950" />
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {vid.category}
                      </span>
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold capitalize text-indigo-700">
                        {vid.subscriptionType ?? "basic"}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 tabular-nums">
                      <Layers className="h-3 w-3 text-indigo-600" />
                      {vid.chapters.length} steps
                    </span>
                  </div>

                  <h2 className="line-clamp-1 text-base font-semibold tracking-tight text-slate-950">
                    {vid.title}
                  </h2>

                  <p className="line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {vid.description || vid.analysis.overview}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-slate-900">
                  <span>Open Therapy</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-slate-950" />
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      </div>
    );
  }

  const activeChapter =
    selectedVideo.chapters.find(
      (c) => currentTime >= c.startTime && currentTime < c.endTime
    ) ?? selectedVideo.chapters[0];

  return (
    <div className="space-y-4 pb-8">
      <div>
        <button
          type="button"
          onClick={handleBackToTherapies}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Therapies
        </button>
      </div>

      {/* Single-Page Therapy Lesson + Sticky AI Support in 70:30 Layout */}
      <section aria-label="Therapy lesson and AI support">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Left 70% Column: Video + Video Steps (scrolls while AI Support stays sticky) */}
          <div className="w-full space-y-5 lg:w-[70%]">
            <motion.div
              key={`watch-${selectedVideo.id}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <VideoPlayerPanel
                video={selectedVideo}
                currentTime={currentTime}
                activeChapter={activeChapter}
                seekRequest={seekRequest}
                onTimeUpdate={setCurrentTime}
                onSeek={handleSeek}
                onPracticeSessionComplete={setLivePracticeAnalysis}
                onPracticeAnalyzingChange={setIsAnalyzingPractice}
              />
            </motion.div>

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
                isComparing={isAnalyzingPractice}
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
