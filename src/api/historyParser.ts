import type {
  NormalizedDeepSite,
  NormalizedHistoryEvent,
  NormalizedRealm,
} from '../types/frontier';
import {
  formatNumber,
  normalizeHexId,
  normalizeTroopCategory,
  parseBigIntSafe,
  parseScaled1e9,
  parseSignedCoord32,
} from '../utils/parsers';
import { fetchCachedJson, HERALD_BASE } from './httpCache';

export interface RawHistoryItem {
  block_number: number;
  event_index: number;
  transaction_hash: string;
  model: string;
  value: Record<string, any>;
}

export interface PlayerHistoryResult {
  events: NormalizedHistoryEvent[];
  oldestTimestamp: number | null;
  newestTimestamp: number | null;
  rawCount: number;
  exploredTileCount: number;
}

const IGNORED_STORY_VARIANTS = new Set([
  'ExplorationReward',
  'BuildingPaymentStory',
  'ResourceAmountsStory',
  'ProductionStory',
  'ExplorerDeleteStory',
]);

const RESOURCE_NAMES: Record<number, string> = {
  1: 'Wheat',
  23: 'Labor', // 0x17
  38: 'Essence', // 0x26
};

function formatResourceName(rawType: string | number | undefined): string {
  if (rawType === undefined || rawType === null) return 'resources';
  const id = Number(parseBigIntSafe(rawType));
  return RESOURCE_NAMES[id] ?? 'resources';
}

export interface ParseLookups {
  realmLookup?: Map<string, NormalizedRealm>;
  deepSiteLookup?: Map<string, NormalizedDeepSite>;
  armyLookup?: Map<string, { tier: string; category: string }>;
}

export function parseHistoryItem(
  item: RawHistoryItem,
  lookups?: ParseLookups
): NormalizedHistoryEvent | null {
  const v = item.value ?? {};
  const ts = Number(parseBigIntSafe(v.timestamp));
  const ownerWallet = (v.owner ?? '0x0').toLowerCase();

  if (item.model === 'BattleEvent') {
    const atkRealmHex = normalizeHexId(v.attacker_owner);
    const defRealmHex = normalizeHexId(v.defender_owner);
    const defEntityHex = normalizeHexId(v.defender_id);
    const winnerHex = normalizeHexId(v.winner_id);

    const atkRealm = lookups?.realmLookup?.get(atkRealmHex);
    const defRealm = defRealmHex !== '0x0' ? lookups?.realmLookup?.get(defRealmHex) : undefined;
    const deepSite = lookups?.deepSiteLookup?.get(defEntityHex);

    const isPvE = defRealmHex === '0x0';
    const defUnit = normalizeTroopCategory(v.defender?.category);

    const atkBefore = parseScaled1e9(v.attacker?.before);
    const atkAfter = parseScaled1e9(v.attacker?.after);
    const defBefore = parseScaled1e9(v.defender?.before);
    const defAfter = parseScaled1e9(v.defender?.after);

    const outcome =
      winnerHex === '0x0'
        ? 'Draw'
        : winnerHex === atkRealmHex
          ? 'Won'
          : 'Lost';

    let targetLabel = isPvE
      ? `PvE ${defUnit}`.trim()
      : defRealm
        ? `Realm #${defRealm.realmId} (${defUnit})`.trim()
        : `Rival ${defUnit}`.trim();

    if (deepSite) {
      targetLabel += ` @ ${deepSite.kindName}`;
    }

    const troopSummary =
      atkBefore > 0
        ? ` (${formatNumber(atkBefore)}→${formatNumber(atkAfter)} vs ${formatNumber(defBefore)}→${formatNumber(defAfter)})`
        : '';

    const rewards = Array.isArray(v.max_reward) ? v.max_reward : [];
    const lootParts = rewards
      .map((r: Record<string, any>) => {
        const amt = parseScaled1e9(r?.amount);
        if (amt <= 0) return null;
        return `+${formatNumber(amt)} ${formatResourceName(r?.resource_type)}`;
      })
      .filter(Boolean);
    const lootSuffix = lootParts.length > 0 ? ` • ${lootParts.join(', ')}` : '';

    return {
      id: `${item.transaction_hash}-${item.event_index}`,
      blockNumber: item.block_number,
      timestamp: ts,
      type: 'BattleEvent',
      ownerWallet: atkRealm?.owner ?? ownerWallet,
      realmEntityId: atkRealm?.entityId,
      summary: `${outcome} vs ${targetLabel}${troopSummary}${lootSuffix}`,
      coord: v.coord
        ? {
            x: parseSignedCoord32(v.coord.x),
            y: parseSignedCoord32(v.coord.y),
            alt: Boolean(v.coord.alt),
          }
        : undefined,
    };
  }

  const storyObj = v.story ?? {};
  const variant = Object.keys(storyObj)[0] ?? 'StoryEvent';

  if (IGNORED_STORY_VARIANTS.has(variant)) {
    return null;
  }

  const payload = storyObj[variant] ?? {};
  const actorRealm = lookups?.realmLookup?.get(normalizeHexId(v.entity_id));

  let summary = variant.replace('Story', '');
  switch (variant) {
    case 'SitePayout': {
      const amt = parseScaled1e9(payload.reward?.amount);
      const resName = formatResourceName(payload.reward?.resource_type);
      summary =
        amt > 0
          ? `Cleared site (+${formatNumber(amt, amt < 10 ? 2 : 0)} ${resName})`
          : 'Cleared site (Relic / XP)';
      break;
    }
    case 'ExplorerCreateStory': {
      const unit = normalizeTroopCategory(payload.category);
      summary = `Spawned ${formatNumber(parseScaled1e9(payload.amount))} ${unit}`;
      break;
    }
    case 'ExplorerAddStory': {
      const expHex = normalizeHexId(payload.explorer_id);
      const armyInfo = lookups?.armyLookup?.get(expHex);
      const unitLabel = armyInfo ? armyInfo.category : 'army';
      summary = `Reinforced ${unitLabel} (+${formatNumber(parseScaled1e9(payload.amount))} troops)`;
      break;
    }
    case 'TroopsTransferred':
      summary = `Transferred ${formatNumber(parseScaled1e9(payload.amount))} troops`;
      break;
    case 'GuardAddStory':
      summary = 'Garrisoned Deep structure';
      break;
    case 'StructureCapturedStory':
      summary = 'Captured Deep structure';
      break;
    case 'SiteUsed': {
      const siteType = payload.benefit ? Object.keys(payload.benefit)[0] : 'Site';
      summary = `Used ${siteType}`;
      break;
    }
    case 'RealmCreatedStory':
      summary = 'Settled Realm';
      break;
    case 'BuildingPlacementStory': {
      const verb =
        payload.change === 'Created'
          ? 'Constructed'
          : payload.change === 'Upgraded'
            ? 'Upgraded'
            : payload.change ?? 'Updated';
      const catId = payload.category ? Number(parseBigIntSafe(payload.category)) : 0;
      const catSuffix = catId > 0 ? ` (#${catId})` : '';
      summary = `${verb} Realm building${catSuffix}`;
      break;
    }
    case 'StructureLevelUpStory':
      summary = 'Upgraded Castle tier';
      break;
    case 'ResourceTransferStory':
      summary = 'Transferred resources';
      break;
    case 'RelicCollected': {
      const kind = String(payload.kind ?? '').trim();
      const rank = Number(parseBigIntSafe(payload.rank));
      const rankSuffix = rank > 0 ? ` T${rank}` : '';
      summary = kind ? `Collected ${kind}${rankSuffix} Relic` : 'Collected Relic';
      break;
    }
  }

  return {
    id: `${item.transaction_hash}-${item.event_index}`,
    blockNumber: item.block_number,
    timestamp: ts,
    type: variant,
    ownerWallet,
    realmEntityId: actorRealm?.entityId,
    summary,
  };
}

