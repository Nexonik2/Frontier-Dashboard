import type {
  AspectId,
  BeastGuardInfo,
  DeepGuardSquad,
  FrontierDashboardData,
  GameSummary,
  NormalizedArmy,
  NormalizedDeepSite,
  NormalizedHistoryEvent,
  NormalizedRealm,
} from '../types/frontier';
import {
  ANTIDOTE_BLEED_SAVED_PER_TIER,
  decodeArmyOaths,
  DEEP_BASE_BLEED_PER_TICK,
  normalizeHexId,
  ORDERS,
  parseBigIntSafe,
  parseScaled1e9,
  REALM_TIERS,
  VITRIOL_BLEED_SAVED_PER_TICK,
  VITRIOL_OATH_BIT,
} from '../utils/parsers';
import { fetchCachedJson, HERALD_BASE, subscribeToHeraldUpdates } from './httpCache';
import {
  fetchPlayerHistory,
  normalizeTroopCategory,
  parseHistoryItem,
  type PlayerHistoryResult,
  type RawHistoryItem,
} from './historyParser';
import {
  fetchAspectMemberQuests,
  fetchPlayerState,
  fetchRealmEconomy,
  type LivePlayerState,
  type RealmEconomySnapshot,
} from './playerApi';

const DEEP_KIND_MAP: Record<number, NormalizedDeepSite['kindName']> = {
  0: 'Hyperstructure Archive',
  1: 'Essence Core',
  2: 'Ethereal Mine',
  3: 'Bane Altar',
};

/**
 * Converts onchain Dojo boost percentage numerators (stored in basis points, e.g. 1000 = 10%, 3000 = 30%)
 * into human-readable percentage points.
 */
function parseBoostPercent(rawBps: string | number | null | undefined): number {
  const raw = Number(parseBigIntSafe(rawBps));
  if (raw <= 0) return 0;
  return raw >= 100 ? Number((raw / 100).toFixed(1)) : raw;
}

async function fetchMultiPageHistory(
  gameId: number,
  forceRefresh: boolean
): Promise<RawHistoryItem[]> {
  const allItems: RawHistoryItem[] = [];
  const PAGE_SIZE = 500;
  const MAX_PAGES = 3;

  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const url: string = cursor
      ? `${HERALD_BASE}/games/${gameId}/history?limit=${PAGE_SIZE}&before=${encodeURIComponent(cursor)}`
      : `${HERALD_BASE}/games/${gameId}/history?limit=${PAGE_SIZE}`;
    const res: {
      items?: RawHistoryItem[];
      next_cursor?: string | null;
    } = await fetchCachedJson<{
      items?: RawHistoryItem[];
      next_cursor?: string | null;
    }>(url, forceRefresh);
    const items = res.items ?? [];
    allItems.push(...items);

    if (items.length < PAGE_SIZE || !res.next_cursor) break;
    cursor = res.next_cursor;
  }

  return allItems;
}

