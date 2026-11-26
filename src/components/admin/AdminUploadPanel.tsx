"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  CheckCircle2,
  Cpu,
  FileVideo,
  Film,
  Loader2,
  Sparkles,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionTooltip } from "@/components/ui/tooltip";
import { extractClientVideoTelemetry } from "@/lib/client-video-analyzer";
import type { VideoRecord } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

interface AdminUploadPanelProps {
  onUploaded: (video: VideoRecord) => void;
  onAnalyzingChange?: (analyzing: boolean) => void;
  variant?: "hero" | "compact";
}

type StageId = "idle" | "telemetry" | "uploading" | "analyzing" | "done" | "error";

async function createSampleDemoVideoFile(): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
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

  const scenes = [
    { bg: "#1e1b4b", accent: "#818cf8", label: "01 · VISUAL CUE" },
    { bg: "#042f2e", accent: "#2dd4bf", label: "02 · MODELING" },
    { bg: "#3b0764", accent: "#e879f9", label: "03 · WAIT TIME" },
    { bg: "#172554", accent: "#38bdf8", label: "04 · REINFORCE" },
  ];

  recorder.start(200);
  const totalMs = 8000;
  const startTime = performance.now();

  await new Promise<void>((resolve) => {
    const draw = () => {
      const elapsed = performance.now() - startTime;
      if (elapsed >= totalMs) {
        recorder.stop();
        resolve();
        return;
      }

      const sceneIdx = Math.min(3, Math.floor((elapsed / totalMs) * 4));
      const scene = scenes[sceneIdx];
      const progress = (elapsed % (totalMs / 4)) / (totalMs / 4);

      ctx.fillStyle = scene.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = `${scene.accent}33`;
      ctx.beginPath();
      ctx.arc(120 + progress * 400, 180, 75, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "600 26px sans-serif";
      ctx.fillText(scene.label, 48, 150);

      requestAnimationFrame(draw);
    };
    draw();
  });

  await new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  const blob = new Blob(chunks, { type: "video/webm" });
  return new File([blob], "therapy-lesson-demo.webm", { type: "video/webm" });
}

