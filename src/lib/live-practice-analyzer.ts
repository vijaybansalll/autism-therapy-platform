import type {
  Chapter,
  LivePracticeAnalysis,
  PracticeMismatchItem,
  RatingTier,
  VideoRecord,
} from "./types";
import { formatTimestamp } from "./utils";

export interface LiveFrameSample {
  timestamp: number;
  chapterIndex: number;
  chapterTitle: string;
  webcamDelta: number;
  videoDelta: number;
  brightness: number;
  presenceScore: number;
  alignmentScore: number;
  issue: string | null;
  suggestion: string;
  webcamSnapshot: string;
  videoSnapshot?: string;
}

export interface FrameCaptureContext {
  prevWebcamPixels: Uint8ClampedArray | null;
  prevVideoPixels: Uint8ClampedArray | null;
}

function computePixelStats(
  curr: Uint8ClampedArray,
  prev: Uint8ClampedArray | null
): { delta: number; brightness: number; variance: number } {
  const step = 16; // sample every 4th pixel (4 bytes per pixel)
  let diffSum = 0;
  let lumaSum = 0;
  let lumaSqSum = 0;
  let count = 0;

  for (let i = 0; i < curr.length; i += step) {
    const r = curr[i];
    const g = curr[i + 1];
    const b = curr[i + 2];
    const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    lumaSum += luma;
    lumaSqSum += luma * luma;

    if (prev && prev.length === curr.length) {
      const dr = Math.abs(r - prev[i]);
      const dg = Math.abs(g - prev[i + 1]);
      const db = Math.abs(b - prev[i + 2]);
      diffSum += (dr + dg + db) / (3 * 255);
    }
    count++;
  }

  const n = Math.max(1, count);
  const brightness = lumaSum / n;
  const variance = Math.max(0, lumaSqSum / n - brightness * brightness);
  const delta = prev ? Math.min(1, (diffSum / n) * 2.8) : 0.25;

  return {
    delta: Number(delta.toFixed(3)),
    brightness: Number(brightness.toFixed(3)),
    variance: Number(Math.sqrt(variance).toFixed(3)),
  };
}

function scoreToTier(score: number): RatingTier {
  if (score >= 85) return "excellent";
  if (score >= 68) return "good";
  if (score >= 48) return "average";
  return "poor";
}

