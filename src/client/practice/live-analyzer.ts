import { scoreToRatingTier } from "@/shared/constants/ratings";
import type {
  Chapter,
  LivePracticeAnalysis,
  PracticeMismatchItem,
  VideoRecord,
} from "@/shared/types/domain";
import { formatTimestamp } from "@/shared/utils/format";

export interface LiveFrameSample {
  timestamp: number;
  chapterIndex: number;
  chapterTitle: string;
  breakpointId?: string;
  breakpointLabel?: string;
  webcamDelta: number;
  videoDelta: number;
  videoMovement: number;
  webcamMovement: number;
  brightness: number;
  presenceScore: number;
  alignmentScore: number;
  issue: string | null;
  suggestion: string;
  improvementPoints: string[];
  webcamSnapshot: string;
  videoSnapshot?: string;
}

export interface FrameCaptureContext {
  prevWebcamPixels: Uint8ClampedArray | null;
  prevVideoPixels: Uint8ClampedArray | null;
  recentWebcamDeltas?: number[];
  recentVideoDeltas?: number[];
}

export interface TargetBreakpoint {
  id: string;
  timestamp: number;
  label: string;
  chapterIndex: number;
  chapterTitle: string;
}

export function extractVideoBreakpoints(video: VideoRecord): TargetBreakpoint[] {
  const collected: TargetBreakpoint[] = [];
  for (const ch of video.chapters) {
    if (ch.breakpoints.length > 0) {
      for (const bp of ch.breakpoints) {
        collected.push({
          id: bp.id,
          timestamp: bp.timestamp,
          label: bp.label,
          chapterIndex: ch.index,
          chapterTitle: ch.title,
        });
      }
    } else {
      collected.push({
        id: `${ch.id}-start`,
        timestamp: ch.startTime,
        label: ch.title,
        chapterIndex: ch.index,
        chapterTitle: ch.title,
      });
    }
  }
  return collected.sort((a, b) => a.timestamp - b.timestamp);
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function gridCosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 1;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? Math.max(0, Math.min(1, dot / denom)) : 1;
}

/**
 * Computes match percentage strictly from the movement difference between the
 * therapy video and webcam frames (magnitude difference + 3x3 spatial motion pattern).
 */
export function calculateMovementMatchScore(params: {
  webcamDelta: number;
  videoDelta: number;
  webcamGrid?: number[];
  videoGrid?: number[];
  brightness?: number;
  variance?: number;
}): number {
  const {
    webcamDelta,
    videoDelta,
    webcamGrid,
    videoGrid,
    brightness = 0.5,
    variance = 0.2,
  } = params;

  if (brightness < 0.08 || variance < 0.045) {
    return Math.round(Math.max(0, Math.min(18, variance * 320)));
  }

  const v = clamp01(videoDelta);
  const w = clamp01(webcamDelta);
  const absDiff = Math.abs(v - w);
  const relDiff = absDiff / Math.max(v, w, 0.08);

  const intensityMatch = Math.max(
    0,
    1 - (0.62 * relDiff + 0.38 * Math.min(1, absDiff * 2.2))
  );

  const bothActive = v >= 0.05 && w >= 0.05 && webcamGrid && videoGrid;
  const combined = bothActive
    ? intensityMatch * 0.78 + gridCosineSimilarity(videoGrid, webcamGrid) * 0.22
    : intensityMatch;

  return Math.round(Math.max(0, Math.min(100, combined * 100)));
}

function computePixelStats(
  curr: Uint8ClampedArray,
  prev: Uint8ClampedArray | null,
  width: number,
  height: number
): { delta: number; brightness: number; variance: number; grid: number[] } {
  let diffSum = 0;
  let lumaSum = 0;
  let lumaSqSum = 0;
  let count = 0;
  const gridSums = new Array<number>(9).fill(0);
  const gridCounts = new Array<number>(9).fill(0);
  const hasPrev = Boolean(prev && prev.length === curr.length);

  for (let y = 0; y < height; y += 2) {
    const gy = Math.min(2, Math.floor((y * 3) / height));
    for (let x = 0; x < width; x += 2) {
      const idx = (y * width + x) * 4;
      const r = curr[idx];
      const g = curr[idx + 1];
      const b = curr[idx + 2];
      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      lumaSum += luma;
      lumaSqSum += luma * luma;
      count++;

      if (hasPrev && prev) {
        const dr = Math.abs(r - prev[idx]);
        const dg = Math.abs(g - prev[idx + 1]);
        const db = Math.abs(b - prev[idx + 2]);
        const rawDiff = (dr + dg + db) / (3 * 255);
        // Gate tiny camera sensor jitter below ~11/255 levels so a stationary person reads ~0 motion
        const gated = rawDiff > 0.043 ? rawDiff : 0;
        diffSum += gated;

        const gx = Math.min(2, Math.floor((x * 3) / width));
        const cell = gy * 3 + gx;
        gridSums[cell] += gated;
        gridCounts[cell] += 1;
      }
    }
  }

  const n = Math.max(1, count);
  const brightness = lumaSum / n;
  const variance = Math.max(0, lumaSqSum / n - brightness * brightness);
  const delta = hasPrev ? Math.min(1, (diffSum / n) * 4.2) : 0;
  const grid = gridSums.map((s, i) =>
    gridCounts[i] > 0 ? Math.min(1, (s / gridCounts[i]) * 4.2) : 0
  );

  return {
    delta: Number(delta.toFixed(3)),
    brightness: Number(brightness.toFixed(3)),
    variance: Number(Math.sqrt(variance).toFixed(3)),
    grid,
  };
}

