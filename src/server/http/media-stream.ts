import fsSync from "node:fs";
import { promises as fs } from "node:fs";
import { NextResponse } from "next/server";

const MAX_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB chunk cap for fast MP4 header & seek

export type ParsedByteRange =
  | { valid: true; start: number; end: number }
  | { valid: false };

/**
 * Parses an HTTP `Range: bytes=...` header per RFC 9110.
 * Supports bounded (`start-end`), open-ended (`start-`), and suffix (`-len`) ranges.
 */
export function parseByteRangeHeader(
  rangeHeader: string,
  fileSize: number,
  maxChunkBytes = MAX_CHUNK_BYTES
): ParsedByteRange {
  if (fileSize <= 0) return { valid: false };

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return { valid: false };

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return { valid: false };

  if (!rawStart && rawEnd) {
    const suffixLength = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return { valid: false };
    }
    const start = Math.max(0, fileSize - suffixLength);
    const end = Math.min(fileSize - 1, start + maxChunkBytes - 1);
    return { valid: true, start, end };
  }

  const start = Number.parseInt(rawStart, 10);
  if (!Number.isFinite(start) || start < 0 || start >= fileSize) {
    return { valid: false };
  }

  const requestedEnd = rawEnd ? Number.parseInt(rawEnd, 10) : NaN;
  if (rawEnd && (!Number.isFinite(requestedEnd) || requestedEnd < start)) {
    return { valid: false };
  }

  const end = Number.isFinite(requestedEnd)
    ? Math.min(fileSize - 1, requestedEnd, start + maxChunkBytes - 1)
    : Math.min(fileSize - 1, start + maxChunkBytes - 1);

  return start <= end ? { valid: true, start, end } : { valid: false };
}

function nodeStreamToWeb(
  nodeStream: fsSync.ReadStream,
  signal: AbortSignal
): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      const onAbort = () => {
        nodeStream.destroy();
      };
      signal.addEventListener("abort", onAbort, { once: true });

      nodeStream.on("data", (chunk: string | Buffer) => {
        const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
        try {
          controller.enqueue(new Uint8Array(bytes));
        } catch {
          nodeStream.destroy();
        }
      });

      nodeStream.on("end", () => {
        signal.removeEventListener("abort", onAbort);
        try {
          controller.close();
        } catch {
          // already closed
        }
      });

      nodeStream.on("error", (err) => {
        signal.removeEventListener("abort", onAbort);
        try {
          controller.error(err);
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      nodeStream.destroy();
    },
  });
}

export async function streamMediaFile(options: {
  request: Request;
  filePath: string;
  contentType: string;
  cacheControl?: string;
}): Promise<NextResponse> {
  const { request, filePath, contentType, cacheControl } = options;

  let stat: fsSync.Stats;
  try {
    stat = await fs.stat(filePath);
  } catch {
    return NextResponse.json({ error: "Media file missing" }, { status: 404 });
  }

  const fileSize = stat.size;
  const range = request.headers.get("range");
  const baseHeaders: Record<string, string> = {
    "Accept-Ranges": "bytes",
    "Content-Type": contentType,
  };
  if (cacheControl) {
    baseHeaders["Cache-Control"] = cacheControl;
  }

  if (range) {
    const parsed = parseByteRangeHeader(range, fileSize);
    if (!parsed.valid) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    const { start, end } = parsed;
    const chunkSize = end - start + 1;
    const nodeStream = fsSync.createReadStream(filePath, { start, end });
    const webStream = nodeStreamToWeb(nodeStream, request.signal);

    return new NextResponse(webStream, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Content-Length": String(chunkSize),
      },
    });
  }

  if (fileSize === 0) {
    return new NextResponse(null, {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Length": "0",
      },
    });
  }

  const nodeStream = fsSync.createReadStream(filePath);
  const webStream = nodeStreamToWeb(nodeStream, request.signal);

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Length": String(fileSize),
    },
  });
}
