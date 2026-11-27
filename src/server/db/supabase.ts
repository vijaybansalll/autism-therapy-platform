import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/server/config/env";
import { resetCloudStorageCache } from "@/server/storage/cloud-storage";

let cachedClient: SupabaseClient | null = null;
let cachedKeySignature: string | null = null;

export function isSupabaseConfigured(): boolean {
  const { supabaseUrl, supabasePublishableKey, supabaseServiceRoleKey } =
    getServerEnv();
  return Boolean(
    supabaseUrl && (supabaseServiceRoleKey || supabasePublishableKey)
  );
}

/**
 * Returns a server-side Supabase client.
 * Prefers SUPABASE_SERVICE_ROLE_KEY when present, and falls back to
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
 */
export function getSupabaseServerClient(): SupabaseClient {
  const { supabaseUrl, supabasePublishableKey, supabaseServiceRoleKey } =
    getServerEnv();
  const apiKey = supabaseServiceRoleKey || supabasePublishableKey;

  if (!supabaseUrl || !apiKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  const signature = `${supabaseUrl}::${apiKey}`;
  if (cachedClient && cachedKeySignature === signature) {
    return cachedClient;
  }

  cachedClient = createClient(supabaseUrl, apiKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedKeySignature = signature;
  return cachedClient;
}

export function resetSupabaseClientCache(): void {
  cachedClient = null;
  cachedKeySignature = null;
  resetCloudStorageCache();
}

export async function checkSupabaseConnection(): Promise<{
  configured: boolean;
  ready: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { configured: false, ready: false };
  }

  try {
    const supabase = getSupabaseServerClient();
    const { error } = await supabase
      .from("subscription_plans")
      .select("id")
      .limit(1);

    if (error) {
      return { configured: true, ready: false, error: error.message };
    }
    return { configured: true, ready: true };
  } catch (err) {
    return {
      configured: true,
      ready: false,
      error: err instanceof Error ? err.message : "Unknown Supabase error",
    };
  }
}