function averageRecent(list: number[], next: number): number {
  list.push(next);
  if (list.length > 3) list.shift();
  const sum = list.reduce((acc, v) => acc + v, 0);
  return Number((sum / list.length).toFixed(3));
}

export function captureLivePracticeSample(params: {
  lessonVideo: HTMLVideoElement;
  webcamVideo: HTMLVideoElement;
  chapter: Chapter | undefined;
  breakpoint?: TargetBreakpoint;
  currentTime: number;
  ctxState: FrameCaptureContext;
}): LiveFrameSample | null {
  const { lessonVideo, webcamVideo, chapter, breakpoint, currentTime, ctxState } =
    params;
  if (typeof document === "undefined") return null;
  if (webcamVideo.readyState < 2 || webcamVideo.videoWidth === 0) return null;

  const analysisW = 96;
  const analysisH = 54;

  const camCanvas = document.createElement("canvas");
  camCanvas.width = analysisW;
  camCanvas.height = analysisH;
  const camCtx = camCanvas.getContext("2d", { willReadFrequently: true });
  if (!camCtx) return null;

  camCtx.save();
  camCtx.translate(analysisW, 0);
  camCtx.scale(-1, 1);
  camCtx.drawImage(webcamVideo, 0, 0, analysisW, analysisH);
  camCtx.restore();

  const camPixels = camCtx.getImageData(0, 0, analysisW, analysisH).data;
  const hadPrevCam = Boolean(ctxState.prevWebcamPixels);
  const camStats = computePixelStats(
    camPixels,
    ctxState.prevWebcamPixels,
    analysisW,
    analysisH
  );
  ctxState.prevWebcamPixels = new Uint8ClampedArray(camPixels);

  let videoDelta = 0;
  let videoGrid = new Array<number>(9).fill(0);
  let hasRealVideoDiff = false;
  let videoSnapshot: string | undefined = chapter?.thumbnailDataUrl;

  if (lessonVideo.readyState >= 2 && lessonVideo.videoWidth > 0) {
    const vidCanvas = document.createElement("canvas");
    vidCanvas.width = analysisW;
    vidCanvas.height = analysisH;
    const vidCtx = vidCanvas.getContext("2d", { willReadFrequently: true });
    if (vidCtx) {
      try {
        vidCtx.drawImage(lessonVideo, 0, 0, analysisW, analysisH);
        const vidPixels = vidCtx.getImageData(0, 0, analysisW, analysisH).data;
        hasRealVideoDiff = Boolean(ctxState.prevVideoPixels);
        const vidStats = computePixelStats(
          vidPixels,
          ctxState.prevVideoPixels,
          analysisW,
          analysisH
        );
        ctxState.prevVideoPixels = new Uint8ClampedArray(vidPixels);
        videoDelta = vidStats.delta;
        videoGrid = vidStats.grid;

        const thumbVidCanvas = document.createElement("canvas");
        thumbVidCanvas.width = 240;
        thumbVidCanvas.height = 135;
        const thumbVidCtx = thumbVidCanvas.getContext("2d");
        if (thumbVidCtx) {
          thumbVidCtx.drawImage(lessonVideo, 0, 0, 240, 135);
          videoSnapshot = thumbVidCanvas.toDataURL("image/jpeg", 0.72);
        }
      } catch {
        // Keep fallback thumbnail if frame extraction is temporarily blocked
      }
    }
  }

  // First tick only primes baseline pixels so movement match isn't skewed by zero-history delta
  if (!hadPrevCam || (lessonVideo.readyState >= 2 && !hasRealVideoDiff)) {
    if (!breakpoint) return null;
  }

  ctxState.recentWebcamDeltas ??= [];
  ctxState.recentVideoDeltas ??= [];
  const smoothedWebcam = hadPrevCam
    ? averageRecent(ctxState.recentWebcamDeltas, camStats.delta)
    : camStats.delta;
  const effectiveVideoRaw = hasRealVideoDiff
    ? videoDelta
    : chapter?.sceneScore ?? 0.25;
  const smoothedVideo = averageRecent(
    ctxState.recentVideoDeltas,
    effectiveVideoRaw
  );

  const thumbCamCanvas = document.createElement("canvas");
  thumbCamCanvas.width = 240;
  thumbCamCanvas.height = 135;
  const thumbCamCtx = thumbCamCanvas.getContext("2d");
  let webcamSnapshot = "";
  if (thumbCamCtx) {
    thumbCamCtx.save();
    thumbCamCtx.translate(240, 0);
    thumbCamCtx.scale(-1, 1);
    thumbCamCtx.drawImage(webcamVideo, 0, 0, 240, 135);
    thumbCamCtx.restore();
    webcamSnapshot = thumbCamCanvas.toDataURL("image/jpeg", 0.76);
  }

  const chapterTitle = breakpoint?.chapterTitle ?? chapter?.title ?? "Guided Step";
  const chapterIndex = breakpoint?.chapterIndex ?? chapter?.index ?? 1;
  const cueTime = breakpoint?.timestamp ?? currentTime;
  const cueLabel = breakpoint?.label ?? `Step ${chapterIndex} cue`;

  const alignmentScore = calculateMovementMatchScore({
    webcamDelta: smoothedWebcam,
    videoDelta: smoothedVideo,
    webcamGrid: camStats.grid,
    videoGrid,
    brightness: camStats.brightness,
    variance: camStats.variance,
  });

  const webcamPct = Math.round(smoothedWebcam * 100);
  const videoPct = Math.round(smoothedVideo * 100);

  let issue: string | null = null;
  let suggestion = `Keep mirroring the movement pace shown in Step ${chapterIndex} (${cueLabel}).`;
  let improvementPoints: string[] = [
    `Maintain steady pacing with "${cueLabel}" (${webcamPct}% webcam vs ${videoPct}% video movement).`,
    `Continue reinforcing Step ${chapterIndex} with clear visual attention.`,
  ];

  if (camStats.brightness < 0.08 || camStats.variance < 0.045) {
    issue = `Learner visibility was low or out of frame during "${cueLabel}" (${alignmentScore}% match).`;
    suggestion = "Center the learner in frame with clear front lighting.";
    improvementPoints = [
      "Adjust camera angle so head and hands stay centered at eye level.",
      "Increase front lighting before repeating this breakpoint.",
    ];
  } else if (alignmentScore < 72) {
    if (smoothedWebcam < smoothedVideo) {
      issue = `Webcam movement (${webcamPct}%) was much lower than the therapy video (${videoPct}%) at "${cueLabel}".`;
      suggestion = `Replay ${formatTimestamp(cueTime)} and prompt the learner to mirror the action.`;
      improvementPoints = [
        `Replay ${formatTimestamp(cueTime)} (${cueLabel}) and pause for 3–5 seconds of clear modeling.`,
        "Offer gentle pointing or hand-over-hand guidance to match the therapy video movement.",
      ];
    } else {
      issue = `Webcam movement (${webcamPct}%) exceeded the calm therapy video pace (${videoPct}%) at "${cueLabel}".`;
      suggestion = "Slow down gestures and pause briefly to match the lesson cadence.";
      improvementPoints = [
        "Slow down prompts and leave 2–3 seconds of calm wait time between cues.",
        `Match the steady posture and movement level shown at ${formatTimestamp(cueTime)}.`,
      ];
    }
  }

  return {
    timestamp: Number((breakpoint?.timestamp ?? currentTime).toFixed(1)),
    chapterIndex,
    chapterTitle,
    breakpointId: breakpoint?.id,
    breakpointLabel: breakpoint?.label,
    webcamDelta: smoothedWebcam,
    videoDelta: smoothedVideo,
    videoMovement: videoPct,
    webcamMovement: webcamPct,
    brightness: camStats.brightness,
    presenceScore: camStats.variance,
    alignmentScore,
    issue,
    suggestion,
    improvementPoints,
    webcamSnapshot,
    videoSnapshot,
  };
}