async function fetchLiveFrontierData(forceRefresh = false): Promise<FrontierDashboardData> {
  const dir = await fetchCachedJson<{
    confirmed_block: number;
    games: GameSummary[];
  }>(`${HERALD_BASE}/games`, forceRefresh);

  const games = dir.games ?? [];
  const game =
    games.find((g) => /^frontier-\d+$/.test(g.name) && g.status === 'Live') ??
    games.find((g) => /^frontier-\d+$/.test(g.name)) ??
    games.find((g) => g.status === 'Live') ??
    games[0];

  if (!game) {
    throw new Error('No Season 1 or active Realms: Frontier game is currently live on the shard.');
  }

  const gid = game.game_id;
  const activeDayIndex = Math.max(0, game.day_index ?? 0);

  // Release 38 verified snapshot models (DeepGuard removed in Release 38)
  const modelsParam = [
    'Structure',
    'HomeAspect',
    'DeepSite',
    'DeepArmy',
    'DeepTick',
    'DeepDay',
    'Guard',
    'ExplorerTroops',
    'ArmySlot',
    'ArmyProgress',
    'ArmyDay',
    'WorldBane',
    'TeamBane',
    'AspectActivity',
    'AltarBar',
    'QuestProgress',
    'LaborGrant',
    'Seal',
    'QuestBoost',
  ].join(',');

  const [snapshotRes, rawHistoryItems, guardTransferRes] = await Promise.all([
    fetchCachedJson<{
      confirmed_block: number;
      models: Array<{ model: string; rows: Array<{ key: string; value: Record<string, any> }> }>;
    }>(`${HERALD_BASE}/games/${gid}/snapshot?models=${modelsParam}`, forceRefresh),
    fetchMultiPageHistory(gid, forceRefresh),
    fetchCachedJson<{ items?: RawHistoryItem[] }>(
      `${HERALD_BASE}/games/${gid}/history?story=TroopsTransferred&limit=500`,
      forceRefresh
    ).catch(() => ({ items: [] as RawHistoryItem[] })),
  ]);

  const memberByRealmHex = new Map<
    string,
    { glory: number; rank: number; owner: string; realmId: number }
  >();

  for (const aspectId of [1, 2, 3, 4] as AspectId[]) {
    for (let offset = 0; ; offset += 100) {
      const page = await fetchCachedJson<{
        total: number;
        limit: number;
        members: Array<{
          rank: number;
          entity_id: string;
          realm_id: number;
          owner: string;
          glory: string;
        }>;
      }>(
        `${HERALD_BASE}/games/${gid}/aspects/${aspectId}/members?limit=100&offset=${offset}`,
        forceRefresh
      );

      for (const m of page.members) {
        const hexId = normalizeHexId(m.entity_id);
        memberByRealmHex.set(hexId, {
          glory: parseScaled1e9(m.glory),
          rank: m.rank,
          owner: m.owner.toLowerCase(),
          realmId: m.realm_id,
        });
      }

      if (offset + page.limit >= page.total) break;
    }
  }

  const modelMap = new Map<string, Array<{ key: string; value: Record<string, any> }>>();
  for (const entry of snapshotRes.models) {
    modelMap.set(entry.model, entry.rows ?? []);
  }

  const nowSec = Math.floor(Date.now() / 1000);

  // Layer 1 & 3 of Last Active: Recent History + RealmCreatedStory timestamps
  const lastActiveByWallet = new Map<string, number>();
  const lastActiveByRealmHex = new Map<string, number>();

  // Track active Antidote relics collected by roaming explorers from StoryEvent:RelicCollected
  const antidoteByExplorer = new Map<string, { rank: number; expiresAt: number }>();

  for (const item of rawHistoryItems) {
    const v = item.value ?? {};
    const wallet = (v.owner ?? '').toLowerCase();
    const ts = Number(parseBigIntSafe(v.timestamp));
    if (wallet && wallet !== '0x0' && ts > 0) {
      const prev = lastActiveByWallet.get(wallet) ?? 0;
      if (ts > prev) lastActiveByWallet.set(wallet, ts);
    }

    if (item.model === 'StoryEvent' && v.story) {
      if (v.story.RealmCreatedStory && v.entity_id && ts > 0) {
        const realmHex = normalizeHexId(v.entity_id);
        const prev = lastActiveByRealmHex.get(realmHex) ?? 0;
        if (ts > prev) lastActiveByRealmHex.set(realmHex, ts);
      }

      const relicCollected = v.story.RelicCollected;
      if (relicCollected && relicCollected.explorer_id) {
        const kind = String(relicCollected.kind ?? '');
        if (kind === 'Antidote') {
          const expHex = normalizeHexId(relicCollected.explorer_id);
          const rank = Number(parseBigIntSafe(relicCollected.rank));
          const expiresAt = Number(parseBigIntSafe(relicCollected.expires_at));
          if (rank > 0 && (expiresAt === 0 || expiresAt > nowSec)) {
            const prev = antidoteByExplorer.get(expHex);
            if (!prev || rank > prev.rank || (rank === prev.rank && expiresAt > prev.expiresAt)) {
              antidoteByExplorer.set(expHex, { rank, expiresAt });
            }
          }
        }
      }
    }
  }

  // Layer 2 of Last Active: ArmySlot.stamina.settled_at per Realm structure_id
  for (const row of modelMap.get('ArmySlot') ?? []) {
    const v = row.value ?? {};
    const structHex = normalizeHexId(v.structure_id);
    const settledAt = Number(parseBigIntSafe(v.stamina?.settled_at));
    if (structHex !== '0x0' && settledAt > 0) {
      const prev = lastActiveByRealmHex.get(structHex) ?? 0;
      if (settledAt > prev) lastActiveByRealmHex.set(structHex, settledAt);
    }
  }

  // Bulk Season 1 Pass & Quest Boost lookups by wallet
  const ancientSealAccounts = new Set<string>();
  for (const row of modelMap.get('Seal') ?? []) {
    const acct = String(row.value?.account ?? '').toLowerCase();
    if (acct && acct !== '0x0') {
      ancientSealAccounts.add(acct);
    }
  }

  const questBoostAccounts = new Set<string>();
  for (const row of modelMap.get('QuestBoost') ?? []) {
    const acct = String(row.value?.account ?? '').toLowerCase();
    const expiresAt = Number(parseBigIntSafe(row.value?.expires_at));
    if (acct && acct !== '0x0' && expiresAt > nowSec) {
      questBoostAccounts.add(acct);
    }
  }

  // Bulk QuestProgress & LaborGrant lookups for activeDayIndex by home Realm entity_id
  const questProgressByRealmHex = new Map<
    string,
    { progress: number; completedLevel: number }
  >();
  for (const row of modelMap.get('QuestProgress') ?? []) {
    const v = row.value ?? {};
    if (Number(parseBigIntSafe(v.day)) !== activeDayIndex) continue;
    const homeHex = normalizeHexId(v.home);
    questProgressByRealmHex.set(homeHex, {
      progress: Number(parseBigIntSafe(v.progress)),
      completedLevel: Number(parseBigIntSafe(v.completed_level)),
    });
  }

  const laborGrantByRealmHex = new Map<string, { labor: number; essence: number }>();
  for (const row of modelMap.get('LaborGrant') ?? []) {
    const v = row.value ?? {};
    if (Number(parseBigIntSafe(v.day)) !== activeDayIndex) continue;
    const homeHex = normalizeHexId(v.home);
    const prev = laborGrantByRealmHex.get(homeHex) ?? { labor: 0, essence: 0 };
    laborGrantByRealmHex.set(homeHex, {
      labor: prev.labor + parseScaled1e9(v.amount),
      essence: prev.essence + parseScaled1e9(v.essence),
    });
  }

  const aspectByRealmHex = new Map<string, AspectId>();
  for (const row of modelMap.get('HomeAspect') ?? []) {
    const homeHex = normalizeHexId(row.value.home);
    const aspectNum = Number(parseBigIntSafe(row.value.aspect)) as AspectId;
    if (aspectNum >= 1 && aspectNum <= 4) {
      aspectByRealmHex.set(homeHex, aspectNum);
    }
  }

  const structureMaxGuardsByHex = new Map<string, number>();
  const realmLookup = new Map<string, NormalizedRealm>();
  const realmByOwnerWallet = new Map<string, NormalizedRealm>();
  const realms: NormalizedRealm[] = [];

  for (const row of modelMap.get('Structure') ?? []) {
    const v = row.value;
    const entityHex = normalizeHexId(v?.entity_id);
    const maxGuards = Number(parseBigIntSafe(v?.base?.troop_max_guard_count));
    if (entityHex !== '0x0' && maxGuards > 0) {
      structureMaxGuardsByHex.set(entityHex, maxGuards);
    }
    if (v?.base?.category !== '0x1') continue;

    const level = Number(parseBigIntSafe(v.base?.level));
    const tierInfo = REALM_TIERS[level] ?? REALM_TIERS[0];
    const orderId = Number(parseBigIntSafe(v.metadata?.order));
    const realmId = Number(parseBigIntSafe(v.metadata?.realm_id));
    const memberInfo = memberByRealmHex.get(entityHex);
    const aspectId = aspectByRealmHex.get(entityHex) ?? 1;
    const ownerWallet = (v.owner || memberInfo?.owner || '0x0').toLowerCase();

    const walletLastTs = lastActiveByWallet.get(ownerWallet) ?? 0;
    const realmLastTs = lastActiveByRealmHex.get(entityHex) ?? 0;
    const mergedLastActive = Math.max(walletLastTs, realmLastTs);

    const questProg = questProgressByRealmHex.get(entityHex);
    const laborGrant = laborGrantByRealmHex.get(entityHex);

    const realmObj: NormalizedRealm = {
      entityId: entityHex,
      realmId: realmId || memberInfo?.realmId || 0,
      owner: ownerWallet,
      aspectId,
      level,
      tierName: tierInfo.name,
      maxArmies: tierInfo.maxArmies,
      orderId,
      orderName: ORDERS[orderId] ?? `Order #${orderId}`,
      hasWonder: Boolean(v.metadata?.has_wonder),
      deepestDepth: Number(parseBigIntSafe(v.metadata?.deepest_depth)),
      glory: memberInfo?.glory ?? 0,
      aspectRank: memberInfo?.rank ?? null,
      lastActiveAt: mergedLastActive > 0 ? mergedLastActive : null,
      hasAncientSeal: ancientSealAccounts.has(ownerWallet),
      hasQuestBoost: questBoostAccounts.has(ownerWallet),
      questProgress: questProg?.progress ?? 0,
      questCompletedLevel: questProg?.completedLevel ?? 0,
      questLaborGranted: laborGrant?.labor ?? 0,
      questEssenceGranted: laborGrant?.essence ?? 0,
    };

    realms.push(realmObj);
    realmLookup.set(entityHex, realmObj);
    if (ownerWallet && ownerWallet !== '0x0') {
      realmByOwnerWallet.set(ownerWallet, realmObj);
    }
  }

  // Decode ArmyProgress (16-bit Oaths bitmask) and ArmyDay (active Game Day check)
  const oathsByExplorer = new Map<string, ReturnType<typeof decodeArmyOaths>>();
  for (const row of modelMap.get('ArmyProgress') ?? []) {
    const expHex = normalizeHexId(row.value.explorer_id);
    oathsByExplorer.set(expHex, decodeArmyOaths(row.value.oaths));
  }

  const armyDayByExplorer = new Map<string, number>();
  for (const row of modelMap.get('ArmyDay') ?? []) {
    const expHex = normalizeHexId(row.value.explorer_id);
    armyDayByExplorer.set(expHex, Number(parseBigIntSafe(row.value.day)));
  }

  // Global Deep attrition tick counter
  const deepTickRows = modelMap.get('DeepTick') ?? [];
  const paidTick =
    deepTickRows.length > 0 ? parseBigIntSafe(deepTickRows[0].value.paid_tick) : 0n;

  // Track roaming explorers on The Deep layer + their last settled attrition tick
  const deepLastTickByExplorer = new Map<string, bigint>();
  for (const row of modelMap.get('DeepArmy') ?? []) {
    const idRaw = row.value.explorer_id ?? row.value.army_id ?? row.value.entity_id;
    if (idRaw) {
      const expHex = normalizeHexId(idRaw);
      const lastTick = parseBigIntSafe(row.value.last_tick);
      deepLastTickByExplorer.set(expHex, lastTick);
    }
  }

  // Track explorers acting on sub-surface Ethereal layers (coord.alt === true)
  const etherealExplorerIds = new Set<string>();
  for (const item of rawHistoryItems) {
    const v = item.value ?? {};
    if (item.model === 'BattleEvent' && v.coord?.alt === true && v.attacker_id) {
      etherealExplorerIds.add(normalizeHexId(v.attacker_id));
    } else if (item.model === 'StoryEvent' && v.story) {
      const expReward = v.story.ExplorationReward;
      if (expReward?.coord?.alt === true && expReward.explorer_id) {
        etherealExplorerIds.add(normalizeHexId(expReward.explorer_id));
      }
    }
  }

  const armies: NormalizedArmy[] = [];
  const armyLookup = new Map<string, { tier: string; category: string }>();
  const deepRealmIds = new Set<string>();

  for (const row of modelMap.get('ExplorerTroops') ?? []) {
    const v = row.value;
    const explorerHex = normalizeHexId(v.explorer_id);

    // Filter out expired armies from prior Game Days
    const recordedDay = armyDayByExplorer.get(explorerHex);
    if (recordedDay !== undefined && recordedDay !== activeDayIndex) {
      continue;
    }

    const realmHex = normalizeHexId(v.owner);
    const parentRealm = realmLookup.get(realmHex);
    const boosts = v.troops?.boosts ?? {};
    const category = normalizeTroopCategory(v.troops?.category);
    const tier = v.troops?.tier ?? 'T1';
    const decodedOaths = oathsByExplorer.get(explorerHex) ?? { mask: 0, oaths: [] };
    const hasVitriol = (decodedOaths.mask & (1 << VITRIOL_OATH_BIT)) !== 0;
    const antidoteInfo = antidoteByExplorer.get(explorerHex);
    const antidoteTier = antidoteInfo?.rank ?? 0;
    const antidoteExpiresAt = antidoteInfo?.expiresAt ?? 0;

    const rawTroops = parseScaled1e9(v.troops?.count);
    const lastTick = deepLastTickByExplorer.get(explorerHex);
    const inDeep = lastTick !== undefined;

    // Subtract unsettled 2-minute Deep poison ticks for roaming Deep armies:
    // Release 38: 200 base bleed/tick, 150 with Vitriol Oath, minus 10 * antidoteTier
    let effectiveTroops = rawTroops;
    if (inDeep && lastTick !== undefined && paidTick > lastTick) {
      const unsettledTicks = Number(paidTick - lastTick);
      const baseBleed = hasVitriol
        ? DEEP_BASE_BLEED_PER_TICK - VITRIOL_BLEED_SAVED_PER_TICK
        : DEEP_BASE_BLEED_PER_TICK;
      const drainPerTick = Math.max(
        0,
        baseBleed - antidoteTier * ANTIDOTE_BLEED_SAVED_PER_TIER
      );
      effectiveTroops = Math.max(0, Number((rawTroops - unsettledTicks * drainPerTick).toFixed(2)));
    }

    // Skip zeroed/dead armies
    if (effectiveTroops <= 0) {
      continue;
    }

    if (inDeep && realmHex !== '0x0') {
      deepRealmIds.add(realmHex);
    }

    const damageBoostEndAt = Number(parseBigIntSafe(boosts.incr_damage_dealt_end_at));
    const damageBoostPct =
      damageBoostEndAt > nowSec
        ? parseBoostPercent(boosts.incr_damage_dealt_percent_num)
        : 0;
    const defenseBoostEndAt = Number(parseBigIntSafe(boosts.decr_damage_gotten_end_at));
    const defenseBoostPct =
      defenseBoostEndAt > nowSec
        ? parseBoostPercent(boosts.decr_damage_gotten_percent_num)
        : 0;
    const staminaBoostSecondsLeft = Number(
      parseBigIntSafe(boosts.incr_stamina_regen_seconds_left)
    );
    const staminaBoostPct =
      staminaBoostSecondsLeft > 0
        ? parseBoostPercent(boosts.incr_stamina_regen_percent_num)
        : 0;
    const exploreBoostEndAt = Number(parseBigIntSafe(boosts.incr_explore_reward_end_at));
    const exploreBoostPct =
      exploreBoostEndAt > nowSec
        ? parseBoostPercent(boosts.incr_explore_reward_percent_num)
        : 0;

    const armyObj: NormalizedArmy = {
      explorerId: explorerHex,
      realmEntityId: realmHex,
      realmId: parentRealm?.realmId ?? 0,
      ownerWallet: parentRealm?.owner ?? '0x0',
      aspectId: parentRealm?.aspectId ?? 1,
      category,
      tier,
      troops: effectiveTroops,
      inDeep,
      inEthereal: !inDeep && etherealExplorerIds.has(explorerHex),
      guardingSiteNumber: null,
      guardSlot: null,
      battleCooldownEnd: Number(parseBigIntSafe(v.troops?.battle_cooldown_end)),
      oathsMask: decodedOaths.mask,
      oaths: decodedOaths.oaths,
      antidoteTier,
      antidoteExpiresAt: antidoteTier > 0 ? antidoteExpiresAt : 0,
      hasDamageBoost: damageBoostPct > 0,
      hasDefenseBoost: defenseBoostPct > 0,
      hasStaminaBoost: staminaBoostPct > 0,
      damageBoostPct,
      damageBoostEndAt: damageBoostPct > 0 ? damageBoostEndAt : 0,
      defenseBoostPct,
      defenseBoostEndAt: defenseBoostPct > 0 ? defenseBoostEndAt : 0,
      staminaBoostPct,
      staminaBoostSecondsLeft: staminaBoostPct > 0 ? staminaBoostSecondsLeft : 0,
      exploreBoostPct,
      exploreBoostEndAt: exploreBoostPct > 0 ? exploreBoostEndAt : 0,
    };

    armies.push(armyObj);
    armyLookup.set(explorerHex, { tier, category });
  }

  // Index active Guard rows by structure_id (matches DeepSite.entity_id for Deep sites).
  // Release 38 unified Guard model holds both PvE Beasts (DeepSite.aspect === "0x0")
  // and player Aspect garrisons (DeepSite.aspect "0x1".."0x4"), without owner/explorer_id.
  const deepSiteRows = modelMap.get('DeepSite') ?? [];
  const deepSiteNums = new Set(
    deepSiteRows.map((row) => Number(parseBigIntSafe(row.value.entity_id)))
  );

  const activeGuardsBySite = new Map<
    number,
    Array<{
      slot: number;
      category: string;
      tier: string;
      troops: number;
      oathsMask: number;
      antidoteRank: number;
      antidoteExpiresAt: number;
      damageBoostPct: number;
      damageBoostEndAt: number;
      defenseBoostPct: number;
      defenseBoostEndAt: number;
      staminaBoostPct: number;
      staminaBoostSecondsLeft: number;
      exploreBoostPct: number;
      exploreBoostEndAt: number;
    }>
  >();

  for (const row of modelMap.get('Guard') ?? []) {
    const v = row.value ?? {};
    const siteNum = Number(parseBigIntSafe(v.structure_id));
    if (!deepSiteNums.has(siteNum)) continue;

    const destroyedTick = parseBigIntSafe(v.destroyed_tick);
    const troopsCount = parseScaled1e9(v.troops?.count);
    if (destroyedTick > 0n || troopsCount <= 0) continue;

    const decodedOaths = decodeArmyOaths(v.oaths);
    const antidoteExpires = Number(parseBigIntSafe(v.antidote?.expires_at));
    const antidoteRank =
      antidoteExpires > nowSec ? Number(parseBigIntSafe(v.antidote?.rank)) : 0;

    const boosts = v.troops?.boosts ?? {};
    const damageBoostEndAt = Number(parseBigIntSafe(boosts.incr_damage_dealt_end_at));
    const damageBoostPct =
      damageBoostEndAt > nowSec
        ? parseBoostPercent(boosts.incr_damage_dealt_percent_num)
        : 0;
    const defenseBoostEndAt = Number(parseBigIntSafe(boosts.decr_damage_gotten_end_at));
    const defenseBoostPct =
      defenseBoostEndAt > nowSec
        ? parseBoostPercent(boosts.decr_damage_gotten_percent_num)
        : 0;
    const staminaBoostSecondsLeft = Number(
      parseBigIntSafe(boosts.incr_stamina_regen_seconds_left)
    );
    const staminaBoostPct =
      staminaBoostSecondsLeft > 0
        ? parseBoostPercent(boosts.incr_stamina_regen_percent_num)
        : 0;
    const exploreBoostEndAt = Number(parseBigIntSafe(boosts.incr_explore_reward_end_at));
    const exploreBoostPct =
      exploreBoostEndAt > nowSec
        ? parseBoostPercent(boosts.incr_explore_reward_percent_num)
        : 0;

    const list = activeGuardsBySite.get(siteNum) ?? [];
    list.push({
      slot: Number(parseBigIntSafe(v.slot)) + 1,
      category: normalizeTroopCategory(v.troops?.category),
      tier: v.troops?.tier ?? 'T1',
      troops: troopsCount,
      oathsMask: decodedOaths.mask,
      antidoteRank,
      antidoteExpiresAt: antidoteRank > 0 ? antidoteExpires : 0,
      damageBoostPct,
      damageBoostEndAt: damageBoostPct > 0 ? damageBoostEndAt : 0,
      defenseBoostPct,
      defenseBoostEndAt: defenseBoostPct > 0 ? defenseBoostEndAt : 0,
      staminaBoostPct,
      staminaBoostSecondsLeft: staminaBoostPct > 0 ? staminaBoostSecondsLeft : 0,
      exploreBoostPct,
      exploreBoostEndAt: exploreBoostPct > 0 ? exploreBoostEndAt : 0,
    });
    activeGuardsBySite.set(siteNum, list);
  }

  // Resolve latest player wallet per Deep (siteNumber, 1-based slot) from TroopsTransferred -> target.Guard
  const guardOwnerBySiteSlot = new Map<
    string,
    { ownerWallet: string; blockNumber: number; eventIndex: number }
  >();
  for (const item of guardTransferRes.items ?? []) {
    const v = item.value ?? {};
    const tg = v.story?.TroopsTransferred?.target?.Guard;
    if (!tg) continue;
    const siteNum = Number(parseBigIntSafe(tg.structure_id));
    const slot1Based = Number(parseBigIntSafe(tg.slot)) + 1;
    const ownerWallet = String(v.owner ?? '').toLowerCase();
    if (!siteNum || !ownerWallet || ownerWallet === '0x0') continue;

    const key = `${siteNum}:${slot1Based}`;
    const prev = guardOwnerBySiteSlot.get(key);
    const blk = item.block_number ?? 0;
    const evIdx = item.event_index ?? 0;
    if (
      !prev ||
      blk > prev.blockNumber ||
      (blk === prev.blockNumber && evIdx > prev.eventIndex)
    ) {
      guardOwnerBySiteSlot.set(key, {
        ownerWallet,
        blockNumber: blk,
        eventIndex: evIdx,
      });
    }
  }

  const deepSites: NormalizedDeepSite[] = deepSiteRows
    .map((row) => {
      const v = row.value;
      const entityHex = normalizeHexId(v.entity_id);
      const siteNum = Number(parseBigIntSafe(v.entity_id));
      const rawRing = Number(parseBigIntSafe(v.ring));
      const ringNum = rawRing + 1;
      const kindCode = Number(parseBigIntSafe(v.kind));

      // Read live guard slot capacity directly from Structure.base.troop_max_guard_count
      // (expanded to 4 across all Deep sites in Release 41 / 0x29).
      const isHeart = kindCode === 0 && rawRing === 0;
      const maxGuardSlots = structureMaxGuardsByHex.get(entityHex) ?? 4;

      const siteAspect = Number(parseBigIntSafe(v.aspect)) as AspectId;
      const hasControllingAspect = siteAspect >= 1 && siteAspect <= 4;
      const siteGuards = (activeGuardsBySite.get(siteNum) ?? []).sort(
        (a, b) => a.slot - b.slot
      );

      const controllingAspect = hasControllingAspect ? siteAspect : null;
      const guards: DeepGuardSquad[] = hasControllingAspect
        ? siteGuards.map((g) => {
            const transferOwner = guardOwnerBySiteSlot.get(`${siteNum}:${g.slot}`);
            const candidateRealm = transferOwner
              ? realmByOwnerWallet.get(transferOwner.ownerWallet)
              : undefined;
            const matchedRealm =
              candidateRealm && candidateRealm.aspectId === siteAspect
                ? candidateRealm
                : undefined;

            return {
              explorerId: `${entityHex}-slot-${g.slot}`,
              slot: g.slot,
              realmEntityId: matchedRealm?.entityId ?? '0x0',
              realmId: matchedRealm?.realmId ?? 0,
              ownerWallet: matchedRealm?.owner ?? '0x0',
              aspectId: siteAspect,
              category: g.category,
              tier: g.tier,
              troops: g.troops,
              oathsMask: g.oathsMask,
              oaths: decodeArmyOaths(g.oathsMask).oaths,
              antidoteTier: g.antidoteRank,
              antidoteExpiresAt: g.antidoteExpiresAt,
              damageBoostPct: g.damageBoostPct,
              damageBoostEndAt: g.damageBoostEndAt,
              defenseBoostPct: g.defenseBoostPct,
              defenseBoostEndAt: g.defenseBoostEndAt,
              staminaBoostPct: g.staminaBoostPct,
              staminaBoostSecondsLeft: g.staminaBoostSecondsLeft,
              exploreBoostPct: g.exploreBoostPct,
              exploreBoostEndAt: g.exploreBoostEndAt,
            };
          })
        : [];

      const beastGuards: BeastGuardInfo[] = !hasControllingAspect
        ? siteGuards.map((g) => ({
            slot: g.slot,
            combatMark: g.category === 'Archer' ? 'Ranged' : 'Melee',
            troops: g.troops,
          }))
        : [];

      const isBeastGuarded = !hasControllingAspect && beastGuards.length > 0;
      const isUnoccupied = !hasControllingAspect && beastGuards.length === 0;
      const guardTroops = siteGuards.reduce((sum, g) => sum + g.troops, 0);

      return {
        entityId: entityHex,
        siteNumber: siteNum,
        ring: ringNum,
        isHeart,
        maxGuardSlots,
        kindCode,
        kindName: DEEP_KIND_MAP[kindCode] ?? 'Hyperstructure Archive',
        controllingAspect,
        guardTroops,
        guardSlotsUsed: guards.length,
        guards,
        beastGuards,
        isBeastGuarded,
        isUnoccupied,
      };
    })
    .sort((a, b) => a.siteNumber - b.siteNumber);

  const deepSiteLookup = new Map<string, NormalizedDeepSite>();
  for (const site of deepSites) {
    deepSiteLookup.set(site.entityId, site);

    // Include garrisoned player Deep site Guard squads in `armies` so Deep & Aspect
    // deployed strength, troop composition, and Deep Armies lists reflect full standing forces
    // (in Release 38, garrisoned troops move out of ExplorerTroops into Guard rows).
    if (site.controllingAspect !== null && site.guards.length > 0) {
      for (const g of site.guards) {
        armies.push({
          explorerId: g.explorerId,
          realmEntityId: g.realmEntityId,
          realmId: g.realmId,
          ownerWallet: g.ownerWallet,
          aspectId: g.aspectId,
          category: g.category,
          tier: g.tier,
          troops: g.troops,
          inDeep: true,
          inEthereal: false,
          guardingSiteNumber: site.siteNumber,
          guardSlot: g.slot,
          battleCooldownEnd: 0,
          oathsMask: g.oathsMask,
          oaths: g.oaths,
          antidoteTier: g.antidoteTier,
          antidoteExpiresAt: g.antidoteExpiresAt,
          hasDamageBoost: g.damageBoostPct > 0,
          hasDefenseBoost: g.defenseBoostPct > 0,
          hasStaminaBoost: g.staminaBoostPct > 0,
          damageBoostPct: g.damageBoostPct,
          damageBoostEndAt: g.damageBoostEndAt,
          defenseBoostPct: g.defenseBoostPct,
          defenseBoostEndAt: g.defenseBoostEndAt,
          staminaBoostPct: g.staminaBoostPct,
          staminaBoostSecondsLeft: g.staminaBoostSecondsLeft,
          exploreBoostPct: g.exploreBoostPct,
          exploreBoostEndAt: g.exploreBoostEndAt,
        });
      }
    }
  }

  // DeepDay multi-day expansion & Aspect activity tracker
  const deepSiteExpansions = (modelMap.get('DeepDay') ?? [])
    .map((row) => {
      const v = row.value ?? {};
      const day = Number(parseBigIntSafe(v.day));
      const sizeCode = Number(parseBigIntSafe(v.size));
      const siteCount = sizeCode === 3 ? 43 : sizeCode === 2 ? 25 : 13;
      const points = Array.isArray(v.points)
        ? v.points.map((p: string | number) => Number(parseBigIntSafe(p)))
        : [0, 0, 0, 0];
      return { day, size: siteCount, points };
    })
    .sort((a, b) => a.day - b.day);

  let worldBaneKind = 0;
  for (const row of modelMap.get('WorldBane') ?? []) {
    if (Number(parseBigIntSafe(row.value.day)) === activeDayIndex) {
      worldBaneKind = Number(parseBigIntSafe(row.value.kind));
    }
  }

  const teamBaneAspects: AspectId[] = [];
  for (const row of modelMap.get('TeamBane') ?? []) {
    const d = Number(parseBigIntSafe(row.value.day));
    const asp = Number(parseBigIntSafe(row.value.aspect)) as AspectId;
    if (d === activeDayIndex && asp >= 1 && asp <= 4) {
      teamBaneAspects.push(asp);
    }
  }

  const priorDayActivity: Record<AspectId, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const targetDay = Math.max(0, activeDayIndex - 1);
  const byDayMap = new Map<number, Record<AspectId, number>>();

  for (const row of modelMap.get('AspectActivity') ?? []) {
    const d = Number(parseBigIntSafe(row.value.day));
    const asp = Number(parseBigIntSafe(row.value.aspect)) as AspectId;
    const active = Number(parseBigIntSafe(row.value.active));
    if (asp >= 1 && asp <= 4) {
      if (d === targetDay) priorDayActivity[asp] = active;
      const dayRec = byDayMap.get(d) ?? { 1: 0, 2: 0, 3: 0, 4: 0 };
      dayRec[asp] = active;
      byDayMap.set(d, dayRec);
    }
  }

  const dailyActivity = Array.from(byDayMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([day, byAspect]) => ({ day, byAspect }));

  const altarBars: Record<AspectId, number> = {
    1: Number(game.aspect_race.altars?.['1'] ?? 0),
    2: Number(game.aspect_race.altars?.['2'] ?? 0),
    3: Number(game.aspect_race.altars?.['3'] ?? 0),
    4: Number(game.aspect_race.altars?.['4'] ?? 0),
  };
  for (const row of modelMap.get('AltarBar') ?? []) {
    const asp = Number(parseBigIntSafe(row.value.aspect)) as AspectId;
    if (asp >= 1 && asp <= 4) {
      const charge = Number(
        parseBigIntSafe(
          row.value.charge ??
            row.value.points ??
            row.value.bar ??
            row.value.value ??
            row.value.amount
        )
      );
      if (charge > altarBars[asp]) {
        altarBars[asp] = charge;
      }
    }
  }

  const recentEvents: NormalizedHistoryEvent[] = rawHistoryItems
    .slice(0, 120)
    .map((item) => parseHistoryItem(item, { realmLookup, deepSiteLookup, armyLookup }))
    .filter((ev): ev is NormalizedHistoryEvent => ev !== null);

  return {
    confirmedBlock: snapshotRes.confirmed_block || dir.confirmed_block,
    game,
    realms,
    armies,
    deepSites,
    deepRealmsCount: deepRealmIds.size,
    deepSiteExpansions,
    recentEvents,
    worldBaneKind,
    teamBaneAspects,
    priorDayActivity,
    dailyActivity,
    altarBars,
    fetchedAt: Date.now(),
  };
}

export {
  fetchAspectMemberQuests,
  fetchLiveFrontierData,
  fetchPlayerHistory,
  fetchPlayerState,
  fetchRealmEconomy,
  subscribeToHeraldUpdates,
  type LivePlayerState,
  type PlayerHistoryResult,
  type RealmEconomySnapshot,
};