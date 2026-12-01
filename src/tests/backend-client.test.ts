import { describe, expect, test } from "./test-harness";
import {
  fetchSubscriptionPlansFromBackend,
  fetchVideosFromBackend,
  getPythonBackendUrl,
} from "@/server/backend-client";
import { SUBSCRIPTION_PLANS } from "@/shared/constants/plans";

describe("Python backend SSR client", () => {
  test("resolves PYTHON_BACKEND_URL with trailing slashes stripped", () => {
    const prev = process.env.PYTHON_BACKEND_URL;
    try {
      process.env.PYTHON_BACKEND_URL = "http://127.0.0.1:9000///";
      expect(getPythonBackendUrl()).toBe("http://127.0.0.1:9000");
    } finally {
      if (prev === undefined) delete process.env.PYTHON_BACKEND_URL;
      else process.env.PYTHON_BACKEND_URL = prev;
    }
  });

  test("forwards queries cleanly and returns safe fallbacks when backend is offline", async () => {
    const prevBackend = process.env.PYTHON_BACKEND_URL;
    const prevFetch = globalThis.fetch;
    let calledUrl = "";

    process.env.PYTHON_BACKEND_URL = "http://python-api.local:8000";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calledUrl = String(input);
      return new Response(JSON.stringify({ videos: [{ id: "v1", title: "Demo" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    try {
      const videos = await fetchVideosFromBackend({ publishedOnly: true, ui: true });
      expect(calledUrl).toBe("http://python-api.local:8000/api/videos?published=true&ui=true");
      expect(videos).toHaveLength(1);

      globalThis.fetch = (async () => {
        throw new Error("ECONNREFUSED");
      }) as unknown as typeof fetch;

      const offlineVideos = await fetchVideosFromBackend();
      expect(offlineVideos).toEqual([]);

      const fallbackPlans = await fetchSubscriptionPlansFromBackend();
      expect(fallbackPlans).toEqual(SUBSCRIPTION_PLANS);
    } finally {
      globalThis.fetch = prevFetch;
      if (prevBackend === undefined) delete process.env.PYTHON_BACKEND_URL;
      else process.env.PYTHON_BACKEND_URL = prevBackend;
    }
  });
});
