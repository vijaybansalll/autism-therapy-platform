import { promises as fs } from "node:fs";
import { NextResponse } from "next/server";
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

  const supabase = await checkSupabaseConnection();
  const healthy = storageReady && (!supabase.configured || supabase.ready);

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      storageReady,
      supabaseConfigured: supabase.configured,
      supabaseReady: supabase.ready,
      ...(supabase.error ? { supabaseError: supabase.error } : {}),
      aiConfigured: Boolean(env.openAiApiKey),
    },
    { status: healthy ? 200 : 503 }
  );
}
