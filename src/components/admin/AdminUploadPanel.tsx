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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { extractClientVideoTelemetry } from "@/lib/client-video-analyzer";
import type { VideoRecord } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

interface AdminUploadPanelProps {
  onUploaded: (video: VideoRecord) => void;
}

type StageId = "idle" | "telemetry" | "uploading" | "analyzing" | "done" | "error";

const CATEGORIES = [
  "Guided Walkthrough",
  "Therapy & Coaching",
  "Product Demo",
  "Training Module",
  "Educational Lesson",
];

async function createSampleDemoVideoFile(): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof MediaRecorder === "undefined") {
    throw new Error("Browser MediaRecorder is unavailable.");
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
    { bg: "#1e1b4b", accent: "#818cf8", label: "STEP 1 · OPENING", sub: "Context Setup" },
    { bg: "#042f2e", accent: "#2dd4bf", label: "STEP 2 · DEMO", sub: "Core Walkthrough" },
    { bg: "#3b0764", accent: "#e879f9", label: "STEP 3 · BREAKPOINT", sub: "Key Transition" },
    { bg: "#172554", accent: "#38bdf8", label: "STEP 4 · SUMMARY", sub: "Final Check" },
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

      ctx.fillStyle = scene.accent;
      ctx.fillRect(48, 72, 160, 6);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 24px sans-serif";
      ctx.fillText(scene.label, 48, 130);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "18px sans-serif";
      ctx.fillText(scene.sub, 48, 168);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "14px monospace";
      ctx.fillText(`TIME ${(elapsed / 1000).toFixed(1)}s / 8.0s`, 48, 308);

      requestAnimationFrame(draw);
    };
    draw();
  });

  await new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  const blob = new Blob(chunks, { type: "video/webm" });
  return new File([blob], "guided-session-sample.webm", { type: "video/webm" });
}

export function AdminUploadPanel({ onUploaded }: AdminUploadPanelProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState(CATEGORIES[0]);
  const [published, setPublished] = React.useState(true);

  const [stage, setStage] = React.useState<StageId>("idle");
  const [progress, setProgress] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(file.name)) {
      setErrorMessage("Please select a valid video file (.mp4, .webm, .mov, .m4v).");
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
      formData.append("category", category);
      formData.append("description", "");
      formData.append("published", String(published));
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
            reject(new Error("Invalid response from server"));
          }
        };

        xhr.onerror = () => reject(new Error("Network error while uploading video"));
        xhr.send(formData);
      });

      setStage("done");
      setProgress(100);
      setSelectedFile(null);
      setTitle("");
      onUploaded(uploadedRecord);
    } catch (err) {
      setStage("error");
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to analyze uploaded video."
      );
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
        setTitle("Guided Session Demo");
      }
      await runUploadAndAnalyze(sampleFile);
    } catch (err) {
      setStage("error");
      setErrorMessage(
        err instanceof Error ? err.message : "Could not generate sample video."
      );
    }
  };

  const isBusy = stage === "telemetry" || stage === "uploading" || stage === "analyzing";

  return (
    <Card className="border-slate-200 bg-white">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-4">
        <CardTitle className="flex items-center gap-2 text-lg font-extrabold text-slate-950">
          <UploadCloud className="h-5 w-5 text-indigo-600" />
          Upload &amp; Analyze Video
        </CardTitle>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isBusy}
          onClick={handleGenerateSample}
        >
          <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
          Demo Video
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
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
            "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition-all",
            isDragging
              ? "border-indigo-500 bg-indigo-50/70"
              : selectedFile
                ? "border-emerald-400 bg-emerald-50/40"
                : "border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-slate-100/70",
            isBusy && "pointer-events-none opacity-75"
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,.mp4,.webm,.mov,.m4v"
            className="hidden"
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
          />

          <div
            className={cn(
              "mb-2.5 flex h-12 w-12 items-center justify-center rounded-xl border",
              selectedFile
                ? "border-emerald-200 bg-emerald-100 text-emerald-700"
                : "border-indigo-200 bg-indigo-50 text-indigo-600"
            )}
          >
            {selectedFile ? <FileVideo className="h-6 w-6" /> : <Film className="h-6 w-6" />}
          </div>

          {selectedFile ? (
            <div className="space-y-0.5">
              <p className="text-sm font-extrabold text-slate-950">{selectedFile.name}</p>
              <p className="text-xs font-medium text-slate-500">
                {formatBytes(selectedFile.size)} · Click to replace
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-slate-900">
                Drop video or{" "}
                <span className="text-indigo-600 underline underline-offset-4">
                  browse file
                </span>
              </p>
              <p className="text-xs font-medium text-slate-500">
                MP4, WebM, MOV · Auto-chapters &amp; breakpoints
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Video Title"
            disabled={isBusy}
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            disabled={isBusy}
            className="flex h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-bold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              disabled={isBusy}
              className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
            />
            Publish to User View
          </label>

          <Button
            type="button"
            size="lg"
            disabled={!selectedFile || isBusy}
            onClick={() => selectedFile && runUploadAndAnalyze(selectedFile)}
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Upload &amp; Analyze
              </>
            )}
          </Button>
        </div>

        <AnimatePresence>
          {(isBusy || stage === "done") && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3.5"
            >
              <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-800">
                <span className="flex items-center gap-1.5">
                  {stage === "done" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Cpu className="h-4 w-4 animate-pulse text-indigo-600" />
                  )}
                  {stage === "telemetry"
                    ? "Extracting scene deltas..."
                    : stage === "uploading"
                      ? "Uploading video..."
                      : stage === "analyzing"
                        ? "Generating chapters & breakpoints..."
                        : "Ready on User View"}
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
            </motion.div>
          )}
        </AnimatePresence>

        {errorMessage && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700">
            {errorMessage}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
