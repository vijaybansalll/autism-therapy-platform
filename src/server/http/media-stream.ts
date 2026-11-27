import fsSync from "node:fs";
import { promises as fs } from "node:fs";
import { NextResponse } from "next/server";

const MAX_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB chunk cap for fast MP4 header & seek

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
    const parts = range.replace(/bytes=/, "").split("-");
    const start = Math.max(0, Number.parseInt(parts[0], 10) || 0);
    const requestedEnd = parts[1] ? Number.parseInt(parts[1], 10) : NaN;
    const end = Number.isFinite(requestedEnd)
      ? Math.min(fileSize - 1, requestedEnd)
      : Math.min(fileSize - 1, start + MAX_CHUNK_BYTES - 1);

    if (start >= fileSize || start > end) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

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
