import type { AspectId } from './frontier';

export interface RecapGameMeta {
  gameId: number;
  name: string;
  seasonNumber: number;
  status: string;
  dayIndex: number;
  startAt: number;
  endAt: number;
  finishHeight: number;
  winnerAspects: AspectId[];
  isFinished: boolean;
  headBlock: number;
  eventsIndexed: number;
  totalPlayers: number;
  totalSeals: number;
  pveHourlyExact?: boolean;
}

export interface RecapAspectSummary {
  aspectId: AspectId;
  height: number;
  lordsPool?: number;
  glory: number;
  realms: number;
  tiers: [number, number, number, number];
  seals: number;
  explores: number;
  pveBattles: number;
  pvpBattles: number;
  pvpWins: number;
  pveKilled: number;
  pvpKilled: number;
  troopsLost: number;
  troopsRecruited: number;
  deepGuardTroops: number;
  questsCompleted: number;
  questLabor: number;
  questEssence: number;
  heartHours: number;
  teamBanesDealt: number;
  teamBanesReceived: number;
}

export interface RecapDailyReset {
  day: number;
  resetAt: number;
  blockNumber: number;
  worldBaneKind: number;
  deepSize: number;
  gatePoints: number[];
  activeByAspect: Record<string, number>;
  questsCompletedByAspect: Record<string, number>;
  laborByAspect: Record<string, number>;
  essenceByAspect: Record<string, number>;
}

export interface RecapTeamBane {
  day: number;
  issuedDay: number;
  targetAspect: AspectId;
  sourceAspect: AspectId;
  quest: number;
}

export interface RecapHourlyPoint {
  t: number;
  day: number;
  heights: Record<string, number>;
  deepSites: Record<string, number>;
  deepArchives: Record<string, number>;
  heartAspect: number;
  altars: Record<string, number>;
  realmsCum: Record<string, number>;
  tiersCum: [number, number, number, number];
  depthsCum?: [number, number, number, number];
  pveBattles: number;
  pvpBattles: number;
  troopsSlainPve: number;
  troopsSlainPvp: number;
  pveBeastsSlain?: number;
  pvePlayerLost?: number;
  pvpPlayerSlain?: number;
  troopsRecruited: {
    Knight: number;
    Archer: number;
    Scout: number;
    total: number;
  };
  explores: number;
}

export type RecapAwardKey =
  | 'grandExplorer'
  | 'beastSlayer'
  | 'deepWarlord'
  | 'bloodiestCommander'
  | 'deepSentinel'
  | 'relicHunter'
  | 'shrineSeeker'
  | 'masterArchitect'
  | 'grandScholar'
  | 'fragmentTycoon'
  | 'speedrunner'
  | 'gloryLegend';

export interface RecapAwardEntry {
  wallet: string;
  realmId: number;
  aspectId: AspectId;
  value: number;
  secondary: string;
}

export interface RecapBiggestBattle {
  block: number;
  ts: number;
  isDeep: boolean;
  isPvp: boolean;
  attWallet: string;
  attRealmId: number;
  attAspect: AspectId | 0;
  dfnWallet: string;
  dfnRealmId: number;
  dfnAspect: AspectId | 0;
  attCat: string;
  dfnCat: string;
  attBefore: number;
  attAfter: number;
  dfnBefore: number;
  dfnAfter: number;
  casualties: number;
  winner: 'attacker' | 'defender' | 'draw';
}

export interface RecapPlayerRow {
  entityId: string;
  realmId: number;
  wallet: string;
  aspectId: AspectId;
  level: number;
  createdAt: number;
  hasSeal: boolean;
  hasWonder: boolean;
  deepestDepth: number;
  glory: number;
  aspectRank: number | null;
  heightAdded?: number;
  lordsPrize?: number;
  fragments: number;
  explores: number;
  uniqueCoords: number;
  emptyReveals: number;
  pveBattles: number;
  pveWins: number;
  pveKilled: number;
  pvpBattles: number;
  pvpWins: number;
  pvpKilled: number;
  troopsLost: number;
  troopsRecruited: number;
  deepGuardTransfers: number;
  deepGuardTroops: number;
  relicsCollected: number;
  relicMaxRank: number;
  sitesUsed: number;
  sitePayouts: number;
  siteClears?: {
    camp: number;
    rift: number;
    ruin: number;
    beasts: number;
  };
  buildingsCount: number;
  buildingsBuilt: number;
  buildingLaborSpent: number;
  researchRanks: number;
  deepPath: number;
  maxResearchAt?: number | null;
  questsCompleted: number;
  questLabor: number;
  questEssence: number;
  cityAt: number | null;
  kingdomAt: number | null;
  empireAt: number | null;
}

export interface RecapDailyDeepReward {
  day: number;
  heightGained: Record<string, number>;
  baneChargeGained: Record<string, number>;
  deepGloryGained: Record<string, number>;
  altarResets: Record<string, number>;
  archiveHours: Record<string, number>;
  altarHours: Record<string, number>;
  resourceHours: Record<string, number>;
}

export interface RecapOathUnitStats {
  totalArmies: number;
  byBit: Record<string, number>;
}

export interface RecapResearchTrack {
  key: string;
  label: string;
  group: 'economy' | 'military';
  maxRank: number;
  unlockedCount: number;
  maxedCount: number;
  avgRank: number;
  rankCounts: number[];
}

export interface RecapResearchAdoption {
  totalRealms: number;
  tracks: RecapResearchTrack[];
}

export interface RecapDailyRetentionPoint {
  day: number;
  newRealms: number;
  newActive: number;
  returningActive: number;
  activeTotal: number;
}

export interface RecapRetentionCohort {
  key: string;
  label: string;
  startDay: number;
  endDay: number;
  size: number;
  activeByDay: Record<string, number>;
}

export interface RecapRetentionAnalytics {
  totalRealms: number;
  activeRealmsCount: number;
  avgActiveDays: number;
  activeDaysCounts: number[];
  daily: RecapDailyRetentionPoint[];
  cohorts: RecapRetentionCohort[];
}

export interface SeasonRecapData {
  schemaVersion: number;
  generatedAt: number;
  game: RecapGameMeta;
  aspects: RecapAspectSummary[];
  dailyResets: RecapDailyReset[];
  dailyDeepRewards?: RecapDailyDeepReward[];
  teamBanes: RecapTeamBane[];
  hourlySeries: RecapHourlyPoint[];
  oathMeta?: Record<'Knight' | 'Archer' | 'Scout', RecapOathUnitStats>;
  researchAdoption?: RecapResearchAdoption;
  retention?: RecapRetentionAnalytics;
  awards: Record<RecapAwardKey, RecapAwardEntry[]>;
  biggestBattles: RecapBiggestBattle[];
  players: RecapPlayerRow[];
}

let recapPromise: Promise<SeasonRecapData> | null = null;

/**
 * Fetches pre-indexed Season 1 archive JSON lazily when the Recap tab opens.
 */
export function fetchSeasonRecapData(forceRefresh = false): Promise<SeasonRecapData> {
  if (!forceRefresh && recapPromise) return recapPromise;

  recapPromise = (async () => {
    const res = await fetch('/data/season1-recap.json?v=s1-final-3', {
      cache: 'no-cache',
    });
    if (!res.ok) {
      throw new Error(`Failed to load Season 1 archive (HTTP ${res.status}).`);
    }
    return (await res.json()) as SeasonRecapData;
  })().catch((err) => {
    recapPromise = null;
    throw err;
  });

  return recapPromise;
}
