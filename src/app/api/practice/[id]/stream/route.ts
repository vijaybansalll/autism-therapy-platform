import fsSync from "node:fs";
import { promises as fs } from "node:fs";
import { NextResponse } from "next/server";
import {
  getPracticeSubmissionById,
  resolvePracticeFilePath,
} from "@/lib/practice-store";

export const runtime = "nodejs";

const MAX_CHUNK_BYTES = 2 * 1024 * 1024;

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

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const submission = await getPracticeSubmissionById(id);
    if (!submission) {
      return NextResponse.json({ error: "Practice video not found" }, { status: 404 });
    }

    const filePath = resolvePracticeFilePath(submission.storedFileName);
    let stat: fsSync.Stats;
    try {
      stat = await fs.stat(filePath);
    } catch {
      return NextResponse.json({ error: "Practice file missing" }, { status: 404 });
    }

    const fileSize = stat.size;
    const contentType = submission.mimeType || "video/webm";
    const range = request.headers.get("range");

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = Math.max(0, parseInt(parts[0], 10) || 0);
      const requestedEnd = parts[1] ? parseInt(parts[1], 10) : NaN;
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
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": contentType,
        },
      });
    }

    const nodeStream = fsSync.createReadStream(filePath);
    const webStream = nodeStreamToWeb(nodeStream, request.signal);

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Accept-Ranges": "bytes",
        "Content-Length": String(fileSize),
        "Content-Type": contentType,
      },
    });
  } catch (error) {
    console.error("Practice stream error:", error);
    return NextResponse.json(
      { error: "Failed to stream practice video" },
      { status: 500 }
    );
  }
}
