// Lightweight in-memory SWR cache for instant zero-flash portal navigation
const cacheStore = new Map<string, { data: unknown; ts: number }>();

export function getCached<T>(key: string): T | null {
  const entry = cacheStore.get(key);
  return entry ? (entry.data as T) : null;
}

export function setCached<T>(key: string, data: T): void {
  cacheStore.set(key, { data, ts: Date.now() });
}

export async function fetchWithCache<T>(
  key: string,
  url: string,
  onData: (data: T) => void
): Promise<T | null> {
  const cached = getCached<T>(key);
  if (cached) {
    onData(cached);
  }
  try {
    const res = await fetch(url);
    if (!res.ok) return cached;
    const fresh = (await res.json()) as T;
    setCached(key, fresh);
    onData(fresh);
    return fresh;
  } catch {
    return cached;
  }
}

export function clearClientCache() {
  cacheStore.clear();
}
