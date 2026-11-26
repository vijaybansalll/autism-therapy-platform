"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Camera,
  CircleDot,
  Loader2,
  RotateCcw,
  Send,
  Square,
  Upload,
  User,
  Video,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionTooltip } from "@/components/ui/tooltip";
import { extractClientVideoTelemetry } from "@/lib/client-video-analyzer";
import type { PracticeSubmission, VideoRecord } from "@/lib/types";
import { formatTimestamp } from "@/lib/utils";

interface PracticePanelProps {
  lesson: VideoRecord;
  onSubmitted: (submission: PracticeSubmission) => void;
  onComparingChange?: (comparing: boolean) => void;
}

async function createSamplePracticeFile(): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder unavailable.");
  }

  const stream = canvas.captureStream(15);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  recorder.start(200);
  const totalMs = 5000;
  const started = performance.now();

  await new Promise<void>((resolve) => {
    const draw = () => {
      const elapsed = performance.now() - started;
      if (elapsed >= totalMs) {
        recorder.stop();
        resolve();
        return;
      }
      const step = Math.min(4, Math.floor((elapsed / totalMs) * 4) + 1);
      ctx.fillStyle = step % 2 === 0 ? "#eef2ff" : "#ecfdf5";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#4f46e5";
      ctx.beginPath();
      ctx.arc(80 + (elapsed / totalMs) * 320, 145, 42, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#0f172a";
      ctx.font = "600 20px sans-serif";
      ctx.fillText(`STEP ${step}`, 36, 64);

      requestAnimationFrame(draw);
    };
    draw();
  });

  await new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  const blob = new Blob(chunks, { type: "video/webm" });
  return new File([blob], "practice-sample.webm", { type: "video/webm" });
}

export function PracticePanel({
  lesson,
  onSubmitted,
  onComparingChange,
}: PracticePanelProps) {
  const [learnerName, setLearnerName] = React.useState("Child Learner");
  const [cameraReady, setCameraReady] = React.useState(false);
  const [isRecording, setIsRecording] = React.useState(false);
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const [recordedFile, setRecordedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const liveVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<BlobPart[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const stopCameraStream = React.useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraReady(false);
  }, []);

  React.useEffect(() => {
    return () => {
      stopCameraStream();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl, stopCameraStream]);

  React.useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  const enableCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Use Upload or Sample.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      setCameraReady(true);
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
      }
    } catch {
      setError("Camera blocked. Use Upload or Sample.");
    }
  };

  React.useEffect(() => {
    if (cameraReady && liveVideoRef.current && streamRef.current) {
      liveVideoRef.current.srcObject = streamRef.current;
    }
  }, [cameraReady]);

  const startRecording = () => {
    if (!streamRef.current) return;
    setError(null);
    chunksRef.current = [];
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setRecordedFile(null);

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(streamRef.current, { mimeType });

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: "video/webm" });
      const file = new File([blob], `practice-${Date.now()}.webm`, {
        type: "video/webm",
      });
      setRecordedFile(file);
      setPreviewUrl(URL.createObjectURL(blob));
      stopCameraStream();
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setIsRecording(true);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleResetRecording = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setRecordedFile(null);
    setError(null);
  };

  const handleClipPicked = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    stopCameraStream();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setRecordedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleGenerateSample = async () => {
    setError(null);
    try {
      stopCameraStream();
      const sample = await createSamplePracticeFile();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setRecordedFile(sample);
      setPreviewUrl(URL.createObjectURL(sample));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sample failed.");
    }
  };

  const handleSubmitPractice = async () => {
    if (!recordedFile || isSubmitting) return;
    setIsSubmitting(true);
    onComparingChange?.(true);
    setError(null);

    try {
      let duration = Math.max(4, recordingSeconds || 6);
      let posterDataUrl: string | undefined;
      let sceneSamples: Array<{
        timestamp: number;
        deltaScore: number;
        thumbnailDataUrl?: string;
      }> = [];

      try {
        const telemetry = await extractClientVideoTelemetry(recordedFile);
        duration = telemetry.duration;
        posterDataUrl = telemetry.posterDataUrl;
        sceneSamples = telemetry.sceneSamples;
      } catch {
        // fallback duration
      }

      const formData = new FormData();
      formData.append("file", recordedFile);
      formData.append("videoId", lesson.id);
      formData.append("learnerName", learnerName.trim() || "Child Learner");
      formData.append("duration", String(duration));
      if (posterDataUrl) formData.append("posterDataUrl", posterDataUrl);
      formData.append("sceneSamples", JSON.stringify(sceneSamples));

      const res = await fetch("/api/practice", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        submission?: PracticeSubmission;
        error?: string;
      };
      if (!res.ok || !data.submission) {
        throw new Error(data.error || "Submit failed.");
      }

      onSubmitted(data.submission);
      handleResetRecording();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submit failed.");
    } finally {
      setIsSubmitting(false);
      onComparingChange?.(false);
    }
  };

  return (
    <Card className="overflow-hidden border-slate-200 bg-white shadow-sm">
      <CardContent className="space-y-4 p-4">
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
          {previewUrl ? (
            <video
              src={previewUrl}
              controls
              playsInline
              className="h-full w-full object-contain"
            />
          ) : cameraReady ? (
            <video
              ref={liveVideoRef}
              autoPlay
              muted
              playsInline
              className="h-full w-full scale-x-[-1] object-cover"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center text-white">
              <motion.div
                animate={{ scale: [1, 1.06, 1] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20"
              >
                <Video className="h-7 w-7 text-indigo-300" />
              </motion.div>

              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={enableCamera}
                >
                  <Camera className="h-4 w-4" />
                  Camera
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <Upload className="h-4 w-4" />
                  Upload
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateSample}
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <Wand2 className="h-4 w-4" />
                  Sample
                </Button>
              </div>
            </div>
          )}

          {isRecording && (
            <Badge
              variant="destructive"
              className="absolute left-3 top-3 tabular-nums shadow-md"
            >
              <CircleDot className="h-3 w-3 animate-pulse" />
              {formatTimestamp(recordingSeconds)}
            </Badge>
          )}

          {/* Shimmer Loader Overlay while submitting & comparing */}
          <AnimatePresence>
            {isSubmitting && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-white/90 backdrop-blur-sm"
              >
                <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                <Skeleton className="h-2 w-40 rounded-full" />
              </motion.div>
            )}
          </AnimatePresence>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,.mp4,.webm,.mov,.m4v"
            className="hidden"
            onChange={(e) => handleClipPicked(e.target.files?.[0])}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 sm:max-w-[200px]">
            <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={learnerName}
              onChange={(e) => setLearnerName(e.target.value)}
              placeholder="Name"
              aria-label="Child name"
              className="h-9 pl-8 text-xs font-semibold"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {cameraReady && !isRecording && (
              <Button type="button" size="sm" onClick={startRecording}>
                <CircleDot className="h-4 w-4 text-rose-400" />
                Record
              </Button>
            )}

            {isRecording && (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={stopRecording}
              >
                <Square className="h-3.5 w-3.5 fill-white" />
                Stop
              </Button>
            )}

            {recordedFile && (
              <>
                <ActionTooltip label="Retake practice video">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="Retake"
                    onClick={handleResetRecording}
                    disabled={isSubmitting}
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                </ActionTooltip>
                <ActionTooltip label="Send to Admin & compare with lesson">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSubmitPractice}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Send &amp; Rate
                  </Button>
                </ActionTooltip>
              </>
            )}
          </div>
        </div>

        {error && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
