"use client";

import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  CheckCircle2,
  Cpu,
  Film,
  Loader2,
  Play,
  Sparkles,
  UploadCloud,
  Wand2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionTooltip } from "@/components/ui/tooltip";
import { extractClientVideoTelemetry } from "@/lib/client-video-analyzer";
import type { SubscriptionTier, VideoRecord } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

interface AdminUploadPanelProps {
  onUploaded: (video: VideoRecord) => void;
  onAnalyzingChange?: (analyzing: boolean) => void;
  variant?: "hero" | "compact";
  defaultSubscriptionType?: SubscriptionTier;
}

type StageId = "idle" | "telemetry" | "uploading" | "analyzing" | "done" | "error";

const CATEGORIES = [
  "Therapy & Coaching",
  "Speech & Communication",
  "Sensory Regulation",
  "Social Interaction",
  "Daily Routines",
] as const;

const SUBSCRIPTION_TIERS: Array<{ id: SubscriptionTier; label: string }> = [
  { id: "basic", label: "Basic" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advance", label: "Advance" },
  { id: "ultra", label: "Ultra" },
];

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
  defaultSubscriptionType = "basic",
}: AdminUploadPanelProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);

  React.useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [subscriptionType, setSubscriptionType] =
    React.useState<SubscriptionTier>(defaultSubscriptionType);

  React.useEffect(() => {
    setSubscriptionType(defaultSubscriptionType);
  }, [defaultSubscriptionType]);
  const [category, setCategory] = React.useState<string>(CATEGORIES[0]);
  const [targetAge, setTargetAge] = React.useState("3–8 years");
  const [therapyGoal, setTherapyGoal] = React.useState("");

  const [stage, setStage] = React.useState<StageId>("idle");
  const [progress, setProgress] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    if (
      !file.type.startsWith("video/") &&
      !/\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(file.name)
    ) {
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

  const runUploadAndAnalyze = async (
    fileToUpload: File,
    overrides?: {
      title?: string;
      description?: string;
      therapyGoal?: string;
    }
  ) => {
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
        const telemetry = await extractClientVideoTelemetry(
          fileToUpload,
          (pct) => {
            setProgress(Math.round(pct * 0.45));
          }
        );
        duration = telemetry.duration;
        width = telemetry.width;
        height = telemetry.height;
        posterDataUrl = telemetry.posterDataUrl;
        sceneSamples = telemetry.sceneSamples;
      } catch {
        setProgress(45);
      }

      setStage("uploading");
      const finalTitle =
        overrides?.title?.trim() ||
        title.trim() ||
        fileToUpload.name.replace(/\.[^/.]+$/, "");
      const finalDescription =
        overrides?.description?.trim() ?? description.trim();
      const finalGoal = overrides?.therapyGoal?.trim() ?? therapyGoal.trim();

      const formData = new FormData();
      formData.append("file", fileToUpload);
      formData.append("title", finalTitle);
      formData.append("description", finalDescription);
      formData.append("category", category);
      formData.append("subscriptionType", subscriptionType);
      formData.append("targetAge", targetAge.trim());
      formData.append("therapyGoal", finalGoal);
      // Submit as Draft first so admin reviews/edits AI-generated FAQs before Publish
      formData.append("published", "false");
      formData.append("duration", String(duration));
      formData.append("width", String(width));
      formData.append("height", String(height));
      if (posterDataUrl) formData.append("posterDataUrl", posterDataUrl);
      formData.append("sceneSamples", JSON.stringify(sceneSamples));

      const uploadedRecord = await new Promise<VideoRecord>(
        (resolve, reject) => {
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
        }
      );

      setStage("done");
      setProgress(100);
      setSelectedFile(null);
      setTitle("");
      setDescription("");
      setTherapyGoal("");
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
      const demoTitle = title.trim() || "Joint Attention Therapy";
      const demoDescription =
        description.trim() ||
        "Guided caregiver-child visual cueing, modeling, wait time, and positive reinforcement session.";
      const demoGoal =
        therapyGoal.trim() || "Build sustained eye contact and shared attention";
      if (!title.trim()) setTitle(demoTitle);
      if (!description.trim()) setDescription(demoDescription);
      if (!therapyGoal.trim()) setTherapyGoal(demoGoal);

      await runUploadAndAnalyze(sampleFile, {
        title: demoTitle,
        description: demoDescription,
        therapyGoal: demoGoal,
      });
    } catch (err) {
      setStage("error");
      setErrorMessage(err instanceof Error ? err.message : "Sample failed.");
    }
  };

  const isBusy =
    stage === "telemetry" || stage === "uploading" || stage === "analyzing";
  const isHero = variant === "hero";

  const dropzoneBox = (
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
      onClick={() => !selectedFile && !isBusy && fileInputRef.current?.click()}
      role={!selectedFile ? "button" : undefined}
      tabIndex={!selectedFile ? 0 : undefined}
      onKeyDown={(e) => {
        if (
          !selectedFile &&
          (e.key === "Enter" || e.key === " ") &&
          !isBusy
        ) {
          fileInputRef.current?.click();
        }
      }}
      className={cn(
        "relative flex flex-col justify-center overflow-hidden rounded-2xl border transition-all",
        isHero && "h-full min-h-[300px]",
        selectedFile
          ? isDragging
            ? "border-2 border-dashed border-indigo-500 bg-indigo-50/40 p-3.5 ring-4 ring-indigo-500/10"
            : "border-slate-200 bg-slate-50/70 p-3.5"
          : isDragging
            ? "cursor-pointer border-2 border-dashed border-indigo-500 bg-indigo-50/70 ring-4 ring-indigo-500/10"
            : "cursor-pointer border-2 border-dashed border-slate-300/90 bg-slate-50/60 hover:border-indigo-400 hover:bg-slate-100/60",
        !selectedFile && (isHero ? "p-8" : "p-4"),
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

      <AnimatePresence mode="wait" initial={false}>
        {!selectedFile ? (
          <motion.div
            key="dropzone-empty"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className={cn(
              "flex items-center",
              isHero
                ? "flex-col justify-center gap-3 text-center"
                : "gap-3 text-left"
            )}
          >
            {/* Animated Stacked Icon Graphic */}
            <div className="relative flex items-center justify-center">
              <motion.div
                animate={
                  isDragging
                    ? { scale: 1.08, y: -4, rotate: -6 }
                    : { y: [0, -2, 0] }
                }
                transition={
                  isDragging
                    ? { type: "spring", stiffness: 400, damping: 22 }
                    : { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
                }
                className={cn(
                  "relative z-10 flex items-center justify-center rounded-2xl border border-slate-200 bg-white text-indigo-600 shadow-xs",
                  isHero ? "h-12 w-12" : "h-10 w-10 rounded-xl"
                )}
              >
                <UploadCloud className={isHero ? "h-5 w-5" : "h-4 w-4"} />
              </motion.div>
              <motion.div
                animate={
                  isDragging
                    ? { x: 10, rotate: 10, opacity: 1 }
                    : { x: 6, rotate: 6, opacity: 0.7 }
                }
                className={cn(
                  "absolute rounded-2xl border border-slate-200 bg-indigo-50/80",
                  isHero ? "h-12 w-12" : "h-10 w-10 rounded-xl"
                )}
              />
            </div>

            <div className="space-y-1">
              <p
                className={cn(
                  "font-semibold text-slate-800",
                  isHero ? "text-sm" : "text-xs"
                )}
              >
                {isDragging ? (
                  "Drop video to attach"
                ) : (
                  <>
                    Drop therapy video or{" "}
                    <span className="text-indigo-600">browse</span>
                  </>
                )}
              </p>
              <p className="text-[11px] font-medium text-slate-400">
                MP4, WebM, MOV · Preview &amp; AI FAQ extraction
              </p>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="dropzone-preview"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="flex h-full flex-col justify-between gap-3"
          >
            {isHero ? (
              <>
                {/* Full Uploaded Video Preview Inside Same Drag-and-Drop Box */}
                <div className="relative flex-1 overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                  {previewUrl ? (
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="aspect-video h-full max-h-[260px] w-full object-contain"
                    />
                  ) : (
                    <div className="flex aspect-video w-full items-center justify-center text-slate-500">
                      <Film className="h-8 w-8" />
                    </div>
                  )}

                  {isBusy && (
                    <motion.div
                      animate={{ opacity: [0.35, 0.75, 0.35] }}
                      transition={{ duration: 1.2, repeat: Infinity }}
                      className="pointer-events-none absolute inset-0 rounded-xl border-2 border-indigo-400/80"
                    />
                  )}
                </div>

                {/* File Metadata & Actions Bar Inside Dropzone Box */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-950 sm:text-sm">
                      {selectedFile.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
                      <span className="tabular-nums">
                        {formatBytes(selectedFile.size)}
                      </span>
                      <span>·</span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 font-semibold",
                          isBusy
                            ? "text-indigo-600"
                            : stage === "done"
                              ? "text-emerald-600"
                              : "text-slate-600"
                        )}
                      >
                        {isBusy && (
                          <span className="h-1.5 w-1.5 animate-ping rounded-full bg-indigo-600" />
                        )}
                        {stage === "telemetry"
                          ? "Scanning frames…"
                          : stage === "uploading"
                            ? "Uploading video…"
                            : stage === "analyzing"
                              ? "Generating FAQs…"
                              : stage === "done"
                                ? "Ready"
                                : "Drop another file to replace"}
                      </span>
                    </div>
                  </div>

                  {isBusy ? (
                    <Badge variant="default" className="shrink-0 tabular-nums">
                      {progress}%
                    </Badge>
                  ) : (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-950 cursor-pointer"
                      >
                        Change
                      </button>
                      <button
                        type="button"
                        aria-label="Remove selected video"
                        onClick={() => {
                          setSelectedFile(null);
                          setStage("idle");
                          setProgress(0);
                        }}
                        className="rounded-full p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3">
                {/* Compact Little Uploaded Video Preview */}
                <div className="group relative aspect-video w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 shadow-xs sm:w-28">
                  {previewUrl ? (
                    <video
                      src={previewUrl}
                      muted
                      loop
                      playsInline
                      onMouseEnter={(e) => {
                        e.currentTarget.play().catch(() => undefined);
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.pause();
                        e.currentTarget.currentTime = 0;
                      }}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-500">
                      <Film className="h-5 w-5" />
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/20 opacity-90 transition-opacity group-hover:opacity-0">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-slate-950 shadow-xs">
                      <Play className="ml-0.5 h-3 w-3 fill-slate-950" />
                    </span>
                  </div>

                  {isBusy && (
                    <motion.div
                      animate={{ opacity: [0.35, 0.75, 0.35] }}
                      transition={{ duration: 1.2, repeat: Infinity }}
                      className="pointer-events-none absolute inset-0 rounded-xl border-2 border-indigo-400/80"
                    />
                  )}
                </div>

                {/* File Metadata & Status */}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-xs font-semibold text-slate-950 sm:text-sm">
                    {selectedFile.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
                    <span className="tabular-nums">
                      {formatBytes(selectedFile.size)}
                    </span>
                    <span>·</span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-semibold",
                        isBusy
                          ? "text-indigo-600"
                          : stage === "done"
                            ? "text-emerald-600"
                            : "text-slate-600"
                      )}
                    >
                      {isBusy && (
                        <span className="h-1.5 w-1.5 animate-ping rounded-full bg-indigo-600" />
                      )}
                      {stage === "telemetry"
                        ? "Scanning frames…"
                        : stage === "uploading"
                          ? "Uploading video…"
                          : stage === "analyzing"
                            ? "Generating FAQs…"
                            : stage === "done"
                              ? "Ready"
                              : "Hover thumbnail to preview"}
                    </span>
                  </div>
                </div>

                {isBusy ? (
                  <Badge variant="default" className="shrink-0 tabular-nums">
                    {progress}%
                  </Badge>
                ) : (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-950 cursor-pointer"
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      aria-label="Remove selected video"
                      onClick={() => {
                        setSelectedFile(null);
                        setStage("idle");
                        setProgress(0);
                      }}
                      className="rounded-full p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Animated Uploading & AI Pipeline Progress */}
            <AnimatePresence>
              {(isBusy || stage === "done") && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="space-y-2 overflow-hidden border-t border-slate-200/80 pt-2.5"
                >
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ ease: "easeOut", duration: 0.25 }}
                      className={cn(
                        "relative h-full overflow-hidden rounded-full",
                        stage === "done" ? "bg-emerald-600" : "bg-indigo-600"
                      )}
                    >
                      {isBusy && (
                        <motion.span
                          animate={{ x: ["-100%", "200%"] }}
                          transition={{
                            duration: 1.1,
                            repeat: Infinity,
                            ease: "linear",
                          }}
                          className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                        />
                      )}
                    </motion.div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
                    {(
                      [
                        { id: "telemetry", label: "1. Frames", min: 5 },
                        { id: "uploading", label: "2. Upload", min: 45 },
                        { id: "analyzing", label: "3. AI FAQs", min: 80 },
                      ] as const
                    ).map((step) => {
                      const completed =
                        stage === "done" ||
                        (step.id === "telemetry" &&
                          (stage === "uploading" || stage === "analyzing")) ||
                        (step.id === "uploading" && stage === "analyzing");
                      const active = stage === step.id;
                      return (
                        <span
                          key={step.id}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition-colors",
                            completed
                              ? "bg-emerald-50 text-emerald-700"
                              : active
                                ? "bg-indigo-50 text-indigo-700"
                                : "text-slate-400"
                          )}
                        >
                          {completed ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : active ? (
                            <Cpu className="h-3 w-3 animate-pulse" />
                          ) : null}
                          {step.label}
                        </span>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  const metadataForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (selectedFile && !isBusy) {
          void runUploadAndAnalyze(selectedFile);
        }
      }}
      className={cn("flex flex-col justify-between gap-3", isHero && "h-full")}
    >
      <div className="space-y-3">
        <div className="space-y-1">
          <label
            htmlFor="admin-upload-title"
            className="text-[11px] font-semibold text-slate-600"
          >
            Therapy Title
          </label>
          <Input
            id="admin-upload-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Eye Contact & Joint Attention"
            disabled={isBusy}
            className={cn("font-semibold", isHero ? "h-9 text-sm" : "h-8 text-xs")}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="admin-upload-description"
            className="text-[11px] font-semibold text-slate-600"
          >
            Description
          </label>
          <Textarea
            id="admin-upload-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the therapy technique, caregiver prompts, and expected child response..."
            disabled={isBusy}
            className={cn(
              "min-h-[68px] resize-none",
              isHero ? "text-xs sm:text-sm" : "text-xs"
            )}
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="admin-upload-subscription"
              className="text-[11px] font-semibold text-slate-600"
            >
              Subscription Type
            </label>
            <select
              id="admin-upload-subscription"
              value={subscriptionType}
              onChange={(e) =>
                setSubscriptionType(e.target.value as SubscriptionTier)
              }
              disabled={isBusy}
              className="flex h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {SUBSCRIPTION_TIERS.map((tier) => (
                <option key={tier.id} value={tier.id}>
                  {tier.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="admin-upload-category"
              className="text-[11px] font-semibold text-slate-600"
            >
              Category
            </label>
            <select
              id="admin-upload-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={isBusy}
              className="flex h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="admin-upload-age"
              className="text-[11px] font-semibold text-slate-600"
            >
              Target Age
            </label>
            <Input
              id="admin-upload-age"
              value={targetAge}
              onChange={(e) => setTargetAge(e.target.value)}
              placeholder="e.g. 3–8 years"
              disabled={isBusy}
              className="h-9 text-xs font-medium"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="admin-upload-goal"
              className="text-[11px] font-semibold text-slate-600"
            >
              Therapy Goal
            </label>
            <Input
              id="admin-upload-goal"
              value={therapyGoal}
              onChange={(e) => setTherapyGoal(e.target.value)}
              placeholder="e.g. Calm imitation & response"
              disabled={isBusy}
              className="h-9 text-xs font-medium"
            />
          </div>
        </div>
      </div>

      <Button
        type="submit"
        size={isHero ? "default" : "sm"}
        disabled={!selectedFile || isBusy}
        className={cn("w-full", isHero ? "h-10" : "h-9")}
      >
        {isBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Sparkles className="h-3.5 w-3.5" />
        )}
        {isBusy
          ? "Analyzing Video & Generating FAQs..."
          : "Submit & Generate FAQs"}
      </Button>
    </form>
  );

  return (
    <Card className={cn("w-full border-slate-200 bg-white", isHero && "shadow-sm")}>
      <CardContent
        className={cn(isHero ? "space-y-5 p-5 sm:p-6" : "space-y-3 p-4")}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UploadCloud
              className={cn(
                "text-indigo-600",
                isHero ? "h-5 w-5" : "h-4 w-4"
              )}
            />
            <span
              className={cn(
                "font-semibold text-slate-950",
                isHero ? "text-base" : "text-sm"
              )}
            >
              Upload Therapy Video
            </span>
          </div>
          <ActionTooltip label="Generate & analyze sample therapy video">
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

        {isHero ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
            <div className="lg:col-span-6">{dropzoneBox}</div>
            <div className="lg:col-span-6">{metadataForm}</div>
          </div>
        ) : (
          <>
            {dropzoneBox}
            {metadataForm}
          </>
        )}

        {errorMessage && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {errorMessage}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
