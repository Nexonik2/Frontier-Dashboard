import type {
  AspectId,
  DeepGuardSquad,
  FrontierDashboardData,
  GameSummary,
  NormalizedArmy,
  NormalizedDeepSite,
  NormalizedHistoryEvent,
  NormalizedRealm,
} from '../types/frontier';
import {
  decodeArmyOaths,
  normalizeHexId,
  ORDERS,
  parseBigIntSafe,
  parseScaled1e9,
  REALM_TIERS,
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
  type LivePlayerState,
} from './playerApi';

const DEEP_KIND_MAP: Record<number, NormalizedDeepSite['kindName']> = {
  0: 'Hyperstructure Archive',
  1: 'Essence Core',
  2: 'Ethereal Mine',
  3: 'Bane Altar',
};

async function fetchMultiPageHistory(
  gameId: number,
  forceRefresh: boolean
): Promise<RawHistoryItem[]> {
  const allItems: RawHistoryItem[] = [];
  const PAGE_SIZE = 500;
  const MAX_PAGES = 3;

  for (let page = 0; page < MAX_PAGES; page++) {
    const offset = page * PAGE_SIZE;
    const res = await fetchCachedJson<{ total?: number; items?: RawHistoryItem[] }>(
      `${HERALD_BASE}/games/${gameId}/history?limit=${PAGE_SIZE}&offset=${offset}`,
      forceRefresh
    );
    const items = res.items ?? [];
    allItems.push(...items);

    if (items.length < PAGE_SIZE) break;
    if (typeof res.total === 'number' && offset + items.length >= res.total) break;
  }

  return allItems;
}

async function fetchAllRealmCreations(
  gameId: number,
  forceRefresh: boolean
): Promise<RawHistoryItem[]> {
  const allItems: RawHistoryItem[] = [];
  const PAGE_SIZE = 500;

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const res = await fetchCachedJson<{ total?: number; items?: RawHistoryItem[] }>(
      `${HERALD_BASE}/games/${gameId}/history?model=StoryEvent&story=RealmCreatedStory&limit=${PAGE_SIZE}&offset=${offset}`,
      forceRefresh
    );
    const items = res.items ?? [];
    allItems.push(...items);

    if (items.length < PAGE_SIZE) break;
    if (typeof res.total === 'number' && offset + items.length >= res.total) break;
  }

  return allItems;
}

