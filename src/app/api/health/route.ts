import { promises as fs } from "node:fs";
import { NextResponse } from "next/server";
import { getRagStats } from "@/server/ai/rag-engine";
import { getServerEnv } from "@/server/config/env";
import { checkSupabaseConnection } from "@/server/db/supabase";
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

  const [supabase, ragStats] = await Promise.all([
    checkSupabaseConnection(),
    getRagStats().catch(() => ({ indexedChunks: 0, indexedVideos: 0 })),
  ]);
  const healthy = storageReady && (!supabase.configured || supabase.ready);

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      storageReady,
      supabaseConfigured: supabase.configured,
      supabaseReady: supabase.ready,
      ...(supabase.error ? { supabaseError: supabase.error } : {}),
      geminiConfigured: Boolean(env.googleApiKey),
      ragEnabled: Boolean(env.googleApiKey),
      ragIndexedChunks: ragStats.indexedChunks,
      ragIndexedVideos: ragStats.indexedVideos,
      aiConfigured: Boolean(env.googleApiKey || env.openAiApiKey),
    },
    { status: healthy ? 200 : 503 }
  );
}
