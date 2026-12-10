export const HERALD_BASE = 'https://herald.realms.party';
const CACHE_TTL_MS = 60_000;

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

export class HeraldHttpError extends Error {
  readonly status: number;
  readonly url: string;

  constructor(status: number, url: string) {
    super(`Herald HTTP ${status} on ${url}`);
    this.name = 'HeraldHttpError';
    this.status = status;
    this.url = url;
  }
}

export interface SnapshotModelEntry<T = Record<string, unknown>> {
  model: string;
  rows: Array<{ key?: string; value: T }>;
}

export interface SnapshotResponse<T = Record<string, unknown>> {
  confirmed_block: number;
  models: SnapshotModelEntry<T>[];
}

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
    throw new HeraldHttpError(res.status, url);
  }
  const json = (await res.json()) as T;
  memoryCache.set(url, { data: json, expiresAt: now + CACHE_TTL_MS });
  return json;
}

/**
 * Fetches Herald /snapshot models and automatically bisects into parallel
 * sub-requests if Herald returns HTTP 413 (100,000-row per-request cap).
 */
export async function fetchSnapshotModels<T = Record<string, unknown>>(
  gameId: number,
  models: readonly string[],
  forceRefresh = false
): Promise<SnapshotResponse<T>> {
  if (models.length === 0) {
    return { confirmed_block: 0, models: [] };
  }

  const url = `${HERALD_BASE}/games/${gameId}/snapshot?models=${models.join(',')}`;
  try {
    return await fetchCachedJson<SnapshotResponse<T>>(url, forceRefresh);
  } catch (err) {
    if (err instanceof HeraldHttpError && err.status === 413 && models.length > 1) {
      const mid = Math.ceil(models.length / 2);
      const [left, right] = await Promise.all([
        fetchSnapshotModels<T>(gameId, models.slice(0, mid), forceRefresh),
        fetchSnapshotModels<T>(gameId, models.slice(mid), forceRefresh),
      ]);
      return {
        confirmed_block: Math.max(left.confirmed_block || 0, right.confirmed_block || 0),
        models: [...(left.models ?? []), ...(right.models ?? [])],
      };
    }
    throw err;
  }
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