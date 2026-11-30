import type { GameSummary } from '../types/frontier';
import { fetchCachedJson, HERALD_BASE } from './httpCache';

export interface LivePlayerState {
  registered: boolean;
  settled: boolean;
  held_realm_id: number | null;
  has_home_source: boolean;
  taken_realm_ids: number[];
  today_quest: {
    quest_id: number;
    progress: number;
    target: number;
    labor: number;
  } | null;
  fragments: number | null;
  ancient_seal: boolean;
}

export async function fetchPlayerState(
  wallet: string,
  forceRefresh = false
): Promise<LivePlayerState | null> {
  if (!wallet || wallet === '0x0') return null;
  const dir = await fetchCachedJson<{
    games: Array<GameSummary & { player_state?: LivePlayerState | null }>;
  }>(`${HERALD_BASE}/games?player=${wallet}`, forceRefresh);

  const game =
    dir.games.find((g) => /^frontier-\d+$/.test(g.name)) ??
    dir.games.find((g) => g.status === 'Live') ??
    dir.games[0];

  return game?.player_state ?? null;
}

/**
 * Fetches today_quest progress for a list of Aspect member wallets in small
 * polite batches (4 concurrent requests at a time) using the 60s cache.
 */
export async function fetchAspectMemberQuests(
  wallets: string[],
  forceRefresh = false
): Promise<Record<string, LivePlayerState | null>> {
  const unique = Array.from(
    new Set(wallets.map((w) => w.toLowerCase()).filter((w) => w && w !== '0x0'))
  );
  const results: Record<string, LivePlayerState | null> = {};
  const CONCURRENCY = 4;

  for (let i = 0; i < unique.length; i += CONCURRENCY) {
    const batch = unique.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(
      batch.map(async (wallet) => {
        try {
          const state = await fetchPlayerState(wallet, forceRefresh);
          return [wallet, state] as const;
        } catch {
          return [wallet, null] as const;
        }
      })
    );
    for (const [wallet, state] of settled) {
      results[wallet] = state;
    }
  }

  return results;
}