export function buildLocalPracticeAnalysis(
  video: VideoRecord,
  samples: LiveFrameSample[]
): LivePracticeAnalysis {
  const sessionId = `ps-${Date.now()}`;
  const validSamples = samples.filter((s) => Boolean(s.webcamSnapshot));

  if (validSamples.length === 0) {
    return {
      sessionId,
      videoId: video.id,
      videoTitle: video.title,
      completedAt: new Date().toISOString(),
      sampleCount: 0,
      overallScore: 65,
      overallRating: "average",
      summary: `Practice session for "${video.title}" finished, though too few webcam frames were captured for detailed breakpoint comparison.`,
      improvementPoints: [
        "Ensure webcam permission stays active during playback to capture breakpoint snapshots.",
        "Keep the learner clearly visible in good front lighting.",
      ],
      mismatches: [],
    };
  }

  const avgScore = Math.round(
    validSamples.reduce((acc, s) => acc + s.alignmentScore, 0) /
      validSamples.length
  );
  const rating = scoreToRatingTier(avgScore);

  // Prioritize captured breakpoint samples first, then fill with spaced/lowest telemetry checkpoints
  const selected: LiveFrameSample[] = [];
  const breakpointSamples = validSamples.filter((s) => Boolean(s.breakpointId));
  for (const bpSample of breakpointSamples) {
    if (selected.length >= 8) break;
    if (!selected.some((s) => s.breakpointId === bpSample.breakpointId)) {
      selected.push(bpSample);
    }
  }

  // Match any video breakpoints that weren't explicitly tagged to the closest telemetry frame
  if (selected.length === 0) {
    const targetBreakpoints = extractVideoBreakpoints(video);
    for (const bp of targetBreakpoints) {
      if (selected.length >= 6) break;
      let closest: LiveFrameSample | null = null;
      let bestDist = Infinity;
      for (const sample of validSamples) {
        const dist = Math.abs(sample.timestamp - bp.timestamp);
        if (dist < bestDist && !selected.includes(sample)) {
          bestDist = dist;
          closest = sample;
        }
      }
      if (closest && bestDist <= 3.5) {
        selected.push({
          ...closest,
          breakpointId: bp.id,
          breakpointLabel: bp.label,
          chapterIndex: bp.chapterIndex,
          chapterTitle: bp.chapterTitle,
        });
      }
    }
  }

  const remainingSlots = Math.max(0, 6 - selected.length);
  if (remainingSlots > 0) {
    const flagged = validSamples
      .filter((s) => !selected.includes(s))
      .sort((a, b) => a.alignmentScore - b.alignmentScore);
    for (const item of flagged) {
      if (selected.length >= 6) break;
      const tooClose = selected.some(
        (s) => Math.abs(s.timestamp - item.timestamp) < 2.5
      );
      if (!tooClose) selected.push(item);
    }
  }

  selected.sort((a, b) => a.timestamp - b.timestamp);

  const mismatches: PracticeMismatchItem[] = selected.map((s, idx) => {
    const label = s.breakpointLabel ?? `Step ${s.chapterIndex} Checkpoint`;
    const defaultIssue =
      s.alignmentScore >= 72
        ? `Strong alignment (${s.alignmentScore}%) at "${label}" during Step ${s.chapterIndex}: ${s.chapterTitle}.`
        : `Practice alignment dipped (${s.alignmentScore}%) at "${label}" during Step ${s.chapterIndex}: ${s.chapterTitle}.`;
    return {
      id: `${sessionId}-m-${idx}`,
      breakpointId: s.breakpointId,
      breakpointLabel: s.breakpointLabel,
      timestamp: s.timestamp,
      chapterIndex: s.chapterIndex,
      chapterTitle: s.chapterTitle,
      alignmentScore: s.alignmentScore,
      videoMovement: s.videoMovement,
      webcamMovement: s.webcamMovement,
      issue: s.issue ?? defaultIssue,
      suggestion: s.suggestion,
      improvementPoints:
        s.improvementPoints.length > 0 ? s.improvementPoints : [s.suggestion],
      webcamSnapshot: s.webcamSnapshot,
      videoSnapshot: s.videoSnapshot,
    };
  });

  const overallImprovementPoints = Array.from(
    new Set(
      mismatches
        .slice()
        .sort((a, b) => a.alignmentScore - b.alignmentScore)
        .flatMap((m) => m.improvementPoints ?? [m.suggestion])
        .map((p) => p.trim())
        .filter(Boolean)
    )
  ).slice(0, 4);

  const attentionCount = mismatches.filter((m) => m.alignmentScore < 72).length;
  const summary =
    attentionCount > 0
      ? `Completed "${video.title}" with ${avgScore}% overall comparison score across ${mismatches.length} breakpoint snapshot${mismatches.length === 1 ? "" : "s"}. ${attentionCount} breakpoint${attentionCount === 1 ? "" : "s"} can be improved — review side-by-side snapshots and improvement points below.`
      : `Great session on "${video.title}"! Achieved ${avgScore}% overall comparison score across ${mismatches.length} breakpoint snapshot${mismatches.length === 1 ? "" : "s"}. Review each breakpoint comparison and reinforcement tip below.`;

  return {
    sessionId,
    videoId: video.id,
    videoTitle: video.title,
    completedAt: new Date().toISOString(),
    sampleCount: validSamples.length,
    overallScore: avgScore,
    overallRating: rating,
    summary,
    improvementPoints: overallImprovementPoints,
    mismatches,
  };
}
