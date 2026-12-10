import type { GameSummary } from '../types/frontier';
import { normalizeHexId, parseBigIntSafe, parseScaled1e9 } from '../utils/parsers';
import { fetchCachedJson, fetchSnapshotModels, HERALD_BASE } from './httpCache';

export interface ResourceEconomyMetric {
  stored: number;
  ratePerHour: number;
  buildingCount: number;
}

export interface RealmResearchSnapshot {
  farm: number; // bits 0..6 (0..5): Wheat output (100% + 50%/rank)
  workshop: number; // bits 7..13 (0..5): Labor output (100% + 50%/rank)
  conscription: number; // bits 14..20 (0..5): Troop output (120 + 60/rank per hr)
  rations: number; // bits 24..26 (0..5): Wheat upkeep (2.0 - 0.2/rank per troop)
  supplyYard: number; // bits 27..29 (0..5): Max stamina (180 + 30/rank)
  barracks: number; // bits 30..31 (0..3): Knight Oath slots (2 + rank, max 5)
  scoutsLodge: number; // bits 32..33 (0..3): Scout Oath slots (2 + rank, max 5)
  range: number; // bits 34..35 (0..3): Archer Oath slots (2 + rank, max 5)
  deepPath: number; // bits 48..55 (0..3): 1=Well Lore, 2=Shrine Lore, 3=Spire Lore
}

export interface RealmEconomySnapshot {
  labor: ResourceEconomyMetric;
  wheat: ResourceEconomyMetric;
  essence: ResourceEconomyMetric;
  knights: ResourceEconomyMetric;
  archers: ResourceEconomyMetric;
  scouts: ResourceEconomyMetric;
  research: RealmResearchSnapshot;
}

export function decodeRealmKnowledge(rawLearned: string | number | bigint | null | undefined): RealmResearchSnapshot {
  const v = typeof rawLearned === 'bigint' ? rawLearned : parseBigIntSafe(rawLearned);
  return {
    farm: Math.min(5, Number((v >> 0n) & 0x7fn)),
    workshop: Math.min(5, Number((v >> 7n) & 0x7fn)),
    conscription: Math.min(5, Number((v >> 14n) & 0x7fn)),
    rations: Math.min(5, Number((v >> 24n) & 0x7n)),
    supplyYard: Math.min(5, Number((v >> 27n) & 0x7n)),
    barracks: Math.min(3, Number((v >> 30n) & 0x3n)),
    scoutsLodge: Math.min(3, Number((v >> 32n) & 0x3n)),
    range: Math.min(3, Number((v >> 34n) & 0x3n)),
    deepPath: Math.min(3, Number((v >> 48n) & 0xffn)),
  };
}

type ResourceMetricKey = 'labor' | 'wheat' | 'essence' | 'knights' | 'archers' | 'scouts';

const RESOURCE_TYPE_KEY: Record<number, ResourceMetricKey> = {
  23: 'labor', // 0x17
  26: 'knights', // 0x1a
  29: 'archers', // 0x1d
  32: 'scouts', // 0x20
  35: 'wheat', // 0x23
  38: 'essence', // 0x26
};

function emptyMetric(): ResourceEconomyMetric {
  return { stored: 0, ratePerHour: 0, buildingCount: 0 };
}

/**
 * Lazy-fetches ResourceProduction + ResourceBalance + RealmKnowledge snapshot
 * (cached 60s across all players) and extracts the inspected Realm's storage,
 * hourly production rates, and decoded research ranks.
 */
export async function fetchRealmEconomy(
  gameId: number,
  realmEntityId: string,
  forceRefresh = false
): Promise<RealmEconomySnapshot | null> {
  const targetHex = normalizeHexId(realmEntityId);
  if (!gameId || targetHex === '0x0') return null;

  const snap = await fetchSnapshotModels<Record<string, any>>(
    gameId,
    ['ResourceProduction', 'ResourceBalance', 'RealmKnowledge'],
    forceRefresh
  );

  const economy: RealmEconomySnapshot = {
    labor: emptyMetric(),
    wheat: emptyMetric(),
    essence: emptyMetric(),
    knights: emptyMetric(),
    archers: emptyMetric(),
    scouts: emptyMetric(),
    research: decodeRealmKnowledge(0n),
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const baseBalance: Record<ResourceMetricKey, number> = {
    labor: 0,
    wheat: 0,
    essence: 0,
    knights: 0,
    archers: 0,
    scouts: 0,
  };
  const accruedBalance: Record<ResourceMetricKey, number> = {
    labor: 0,
    wheat: 0,
    essence: 0,
    knights: 0,
    archers: 0,
    scouts: 0,
  };

  for (const mod of snap.models ?? []) {
    if (mod.model === 'ResourceBalance') {
      for (const row of mod.rows ?? []) {
        const v = row.value ?? {};
        if (normalizeHexId(v.entity_id) !== targetHex) continue;
        const rType = Number(parseBigIntSafe(v.resource_type));
        const key = RESOURCE_TYPE_KEY[rType];
        if (!key) continue;
        baseBalance[key] = parseScaled1e9(v.balance);
      }
    } else if (mod.model === 'ResourceProduction') {
      for (const row of mod.rows ?? []) {
        const v = row.value ?? {};
        if (normalizeHexId(v.entity_id) !== targetHex) continue;
        const rType = Number(parseBigIntSafe(v.resource_type));
        const key = RESOURCE_TYPE_KEY[rType];
        if (!key) continue;
        const bldgs = Number(parseBigIntSafe(v.building_count));
        const rawRatePerSec = Number(parseBigIntSafe(v.production_rate)) / 1e9;
        economy[key].buildingCount = bldgs;
        economy[key].ratePerHour = Math.round(rawRatePerSec * 3600);

        const lastSettledAt = Number(parseBigIntSafe(v.last_settled_at));
        if (rawRatePerSec > 0 && lastSettledAt > 0 && nowSec > lastSettledAt) {
          const rawOutputLeft = parseBigIntSafe(v.output_amount_left);
          const outputCap =
            rawOutputLeft >= 1n << 120n ? Infinity : parseScaled1e9(v.output_amount_left);
          accruedBalance[key] = Math.min(outputCap, (nowSec - lastSettledAt) * rawRatePerSec);
        }
      }
    } else if (mod.model === 'RealmKnowledge') {
      for (const row of mod.rows ?? []) {
        const v = row.value ?? {};
        if (normalizeHexId(v.structure_id) !== targetHex) continue;
        economy.research = decodeRealmKnowledge(v.learned);
        break;
      }
    }
  }

  const metricKeys: ResourceMetricKey[] = [
    'labor',
    'wheat',
    'essence',
    'knights',
    'archers',
    'scouts',
  ];
  for (const key of metricKeys) {
    economy[key].stored = baseBalance[key] + accruedBalance[key];
  }

  return economy;
}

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