async function fetchLiveFrontierData(forceRefresh = false): Promise<FrontierDashboardData> {
  const dir = await fetchCachedJson<{
    confirmed_block: number;
    games: GameSummary[];
  }>(`${HERALD_BASE}/games`, forceRefresh);

  const game =
    dir.games.find((g) => /^frontier-\d+$/.test(g.name)) ??
    dir.games.find((g) => g.status === 'Live') ??
    dir.games[0];

  if (!game) {
    throw new Error('No active Realms: Frontier game found on shard.');
  }

  const gid = game.game_id;
  const modelsParam = [
    'Structure',
    'HomeAspect',
    'DeepSite',
    'DeepGuard',
    'DeepArmy',
    'DeepTick',
    'ExplorerTroops',
    'ArmySlot',
    'ArmyProgress',
    'ArmyDay',
    'WorldBane',
    'TeamBane',
    'AspectActivity',
    'AltarBar',
  ].join(',');

  const [snapshotRes, rawHistoryItems, realmCreatedItems] = await Promise.all([
    fetchCachedJson<{
      confirmed_block: number;
      models: Array<{ model: string; rows: Array<{ key: string; value: Record<string, any> }> }>;
    }>(`${HERALD_BASE}/games/${gid}/snapshot?models=${modelsParam}`, forceRefresh),
    fetchMultiPageHistory(gid, forceRefresh),
    fetchAllRealmCreations(gid, forceRefresh),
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

  // Merge timestamps from recent shard history + all RealmCreatedStory events
  const lastActiveByWallet = new Map<string, number>();
  const recordWalletActivity = (walletRaw: unknown, tsRaw: unknown) => {
    const wallet = typeof walletRaw === 'string' ? walletRaw.toLowerCase() : '';
    const safeTsRaw =
      typeof tsRaw === 'string' || typeof tsRaw === 'number' ? tsRaw : undefined;
    const ts = Number(parseBigIntSafe(safeTsRaw));
    if (wallet && wallet !== '0x0' && ts > 0) {
      const prev = lastActiveByWallet.get(wallet) ?? 0;
      if (ts > prev) lastActiveByWallet.set(wallet, ts);
    }
  };

  for (const item of rawHistoryItems) {
    const v = item.value ?? {};
    recordWalletActivity(v.owner, v.timestamp);
  }

  for (const item of realmCreatedItems) {
    const v = item.value ?? {};
    recordWalletActivity(v.owner, v.timestamp);
  }

  const aspectByRealmHex = new Map<string, AspectId>();
  for (const row of modelMap.get('HomeAspect') ?? []) {
    const homeHex = normalizeHexId(row.value.home);
    const aspectNum = Number(parseBigIntSafe(row.value.aspect)) as AspectId;
    if (aspectNum >= 1 && aspectNum <= 4) {
      aspectByRealmHex.set(homeHex, aspectNum);
    }
  }

  const realmLookup = new Map<string, NormalizedRealm>();
  const realms: NormalizedRealm[] = [];

  for (const row of modelMap.get('Structure') ?? []) {
    const v = row.value;
    if (v?.base?.category !== '0x1') continue;

    const entityHex = normalizeHexId(v.entity_id);
    const level = Number(parseBigIntSafe(v.base?.level));
    const tierInfo = REALM_TIERS[level] ?? REALM_TIERS[0];
    const orderId = Number(parseBigIntSafe(v.metadata?.order));
    const realmId = Number(parseBigIntSafe(v.metadata?.realm_id));
    const memberInfo = memberByRealmHex.get(entityHex);
    const aspectId = aspectByRealmHex.get(entityHex) ?? 1;
    const ownerWallet = (v.owner || memberInfo?.owner || '0x0').toLowerCase();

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
      lastActiveAt: lastActiveByWallet.get(ownerWallet) ?? null,
    };

    realms.push(realmObj);
    realmLookup.set(entityHex, realmObj);
  }

  // Merge ArmySlot stamina settlement timestamps onto parent Realms
  for (const row of modelMap.get('ArmySlot') ?? []) {
    const v = row.value ?? {};
    const realmHex = normalizeHexId(v.structure_id);
    const realmObj = realmLookup.get(realmHex);
    const settledAt = Number(parseBigIntSafe(v.stamina?.settled_at));
    if (realmObj && settledAt > 0) {
      if (!realmObj.lastActiveAt || settledAt > realmObj.lastActiveAt) {
        realmObj.lastActiveAt = settledAt;
      }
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

  // Map DeepGuard rows by explorer_id and by site_id
  const guardAssignmentByExplorer = new Map<string, { siteNumber: number; slot: number }>();
  const guardExplorersBySite = new Map<
    number,
    Array<{ explorerHex: string; slot: number }>
  >();

  for (const row of modelMap.get('DeepGuard') ?? []) {
    const v = row.value;
    const expHex = normalizeHexId(v.explorer_id);
    const siteNum = Number(parseBigIntSafe(v.site_id));
    const slotNum = Number(parseBigIntSafe(v.slot)) + 1;

    guardAssignmentByExplorer.set(expHex, { siteNumber: siteNum, slot: slotNum });
    const list = guardExplorersBySite.get(siteNum) ?? [];
    list.push({ explorerHex: expHex, slot: slotNum });
    guardExplorersBySite.set(siteNum, list);
  }

  // Track all explorers on The Deep layer + their last settled attrition tick
  const deepLastTickByExplorer = new Map<string, bigint>();
  for (const expHex of guardAssignmentByExplorer.keys()) {
    deepLastTickByExplorer.set(expHex, paidTick);
  }
  for (const row of modelMap.get('DeepArmy') ?? []) {
    const idRaw = row.value.explorer_id ?? row.value.army_id ?? row.value.entity_id;
    if (idRaw) {
      const expHex = normalizeHexId(idRaw);
      const lastTick = parseBigIntSafe(row.value.last_tick);
      deepLastTickByExplorer.set(expHex, lastTick);
    }
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const armies: NormalizedArmy[] = [];
  const armyByExplorerHex = new Map<string, NormalizedArmy>();
  const armyLookup = new Map<string, { tier: string; category: string }>();
  const deepRealmIds = new Set<string>();

  for (const row of modelMap.get('ExplorerTroops') ?? []) {
    const v = row.value;
    const explorerHex = normalizeHexId(v.explorer_id);

    // Filter out expired armies from prior Game Days
    const recordedDay = armyDayByExplorer.get(explorerHex);
    if (recordedDay !== undefined && recordedDay !== game.day_index) {
      continue;
    }

    const realmHex = normalizeHexId(v.owner);
    const parentRealm = realmLookup.get(realmHex);
    const boosts = v.troops?.boosts ?? {};
    const category = normalizeTroopCategory(v.troops?.category);
    const tier = v.troops?.tier ?? 'T1';
    const guardInfo = guardAssignmentByExplorer.get(explorerHex);
    const decodedOaths = oathsByExplorer.get(explorerHex) ?? { mask: 0, oaths: [] };
    const hasVitriol = (decodedOaths.mask & (1 << VITRIOL_OATH_BIT)) !== 0;

    const rawTroops = parseScaled1e9(v.troops?.count);
    const lastTick = deepLastTickByExplorer.get(explorerHex);
    const inDeep = lastTick !== undefined;

    // Subtract unsettled 2-minute Deep poison ticks for roaming Deep armies
    let effectiveTroops = rawTroops;
    if (inDeep && !guardInfo && lastTick !== undefined && paidTick > lastTick) {
      const unsettledTicks = Number(paidTick - lastTick);
      const drainPerTick = hasVitriol ? 100 : 200;
      effectiveTroops = Math.max(0, Number((rawTroops - unsettledTicks * drainPerTick).toFixed(2)));
    }

    // Skip zeroed/dead armies
    if (effectiveTroops <= 0) {
      continue;
    }

    if (inDeep && realmHex !== '0x0') {
      deepRealmIds.add(realmHex);
    }

    const damageBoostPct =
      Number(parseBigIntSafe(boosts.incr_damage_dealt_end_at)) > nowSec
        ? Number(parseBigIntSafe(boosts.incr_damage_dealt_percent_num))
        : 0;
    const defenseBoostPct =
      Number(parseBigIntSafe(boosts.decr_damage_gotten_end_at)) > nowSec
        ? Number(parseBigIntSafe(boosts.decr_damage_gotten_percent_num))
        : 0;
    const staminaBoostPct =
      Number(parseBigIntSafe(boosts.incr_stamina_regen_seconds_left)) > 0
        ? Number(parseBigIntSafe(boosts.incr_stamina_regen_percent_num))
        : 0;
    const exploreBoostPct =
      Number(parseBigIntSafe(boosts.incr_explore_reward_end_at)) > nowSec
        ? Number(parseBigIntSafe(boosts.incr_explore_reward_percent_num))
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
      guardingSiteNumber: guardInfo?.siteNumber ?? null,
      guardSlot: guardInfo?.slot ?? null,
      battleCooldownEnd: Number(parseBigIntSafe(v.troops?.battle_cooldown_end)),
      oathsMask: decodedOaths.mask,
      oaths: decodedOaths.oaths,
      hasDamageBoost: damageBoostPct > 0,
      hasDefenseBoost: defenseBoostPct > 0,
      hasStaminaBoost: staminaBoostPct > 0,
      damageBoostPct,
      defenseBoostPct,
      staminaBoostPct,
      exploreBoostPct,
    };

    armies.push(armyObj);
    armyByExplorerHex.set(explorerHex, armyObj);
    armyLookup.set(explorerHex, { tier, category });
  }

  const deepSites: NormalizedDeepSite[] = (modelMap.get('DeepSite') ?? [])
    .map((row) => {
      const v = row.value;
      const entityHex = normalizeHexId(v.entity_id);
      const siteNum = Number(parseBigIntSafe(v.entity_id));
      const ringNum = (Number(parseBigIntSafe(v.ring)) + 1) as 1 | 2 | 3 | 4;
      const kindCode = Number(parseBigIntSafe(v.kind));

      const rawGuards = guardExplorersBySite.get(siteNum) ?? [];
      const guards: DeepGuardSquad[] = rawGuards
        .map((g) => {
          const army = armyByExplorerHex.get(g.explorerHex);
          return {
            explorerId: g.explorerHex,
            slot: g.slot,
            realmEntityId: army?.realmEntityId ?? '0x0',
            realmId: army?.realmId ?? 0,
            ownerWallet: army?.ownerWallet ?? '0x0',
            aspectId: army?.aspectId ?? 1,
            category: army?.category ?? 'Knight',
            tier: army?.tier ?? 'T1',
            troops: army?.troops ?? 0,
            oathsMask: army?.oathsMask ?? 0,
            oaths: army?.oaths ?? [],
            damageBoostPct: army?.damageBoostPct ?? 0,
            defenseBoostPct: army?.defenseBoostPct ?? 0,
            staminaBoostPct: army?.staminaBoostPct ?? 0,
            exploreBoostPct: army?.exploreBoostPct ?? 0,
          };
        })
        .sort((a, b) => a.slot - b.slot);

      const isBeastGuarded = guards.length === 0;
      const controllingAspect = !isBeastGuarded ? guards[0].aspectId : null;
      const guardTroops = isBeastGuarded
        ? 10000
        : guards.reduce((sum, g) => sum + g.troops, 0);

      return {
        entityId: entityHex,
        siteNumber: siteNum,
        ring: ringNum,
        kindCode,
        kindName: DEEP_KIND_MAP[kindCode] ?? 'Hyperstructure Archive',
        controllingAspect,
        guardTroops,
        guardSlotsUsed: guards.length,
        guards,
        isBeastGuarded,
      };
    })
    .sort((a, b) => a.siteNumber - b.siteNumber);

  const deepSiteLookup = new Map<string, NormalizedDeepSite>();
  for (const site of deepSites) {
    deepSiteLookup.set(site.entityId, site);
  }

  let worldBaneKind = 0;
  for (const row of modelMap.get('WorldBane') ?? []) {
    if (Number(parseBigIntSafe(row.value.day)) === game.day_index) {
      worldBaneKind = Number(parseBigIntSafe(row.value.kind));
    }
  }

  const teamBaneAspects: AspectId[] = [];
  for (const row of modelMap.get('TeamBane') ?? []) {
    const d = Number(parseBigIntSafe(row.value.day));
    const asp = Number(parseBigIntSafe(row.value.aspect)) as AspectId;
    if (d === game.day_index && asp >= 1 && asp <= 4) {
      teamBaneAspects.push(asp);
    }
  }

  const priorDayActivity: Record<AspectId, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const targetDay = Math.max(0, game.day_index - 1);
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

  const altarBars: Record<AspectId, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const row of modelMap.get('AltarBar') ?? []) {
    const v = row.value ?? {};
    const asp = Number(parseBigIntSafe(v.aspect)) as AspectId;
    if (asp >= 1 && asp <= 4) {
      const explicitVal =
        v.points ??
        v.bar ??
        v.value ??
        v.height ??
        v.amount ??
        v.progress ??
        v.score ??
        v.altar_bar;

      let rawBig = explicitVal !== undefined ? parseBigIntSafe(explicitVal) : 0n;
      if (explicitVal === undefined) {
        for (const [k, fieldVal] of Object.entries(v)) {
          if (k === 'game_id' || k === 'aspect' || k === 'day' || k === 'entity_id') continue;
          if (typeof fieldVal === 'string' || typeof fieldVal === 'number') {
            const parsed = parseBigIntSafe(fieldVal);
            if (parsed > 0n) {
              rawBig = parsed;
              break;
            }
          }
        }
      }

      altarBars[asp] =
        rawBig >= 1_000_000_000n ? parseScaled1e9(rawBig.toString()) : Number(rawBig);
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
  subscribeToHeraldUpdates,
  type LivePlayerState,
  type PlayerHistoryResult,
};