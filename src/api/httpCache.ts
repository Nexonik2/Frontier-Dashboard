export const HERALD_BASE = 'https://herald.realms.party';
const CACHE_TTL_MS = 60_000;

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

export async function fetchCachedJson<T>(url: string, forceRefresh = false): Promise<T> {
  const now = Date.now();
  if (!forceRefresh) {
    const hit = memoryCache.get(url);
    if (hit && hit.expiresAt > now) {
      return hit.data as T;
    }
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Herald HTTP ${res.status} on ${url}`);
  }
  const json = (await res.json()) as T;
  memoryCache.set(url, { data: json, expiresAt: now + CACHE_TTL_MS });
  return json;
}

export function subscribeToHeraldUpdates(onUpdate: () => void): () => void {
  const es = new EventSource(`${HERALD_BASE}/games/updates`);
  es.onmessage = (evt) => {
    if (evt.data === 'changed') {
      onUpdate();
    }
  };
  return () => es.close();
}