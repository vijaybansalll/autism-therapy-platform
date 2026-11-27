import type { SceneSample } from "@/shared/types/domain";

export interface ExtractedVideoTelemetry {
  duration: number;
  width: number;
  height: number;
  posterDataUrl?: string;
  sceneSamples: SceneSample[];
}

function seekVideo(video: HTMLVideoElement, targetTime: number): Promise<void> {
  return new Promise((resolve) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      resolve();
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, 2500);

    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };

    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    video.currentTime = Math.max(0, targetTime);
  });
}

function computeFrameDelta(
  prev: Uint8ClampedArray | null,
  curr: Uint8ClampedArray
): number {
  if (!prev || prev.length !== curr.length) return 0.35;
  let totalDiff = 0;
  const pixelCount = curr.length / 4;
  for (let i = 0; i < curr.length; i += 16) {
    const dr = Math.abs(curr[i] - prev[i]);
    const dg = Math.abs(curr[i + 1] - prev[i + 1]);
    const db = Math.abs(curr[i + 2] - prev[i + 2]);
    totalDiff += (dr + dg + db) / 3;
  }
  const sampledPixels = Math.max(1, Math.floor(pixelCount / 4));
  const normalized = totalDiff / (sampledPixels * 255);
  return Number(Math.min(1, normalized * 2.4).toFixed(3));
}

export async function extractClientVideoTelemetry(
  file: File,
  onProgress?: (progress: number) => void
): Promise<ExtractedVideoTelemetry> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => reject(new Error("Metadata load timeout")),
        10000
      );
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("Could not decode video metadata in browser"));
      };
    });

    const duration =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 24;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;

    const sampleCount = duration < 15 ? 8 : duration < 45 ? 14 : 18;
    const diffCanvas = document.createElement("canvas");
    diffCanvas.width = 96;
    diffCanvas.height = 54;
    const diffCtx = diffCanvas.getContext("2d", { willReadFrequently: true });

    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = 320;
    thumbCanvas.height = Math.max(
      120,
      Math.round((320 * height) / Math.max(1, width))
    );
    const thumbCtx = thumbCanvas.getContext("2d");

    const sceneSamples: SceneSample[] = [];
    let prevPixels: Uint8ClampedArray | null = null;
    let posterDataUrl: string | undefined;

    for (let i = 0; i < sampleCount; i++) {
      const ts = Number(((duration * (i + 0.35)) / sampleCount).toFixed(2));
      await seekVideo(video, Math.min(duration - 0.1, ts));

      let deltaScore = 0.2;
      if (diffCtx) {
        diffCtx.drawImage(video, 0, 0, diffCanvas.width, diffCanvas.height);
        const frame = diffCtx.getImageData(
          0,
          0,
          diffCanvas.width,
          diffCanvas.height
        ).data;
        deltaScore = computeFrameDelta(prevPixels, frame);
        prevPixels = new Uint8ClampedArray(frame);
      }

      let thumbnailDataUrl: string | undefined;
      if (thumbCtx && (i === 0 || i % 2 === 0 || deltaScore > 0.18)) {
        thumbCtx.drawImage(video, 0, 0, thumbCanvas.width, thumbCanvas.height);
        thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", 0.65);
        if (!posterDataUrl && i >= 1) {
          posterDataUrl = thumbnailDataUrl;
        }
      }

      sceneSamples.push({
        timestamp: ts,
        deltaScore,
        thumbnailDataUrl,
      });

      onProgress?.(Math.round(((i + 1) / sampleCount) * 100));
    }

    if (!posterDataUrl) {
      posterDataUrl = sceneSamples[0]?.thumbnailDataUrl;
    }

    return {
      duration: Number(duration.toFixed(1)),
      width,
      height,
      posterDataUrl,
      sceneSamples,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
