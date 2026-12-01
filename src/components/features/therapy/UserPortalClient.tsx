"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, ShieldCheck, UploadCloud } from "lucide-react";
import { TherapyCatalog } from "@/components/features/therapy/TherapyCatalog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  LivePracticeAnalysis,
  PracticeCheckAlert,
  PracticeSubmission,
  VideoRecord,
} from "@/shared/types/domain";

const loadVideoPlayerPanel = () =>
  import("@/components/features/therapy/VideoPlayerPanel").then(
    (mod) => mod.VideoPlayerPanel
  );
const loadChaptersAccordionPanel = () =>
  import("@/components/features/therapy/ChaptersAccordionPanel").then(
    (mod) => mod.ChaptersAccordionPanel
  );
const loadStepRatingsBar = () =>
  import("@/components/features/therapy/StepRatingsBar").then(
    (mod) => mod.StepRatingsBar
  );
const loadAiSupportSection = () =>
  import("@/components/features/ai-support/AiSupportSection").then(
    (mod) => mod.AiSupportSection
  );

const VideoPlayerPanel = dynamic(loadVideoPlayerPanel, {
  loading: () => (
    <div className="surface-card overflow-hidden rounded-2xl">
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="space-y-3 p-4">
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-44 rounded-lg" />
          <Skeleton className="h-8 w-20 rounded-lg" />
        </div>
      </div>
    </div>
  ),
});

const ChaptersAccordionPanel = dynamic(loadChaptersAccordionPanel, {
  loading: () => (
    <div className="surface-card space-y-2 rounded-2xl p-4">
      <Skeleton className="h-5 w-28 rounded-md" />
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-14 w-full rounded-xl" />
    </div>
  ),
});

const StepRatingsBar = dynamic(loadStepRatingsBar);

const AiSupportSection = dynamic(loadAiSupportSection, {
  loading: () => (
    <div className="surface-card flex h-full flex-col justify-between rounded-2xl p-4">
      <Skeleton className="h-6 w-28 rounded-md" />
      <div className="flex flex-col items-center gap-3 py-10">
        <Skeleton className="h-28 w-28 rounded-full" />
        <Skeleton className="h-4 w-48 rounded-md" />
      </div>
      <Skeleton className="h-20 w-full rounded-2xl" />
    </div>
  ),
});

interface UserPortalClientProps {
  initialVideos: VideoRecord[];
  initialVideoId?: string;
  initialSubmissions?: PracticeSubmission[];
}

export function UserPortalClient({
  initialVideos,
  initialVideoId,
  initialSubmissions = [],
}: UserPortalClientProps) {
  const [videos] = React.useState<VideoRecord[]>(initialVideos);
  const [submissions] = React.useState<PracticeSubmission[]>(initialSubmissions);
  const [selectedId, setSelectedId] = React.useState<string | null>(() =>
    initialVideoId && initialVideos.some((v) => v.id === initialVideoId)
      ? initialVideoId
      : null
  );

  const [currentTime, setCurrentTime] = React.useState(0);
  const [seekRequest, setSeekRequest] = React.useState<{
    time: number;
    nonce: number;
  } | null>(null);
  const [livePracticeAnalysis, setLivePracticeAnalysis] =
    React.useState<LivePracticeAnalysis | null>(null);
  const [practiceCheckAlert, setPracticeCheckAlert] =
    React.useState<PracticeCheckAlert | null>(null);
  const [isAnalyzingPractice, setIsAnalyzingPractice] = React.useState(false);
  const [videoCompletedNonce, setVideoCompletedNonce] = React.useState(0);

  const applyVideoSelection = React.useCallback(
    (nextId: string | null) => {
      const validId =
        nextId && videos.some((v) => v.id === nextId) ? nextId : null;
      setSelectedId(validId);
      setCurrentTime(0);
      setSeekRequest(null);
      setLivePracticeAnalysis(null);
      setPracticeCheckAlert(null);
      setVideoCompletedNonce(0);
    },
    [videos]
  );

  React.useEffect(() => {
    applyVideoSelection(initialVideoId ?? null);
  }, [initialVideoId, applyVideoSelection]);

  React.useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      applyVideoSelection(params.get("video"));
    };
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [applyVideoSelection]);

  // Preload watch-view chunks during browser idle time so opening a therapy is instant
  React.useEffect(() => {
    if (selectedId) return;
    const preload = () => {
      void loadVideoPlayerPanel();
      void loadChaptersAccordionPanel();
      void loadAiSupportSection();
    };
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const idleId = window.requestIdleCallback(preload, { timeout: 1500 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timer = globalThis.setTimeout(preload, 800);
    return () => globalThis.clearTimeout(timer);
  }, [selectedId]);

  const selectedVideo = selectedId
    ? videos.find((v) => v.id === selectedId) ?? null
    : null;

  const latestPractice = selectedVideo
    ? submissions.find((s) => s.videoId === selectedVideo.id)
    : undefined;

  const handleOpenTherapy = (id: string) => {
    applyVideoSelection(id);
    const targetUrl = `/?video=${encodeURIComponent(id)}`;
    window.history.pushState(null, "", targetUrl);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const handleBackToTherapies = () => {
    applyVideoSelection(null);
    window.history.pushState(null, "", "/");
    window.scrollTo({ top: 0, behavior: "instant" });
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
          <CardContent className="p-2">
            <EmptyState
              icon={UploadCloud}
              title="No data found"
              description="No therapy videos have been published yet. Upload and publish a lesson in Admin Studio."
              action={
                <Link href="/admin" prefetch>
                  <Button size="lg">
                    <ShieldCheck className="h-4 w-4" />
                    Admin Studio
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              }
            />
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  if (!selectedVideo) {
    return (
      <TherapyCatalog videos={videos} onSelectTherapy={handleOpenTherapy} />
    );
  }

  const activeChapter =
    selectedVideo.chapters.find(
      (c) => currentTime >= c.startTime && currentTime < c.endTime
    ) ?? selectedVideo.chapters[0];

  return (
    <motion.div
      key={`portal-${selectedVideo.id}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-4 pb-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBackToTherapies}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/95 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Therapies
        </button>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600">
          <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
          {selectedVideo.category}
        </span>
      </div>

      <section aria-label="Therapy lesson and AI support">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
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
                onPracticeCheckAlert={setPracticeCheckAlert}
                onVideoCompleted={() => setVideoCompletedNonce((n) => n + 1)}
              />
            </motion.div>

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

          <div className="w-full lg:sticky lg:top-[4.5rem] lg:w-[30%]">
            <div className="h-[620px] lg:h-[calc(100dvh-5.5rem)]">
              <AiSupportSection
                video={selectedVideo}
                currentTime={currentTime}
                onSeek={handleSeek}
                practiceAnalysis={livePracticeAnalysis}
                isAnalyzingPractice={isAnalyzingPractice}
                practiceCheckAlert={practiceCheckAlert}
                videoCompletedNonce={videoCompletedNonce}
              />
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