export function AdminUploadPanel({
  onUploaded,
  onAnalyzingChange,
  variant = "compact",
}: AdminUploadPanelProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [title, setTitle] = React.useState("");

  const [stage, setStage] = React.useState<StageId>("idle");
  const [progress, setProgress] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(file.name)) {
      setErrorMessage("Invalid video file.");
      return;
    }
    setErrorMessage(null);
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(
        file.name
          .replace(/\.[^/.]+$/, "")
          .replace(/[_-]+/g, " ")
          .trim()
      );
    }
    setStage("idle");
  };

  const runUploadAndAnalyze = async (fileToUpload: File) => {
    setErrorMessage(null);
    setStage("telemetry");
    setProgress(5);
    onAnalyzingChange?.(true);

    try {
      let duration = 24;
      let width = 1280;
      let height = 720;
      let posterDataUrl: string | undefined;
      let sceneSamples: Array<{
        timestamp: number;
        deltaScore: number;
        thumbnailDataUrl?: string;
      }> = [];

      try {
        const telemetry = await extractClientVideoTelemetry(fileToUpload, (pct) => {
          setProgress(Math.round(pct * 0.45));
        });
        duration = telemetry.duration;
        width = telemetry.width;
        height = telemetry.height;
        posterDataUrl = telemetry.posterDataUrl;
        sceneSamples = telemetry.sceneSamples;
      } catch {
        setProgress(45);
      }

      setStage("uploading");
      const formData = new FormData();
      formData.append("file", fileToUpload);
      formData.append("title", title.trim() || fileToUpload.name.replace(/\.[^/.]+$/, ""));
      formData.append("category", "Therapy & Coaching");
      formData.append("description", "");
      formData.append("published", "true");
      formData.append("duration", String(duration));
      formData.append("width", String(width));
      formData.append("height", String(height));
      if (posterDataUrl) formData.append("posterDataUrl", posterDataUrl);
      formData.append("sceneSamples", JSON.stringify(sceneSamples));

      const uploadedRecord = await new Promise<VideoRecord>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/videos");

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = 45 + Math.round((event.loaded / event.total) * 35);
            setProgress(pct);
            if (event.loaded >= event.total) {
              setStage("analyzing");
              setProgress(88);
            }
          }
        };

        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText) as {
              video?: VideoRecord;
              error?: string;
            };
            if (xhr.status >= 200 && xhr.status < 300 && parsed.video) {
              resolve(parsed.video);
            } else {
              reject(new Error(parsed.error || "Upload failed"));
            }
          } catch {
            reject(new Error("Invalid response"));
          }
        };

        xhr.onerror = () => reject(new Error("Upload network error"));
        xhr.send(formData);
      });

      setStage("done");
      setProgress(100);
      setSelectedFile(null);
      setTitle("");
      onUploaded(uploadedRecord);
    } catch (err) {
      setStage("error");
      setErrorMessage(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      onAnalyzingChange?.(false);
    }
  };

  const handleGenerateSample = async () => {
    try {
      setErrorMessage(null);
      setStage("telemetry");
      setProgress(5);
      const sampleFile = await createSampleDemoVideoFile();
      setSelectedFile(sampleFile);
      if (!title.trim()) {
        setTitle("Joint Attention Therapy");
      }
      await runUploadAndAnalyze(sampleFile);
    } catch (err) {
      setStage("error");
      setErrorMessage(err instanceof Error ? err.message : "Sample failed.");
    }
  };

  const isBusy = stage === "telemetry" || stage === "uploading" || stage === "analyzing";
  const isHero = variant === "hero";

  return (
    <Card className={cn("border-slate-200 bg-white", isHero && "shadow-md")}>
      <CardContent className={cn("space-y-4", isHero ? "p-6 sm:p-8" : "space-y-3 p-4")}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UploadCloud className={cn("text-indigo-600", isHero ? "h-5 w-5" : "h-4 w-4")} />
            <span className={cn("font-semibold text-slate-950", isHero ? "text-base" : "text-sm")}>
              Upload Video
            </span>
          </div>
          <ActionTooltip label="Generate & upload sample therapy video">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={handleGenerateSample}
            >
              <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
              Demo
            </Button>
          </ActionTooltip>
        </div>

        {/* Interactive Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFilePicked(e.dataTransfer.files[0]);
          }}
          onClick={() => !isBusy && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !isBusy) {
              fileInputRef.current?.click();
            }
          }}
          className={cn(
            "relative flex cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed transition-all",
            isHero
              ? "flex-col items-center justify-center gap-3 p-10 text-center"
              : "items-center gap-3 rounded-xl p-3.5",
            isDragging
              ? "border-indigo-500 bg-indigo-50/70"
              : selectedFile
                ? "border-emerald-400 bg-emerald-50/40"
                : "border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-slate-100/70",
            isBusy && "pointer-events-none"
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,.mp4,.webm,.mov,.m4v"
            className="hidden"
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
          />

          <motion.div
            animate={isBusy ? { y: [0, -3, 0] } : {}}
            transition={{ repeat: Infinity, duration: 1.4 }}
            className={cn(
              "flex shrink-0 items-center justify-center rounded-2xl border",
              isHero ? "h-16 w-16" : "h-10 w-10 rounded-xl",
              selectedFile
                ? "border-emerald-200 bg-emerald-100 text-emerald-700"
                : "border-indigo-200 bg-indigo-50 text-indigo-600"
            )}
          >
            {selectedFile ? (
              <FileVideo className={isHero ? "h-8 w-8" : "h-5 w-5"} />
            ) : (
              <Film className={isHero ? "h-8 w-8" : "h-5 w-5"} />
            )}
          </motion.div>

          <div className={cn("min-w-0", isHero ? "space-y-1" : "flex-1 text-left")}>
            {selectedFile ? (
              <>
                <p className={cn("truncate font-semibold text-slate-950", isHero ? "text-sm" : "text-xs")}>
                  {selectedFile.name}
                </p>
                <p className="text-xs font-semibold text-slate-500">
                  {formatBytes(selectedFile.size)}
                </p>
              </>
            ) : (
              <p className={cn("font-semibold text-slate-600", isHero ? "text-sm" : "text-xs")}>
                Drop video or <span className="text-indigo-600">browse</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative min-w-0 flex-1">
            <Film className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              aria-label="Lesson title"
              disabled={isBusy}
              className={cn("pl-8 font-semibold", isHero ? "h-10 text-sm" : "h-9 text-xs")}
            />
          </div>

          <Button
            type="button"
            size={isHero ? "default" : "sm"}
            disabled={!selectedFile || isBusy}
            onClick={() => selectedFile && runUploadAndAnalyze(selectedFile)}
            className={cn("shrink-0", isHero ? "h-10 px-5" : "h-9")}
          >
            {isBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Analyze
          </Button>
        </div>

        {/* Live Progress + Skeleton Preview while analyzing */}
        <AnimatePresence>
          {(isBusy || stage === "done") && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-2.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3.5"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                <span className="flex items-center gap-1.5">
                  {stage === "done" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Cpu className="h-4 w-4 animate-pulse text-indigo-600" />
                  )}
                  {stage === "done" ? "Ready" : "Analyzing..."}
                </span>
                <Badge variant={stage === "done" ? "success" : "default"} className="tabular-nums">
                  {progress}%
                </Badge>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ ease: "easeOut", duration: 0.25 }}
                  className={cn(
                    "h-full rounded-full",
                    stage === "done" ? "bg-emerald-600" : "bg-indigo-600"
                  )}
                />
              </div>
              {isBusy && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <Skeleton className="h-6 rounded-lg" />
                  <Skeleton className="h-6 rounded-lg" />
                  <Skeleton className="h-6 rounded-lg" />
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {errorMessage && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {errorMessage}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
