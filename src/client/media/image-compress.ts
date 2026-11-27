export interface CompressImageOptions {
  /** "square" crops center square to targetSize x targetSize; "fit" preserves aspect ratio up to targetSize. */
  mode: "square" | "fit";
  targetSize: number;
  quality?: number;
}

export async function compressImageFile(
  file: File,
  options: CompressImageOptions
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });

  if (typeof document === "undefined") return rawUrl;

  const quality = options.quality ?? 0.85;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawUrl);
        return;
      }

      if (options.mode === "square") {
        const size = options.targetSize;
        canvas.width = size;
        canvas.height = size;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      } else {
        const scale = Math.min(
          1,
          options.targetSize / Math.max(img.width, img.height, 1)
        );
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);
      }

      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}
