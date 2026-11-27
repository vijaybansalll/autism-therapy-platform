import { promises as fs } from "node:fs";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/server/config/env";
import { getStorageRoot } from "@/server/storage/paths";

export const runtime = "nodejs";

export async function GET() {
  const env = getServerEnv();
  const storageRoot = getStorageRoot();
  let storageReady = false;

  try {
    await fs.mkdir(storageRoot, { recursive: true });
    await fs.access(storageRoot);
    storageReady = true;
  } catch {
    storageReady = false;
  }

  return NextResponse.json(
    {
      status: storageReady ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      storageReady,
      aiConfigured: Boolean(env.openAiApiKey),
    },
    { status: storageReady ? 200 : 503 }
  );
}
