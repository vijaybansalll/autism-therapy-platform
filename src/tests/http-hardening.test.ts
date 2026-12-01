import { describe, expect, test } from "bun:test";
import { transcribeAudioWithOpenAi } from "@/server/ai/openai-client";
import {
  apiError,
  handleUploadError,
  parseSafeId,
  readFormData,
  readJsonBody,
} from "@/server/http/api-response";
import { parseByteRangeHeader } from "@/server/http/media-stream";

describe("HTTP & media streaming hardening", () => {
  test("parses bounded, open-ended, and suffix byte ranges per RFC 9110", () => {
    expect(parseByteRangeHeader("bytes=0-99", 1000)).toEqual({
      valid: true,
      start: 0,
      end: 99,
    });
    expect(parseByteRangeHeader("bytes=100-", 1000, 250)).toEqual({
      valid: true,
      start: 100,
      end: 349,
    });
    expect(parseByteRangeHeader("bytes=-120", 1000)).toEqual({
      valid: true,
      start: 880,
      end: 999,
    });
  });

  test("rejects invalid, reversed, out-of-bounds, and empty-file ranges", () => {
    expect(parseByteRangeHeader("bytes=abc-def", 1000)).toEqual({
      valid: false,
    });
    expect(parseByteRangeHeader("bytes=-", 1000)).toEqual({ valid: false });
    expect(parseByteRangeHeader("bytes=500-100", 1000)).toEqual({
      valid: false,
    });
    expect(parseByteRangeHeader("bytes=1000-1050", 1000)).toEqual({
      valid: false,
    });
    expect(parseByteRangeHeader("bytes=0-10", 0)).toEqual({ valid: false });
  });

  test("sets Cache-Control no-store on apiError and validates safe IDs", () => {
    const res = apiError("Bad request", 400);
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(parseSafeId("vid-123_ok")).toBe("vid-123_ok");
    expect(parseSafeId("../secret")).toBe(null);
  });

  test("handles malformed JSON, multipart form data, and upload size errors cleanly", async () => {
    const badJsonReq = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });
    const parsedJson = await readJsonBody(badJsonReq);
    expect(parsedJson.ok).toBe(false);
    if (!parsedJson.ok) {
      expect(parsedJson.response.status).toBe(400);
    }

    const badFormReq = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "plain body",
    });
    const parsedForm = await readFormData(badFormReq);
    expect(parsedForm.ok).toBe(false);
    if (!parsedForm.ok) {
      expect(parsedForm.response.status).toBe(400);
    }

    const tooLarge = handleUploadError(
      new Error("Exceeds file size limit of 100 MB"),
      "Upload failed"
    );
    expect(tooLarge.status).toBe(413);

    const generic = handleUploadError(new Error("Disk full"), "Upload failed");
    expect(generic.status).toBe(500);
  });

  test("returns upstream-failed cleanly when OpenAI audio fetch throws", async () => {
    const prevKey = process.env.OPENAI_API_KEY;
    const prevFetch = globalThis.fetch;
    process.env.OPENAI_API_KEY = "sk-test-invalid";
    globalThis.fetch = (async () => {
      throw new Error("Network unreachable");
    }) as unknown as typeof fetch;

    try {
      const dummyAudio = new File(["audio"], "clip.webm", {
        type: "audio/webm",
      });
      const result = await transcribeAudioWithOpenAi(dummyAudio);
      expect(result).toEqual({
        transcript: "",
        transcribed: false,
        reason: "upstream-failed",
      });
    } finally {
      globalThis.fetch = prevFetch;
      if (prevKey === undefined) {
        delete process.env.OPENAI_API_KEY;
      } else {
        process.env.OPENAI_API_KEY = prevKey;
      }
    }
  });
});