export async function fetchPlayerHistory(
  gameId: number,
  wallet: string,
  lookups?: ParseLookups
): Promise<PlayerHistoryResult> {
  if (!wallet || wallet === '0x0') {
    return {
      events: [],
      oldestTimestamp: null,
      newestTimestamp: null,
      rawCount: 0,
      exploredTileCount: 0,
    };
  }

  const res = await fetchCachedJson<{
    items?: RawHistoryItem[];
    next_cursor?: string | null;
  }>(`${HERALD_BASE}/games/${gameId}/history?owner=${wallet}&limit=500`);

  const rawItems = res.items ?? [];

  // Merge live armies with historical ExplorerCreateStory events so reinforcements
  // resolve their exact unit type even if the army later died or despawned.
  const combinedArmyLookup = new Map<string, { tier: string; category: string }>(
    lookups?.armyLookup ?? []
  );

  let newestTimestamp: number | null = null;
  let oldestTimestamp: number | null = null;
  let explorationRewardRows = 0;

  for (const item of rawItems) {
    const ts = Number(parseBigIntSafe(item.value?.timestamp));
    if (ts > 0) {
      if (newestTimestamp === null || ts > newestTimestamp) newestTimestamp = ts;
      if (oldestTimestamp === null || ts < oldestTimestamp) oldestTimestamp = ts;
    }

    const story = item.value?.story;
    if (item.model === 'StoryEvent' && story) {
      if (story.ExplorationReward) {
        explorationRewardRows += 1;
      } else if (story.ExplorerCreateStory) {
        const expHex = normalizeHexId(story.ExplorerCreateStory.explorer_id);
        if (!combinedArmyLookup.has(expHex)) {
          combinedArmyLookup.set(expHex, {
            tier: story.ExplorerCreateStory.tier ?? 'T1',
            category: normalizeTroopCategory(story.ExplorerCreateStory.category),
          });
        }
      }
    }
  }

  const enrichedLookups: ParseLookups = {
    ...lookups,
    armyLookup: combinedArmyLookup,
  };

  const events = rawItems
    .map((item) => parseHistoryItem(item, enrichedLookups))
    .filter((ev): ev is NormalizedHistoryEvent => ev !== null);

  return {
    events,
    oldestTimestamp,
    newestTimestamp,
    rawCount: rawItems.length,
    exploredTileCount: Math.floor(explorationRewardRows / 2),
  };
}

export { normalizeTroopCategory };