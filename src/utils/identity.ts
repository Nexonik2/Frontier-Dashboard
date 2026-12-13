import type { NormalizedRealm } from '../types/frontier';

export interface PlayerProfile {
  name: string;
  portrait: string;
}

export type PlayerProfileMap = Record<string, PlayerProfile>;

const CACHE_KEY = 'frontier_play_profiles_v1';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface StoredProfileCache {
  savedAt: number;
  profiles: PlayerProfileMap;
}

const inFlightRequests = new Map<string, Promise<void>>();
let staticProfilesPromise: Promise<PlayerProfileMap> | null = null;

/**
 * Loads pre-compiled Season 1 player nicknames & portraits from
 * `/data/season1-profiles.json` (fetched once per session) so known players
 * resolve immediately instead of waiting on `/api/profiles`.
 */
export function loadStaticSeasonProfiles(): Promise<PlayerProfileMap> {
  if (staticProfilesPromise) return staticProfilesPromise;

  staticProfilesPromise = (async () => {
    try {
      const res = await fetch('/data/season1-profiles.json?v=s1-final', {
        cache: 'no-cache',
      });
      if (!res.ok) return {};
      const data = (await res.json()) as {
        profiles?: Record<
          string,
          { name?: string; hasName?: boolean; portrait?: string }
        >;
      };
      const out: PlayerProfileMap = {};
      if (data?.profiles) {
        for (const [rawAddr, prof] of Object.entries(data.profiles)) {
          if (
            prof?.hasName !== false &&
            prof?.name &&
            !prof.name.startsWith('Realm #')
          ) {
            out[canonicalAddress(rawAddr)] = {
              name: prof.name,
              portrait: prof.portrait ?? '01',
            };
          }
        }
      }
      return out;
    } catch {
      return {};
    }
  })();

  return staticProfilesPromise;
}

export function canonicalAddress(addr: string): string {
  if (!addr || !addr.startsWith('0x')) return (addr || '').toLowerCase();
  try {
    return `0x${BigInt(addr).toString(16).toLowerCase()}`;
  } catch {
    return addr.toLowerCase();
  }
}

export function loadCachedProfiles(): PlayerProfileMap {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredProfileCache;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return {};
    return parsed.profiles ?? {};
  } catch {
    return {};
  }
}

function saveCachedProfiles(profiles: PlayerProfileMap): void {
  try {
    const payload: StoredProfileCache = { savedAt: Date.now(), profiles };
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Batch-fetches player names via the proxied /api/profiles route
 * in sequential chunks of 40 canonical addresses, preloaded from
 * `/data/season1-profiles.json` when available.
 */
export async function fetchPlayerProfiles(wallets: string[]): Promise<PlayerProfileMap> {
  const [staticProfs, cached] = await Promise.all([
    loadStaticSeasonProfiles(),
    Promise.resolve(loadCachedProfiles()),
  ]);
  const baseProfiles: PlayerProfileMap = { ...staticProfs, ...cached };

  const uniqueCanonical = Array.from(
    new Set(
      wallets
        .map(canonicalAddress)
        .filter((w) => w && w !== '0x0' && !(w in baseProfiles))
    )
  ).sort();

  if (uniqueCanonical.length === 0) {
    return baseProfiles;
  }

  const merged: PlayerProfileMap = { ...baseProfiles };
  const CHUNK_SIZE = 40;

  for (let i = 0; i < uniqueCanonical.length; i += CHUNK_SIZE) {
    const chunk = uniqueCanonical.slice(i, i + CHUNK_SIZE);
    const chunkKey = chunk.join(',');

    let reqPromise = inFlightRequests.get(chunkKey);
    if (!reqPromise) {
      reqPromise = (async () => {
        try {
          const res = await fetch(`/api/profiles?accounts=${chunkKey}`);
          if (!res.ok) return;

          const data = (await res.json()) as {
            profiles?: Record<string, { name?: string; portrait?: string }>;
          };

          if (data?.profiles) {
            for (const [rawAddr, prof] of Object.entries(data.profiles)) {
              if (prof?.name) {
                merged[canonicalAddress(rawAddr)] = {
                  name: prof.name,
                  portrait: prof.portrait ?? '01',
                };
              }
            }
          }
        } catch {
          // Fall back cleanly to Realm ID if proxy/network fails
        } finally {
          inFlightRequests.delete(chunkKey);
        }
      })();
      inFlightRequests.set(chunkKey, reqPromise);
    }

    await reqPromise;
  }

  saveCachedProfiles(merged);
  return merged;
}

export function formatPlayerIdentity(
  realm: NormalizedRealm,
  profiles: PlayerProfileMap
): {
  primaryName: string;
  subtitle: string | null;
  hasProfileName: boolean;
} {
  const key = canonicalAddress(realm.owner);
  const profile = profiles[key];

  if (profile?.name) {
    return {
      primaryName: profile.name,
      subtitle: `Realm #${realm.realmId}`,
      hasProfileName: true,
    };
  }

  return {
    primaryName: `Realm #${realm.realmId}`,
    subtitle: null,
    hasProfileName: false,
  };
}