export function captureLivePracticeSample(params: {
  lessonVideo: HTMLVideoElement;
  webcamVideo: HTMLVideoElement;
  chapter: Chapter | undefined;
  currentTime: number;
  ctxState: FrameCaptureContext;
}): LiveFrameSample | null {
  const { lessonVideo, webcamVideo, chapter, currentTime, ctxState } = params;
  if (typeof document === "undefined") return null;
  if (webcamVideo.readyState < 2 || webcamVideo.videoWidth === 0) return null;

  const analysisW = 96;
  const analysisH = 54;

  const camCanvas = document.createElement("canvas");
  camCanvas.width = analysisW;
  camCanvas.height = analysisH;
  const camCtx = camCanvas.getContext("2d", { willReadFrequently: true });
  if (!camCtx) return null;

  // Mirror horizontally to match natural self-view
  camCtx.save();
  camCtx.translate(analysisW, 0);
  camCtx.scale(-1, 1);
  camCtx.drawImage(webcamVideo, 0, 0, analysisW, analysisH);
  camCtx.restore();

  const camPixels = camCtx.getImageData(0, 0, analysisW, analysisH).data;
  const camStats = computePixelStats(camPixels, ctxState.prevWebcamPixels);
  ctxState.prevWebcamPixels = new Uint8ClampedArray(camPixels);

  let videoDelta = chapter?.sceneScore ?? 0.28;
  let videoSnapshot: string | undefined;

  if (lessonVideo.readyState >= 2 && lessonVideo.videoWidth > 0) {
    const vidCanvas = document.createElement("canvas");
    vidCanvas.width = analysisW;
    vidCanvas.height = analysisH;
    const vidCtx = vidCanvas.getContext("2d", { willReadFrequently: true });
    if (vidCtx) {
      try {
        vidCtx.drawImage(lessonVideo, 0, 0, analysisW, analysisH);
        const vidPixels = vidCtx.getImageData(0, 0, analysisW, analysisH).data;
        const vidStats = computePixelStats(vidPixels, ctxState.prevVideoPixels);
        ctxState.prevVideoPixels = new Uint8ClampedArray(vidPixels);
        videoDelta = vidStats.delta;

        const thumbVidCanvas = document.createElement("canvas");
        thumbVidCanvas.width = 240;
        thumbVidCanvas.height = 135;
        const thumbVidCtx = thumbVidCanvas.getContext("2d");
        if (thumbVidCtx) {
          thumbVidCtx.drawImage(lessonVideo, 0, 0, 240, 135);
          videoSnapshot = thumbVidCanvas.toDataURL("image/jpeg", 0.72);
        }
      } catch {
        // Ignore canvas draw errors if video frame is unavailable
      }
    }
  }

  // Capture crisp webcam snapshot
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

  const chapterTitle = chapter?.title ?? "Guided Step";
  const chapterIndex = chapter?.index ?? 1;
  const expectedDelta = Math.max(
    0.14,
    Math.min(0.75, (videoDelta + (chapter?.sceneScore ?? 0.28)) / 2)
  );

  let issue: string | null = null;
  let suggestion = `Keep following the pacing shown in Step ${chapterIndex}.`;
  let alignmentScore = 88;

  if (camStats.brightness < 0.08 || camStats.variance < 0.045) {
    alignmentScore = 34;
    issue = `Learner visibility was low or out of frame during "${chapterTitle}".`;
    suggestion = "Center the learner in frame with clear front lighting.";
  } else if (expectedDelta >= 0.24 && camStats.delta < 0.045) {
    alignmentScore = 46;
    issue = `Very little movement detected while "${chapterTitle}" demonstrated an active prompt.`;
    suggestion = `Prompt the learner to mirror the gesture shown at ${formatTimestamp(currentTime)}.`;
  } else if (expectedDelta < 0.16 && camStats.delta > 0.42) {
    alignmentScore = 54;
    issue = `Movement pace was much faster than the calm cue in "${chapterTitle}".`;
    suggestion = "Slow down the gesture and pause briefly to match the lesson cadence.";
  } else {
    const diff = Math.abs(camStats.delta - expectedDelta);
    alignmentScore = Math.round(Math.max(38, Math.min(96, 94 - diff * 130)));
    if (alignmentScore < 72) {
      issue = `Timing and posture cadence drifted from "${chapterTitle}" at ${formatTimestamp(currentTime)}.`;
      suggestion = `Rewatch ${formatTimestamp(currentTime)} and match the demonstration rhythm.`;
    }
  }

  return {
    timestamp: Number(currentTime.toFixed(1)),
    chapterIndex,
    chapterTitle,
    webcamDelta: camStats.delta,
    videoDelta: Number(videoDelta.toFixed(3)),
    brightness: camStats.brightness,
    presenceScore: camStats.variance,
    alignmentScore,
    issue,
    suggestion,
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
      summary: `Practice session for "${video.title}" finished, though too few webcam frames were captured for detailed step comparison.`,
      mismatches: [],
    };
  }

  const avgScore = Math.round(
    validSamples.reduce((acc, s) => acc + s.alignmentScore, 0) /
      validSamples.length
  );
  const rating = scoreToTier(avgScore);

  // Pick wrong practices (samples with issues or lowest alignment scores, spaced apart by >= 3s)
  const flagged = validSamples
    .filter((s) => s.issue !== null || s.alignmentScore < 74)
    .sort((a, b) => a.alignmentScore - b.alignmentScore);

  const selected: LiveFrameSample[] = [];
  for (const item of flagged) {
    if (selected.length >= 4) break;
    const tooClose = selected.some(
      (s) => Math.abs(s.timestamp - item.timestamp) < 3
    );
    if (!tooClose) selected.push(item);
  }

  // Sort chronologically for clear comparison with the video timeline
  selected.sort((a, b) => a.timestamp - b.timestamp);

  const mismatches: PracticeMismatchItem[] = selected.map((s, idx) => ({
    id: `${sessionId}-m-${idx}`,
    timestamp: s.timestamp,
    chapterIndex: s.chapterIndex,
    chapterTitle: s.chapterTitle,
    alignmentScore: s.alignmentScore,
    issue:
      s.issue ??
      `Practice alignment dipped (${s.alignmentScore}%) during Step ${s.chapterIndex}: ${s.chapterTitle}.`,
    suggestion: s.suggestion,
    webcamSnapshot: s.webcamSnapshot,
    videoSnapshot: s.videoSnapshot,
  }));

  const summary =
    mismatches.length > 0
      ? `Completed "${video.title}" with ${avgScore}% overall alignment across ${validSamples.length} analyzed checkpoints. Found ${mismatches.length} moment${mismatches.length === 1 ? "" : "s"} where the webcam practice differed from the therapy video — click any timestamp below to compare.`
      : `Great session on "${video.title}"! Achieved ${avgScore}% overall alignment across ${validSamples.length} checkpoints with consistent pacing and posture throughout.`;

  return {
    sessionId,
    videoId: video.id,
    videoTitle: video.title,
    completedAt: new Date().toISOString(),
    sampleCount: validSamples.length,
    overallScore: avgScore,
    overallRating: rating,
    summary,
    mismatches,
  };
}
