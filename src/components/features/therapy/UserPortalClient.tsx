"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, ShieldCheck, UploadCloud } from "lucide-react";
import { AiSupportSection } from "@/components/features/ai-support/AiSupportSection";
import { ChaptersAccordionPanel } from "@/components/features/therapy/ChaptersAccordionPanel";
import { StepRatingsBar } from "@/components/features/therapy/StepRatingsBar";
import { TherapyCatalog } from "@/components/features/therapy/TherapyCatalog";
import { VideoPlayerPanel } from "@/components/features/therapy/VideoPlayerPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type {
  LivePracticeAnalysis,
  PracticeSubmission,
  VideoRecord,
} from "@/shared/types/domain";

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
          <CardContent className="p-2">
            <EmptyState
              icon={UploadCloud}
              title="No data found"
              description="No therapy videos have been published yet. Upload and publish a lesson in Admin Studio."
              action={
                <Link href="/admin">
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
    <div className="space-y-4 pb-8">
      <div>
        <button
          type="button"
          onClick={handleBackToTherapies}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Therapies
        </button>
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
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
