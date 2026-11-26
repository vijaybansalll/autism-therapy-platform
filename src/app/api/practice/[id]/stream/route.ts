import fsSync from "node:fs";
import { promises as fs } from "node:fs";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import {
  getPracticeSubmissionById,
  resolvePracticeFilePath,
} from "@/lib/practice-store";

export const runtime = "nodejs";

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
      const end = parts[1]
        ? Math.min(fileSize - 1, parseInt(parts[1], 10))
        : fileSize - 1;

      if (start >= fileSize || start > end) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${fileSize}` },
        });
      }

      const chunkSize = end - start + 1;
      const nodeStream = fsSync.createReadStream(filePath, { start, end });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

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
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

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
