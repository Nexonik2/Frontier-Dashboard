export type AspectId = 1 | 2 | 3 | 4;

export type TabKey =
  | 'season-overview'
  | 'aspect-overview'
  | 'deep-radar'
  | 'battle-simulator'
  | 'season-recap';

export interface AspectMeta {
  id: AspectId;
  name: 'Prowess' | 'Luminary' | 'Havoc' | 'Insight';
  color: string;
  badgeBg: string;
  badgeText: string;
  border: string;
  barFill: string;
}

export interface ArmyOathInfo {
  bit: number;
  name: string;
  aspectName: 'Prowess' | 'Luminary' | 'Havoc' | 'Insight';
  effect: string;
}

export interface GameSummary {
  game_id: number;
  name: string;
  mode: string;
  status: string;
  day_index: number;
  day_ends_at: number;
  next_day_length: number;
  player_count: number;
  settled_realms_count: number;
  settled_villages_count: number;
  quest_bonus_percent: number;
  aspect_members: Record<string, number>;
  aspect_race: {
    finish_height: number;
    season_days: number;
    heights: Record<string, number>;
    triumph_percents: Record<string, number>;
    winner?: number | string | Array<number | string> | null;
    altars?: Record<string, number>;
    altar_threshold?: number;
  };
  clock: {
    start_settling_at: number;
    start_main_at: number;
    end_at: number;
    scheduled_end_at: number;
  };
}

export interface NormalizedRealm {
  entityId: string;
  realmId: number;
  owner: string;
  aspectId: AspectId;
  level: number;
  tierName: 'Settlement' | 'City' | 'Kingdom' | 'Empire';
  maxArmies: number;
  orderId: number;
  orderName: string;
  hasWonder: boolean;
  deepestDepth: number;
  glory: number;
  aspectRank: number | null;
  lastActiveAt: number | null;
  hasAncientSeal: boolean;
  hasQuestBoost: boolean;
  questProgress: number;
  questCompletedLevel: number;
  questLaborGranted: number;
  questEssenceGranted: number;
}

export interface NormalizedArmy {
  explorerId: string;
  realmEntityId: string;
  realmId: number;
  ownerWallet: string;
  aspectId: AspectId;
  category: 'Knight' | 'Archer' | 'Scout' | string;
  tier: string;
  troops: number;
  inDeep: boolean;
  inEthereal: boolean;
  guardingSiteNumber: number | null;
  guardSlot: number | null; // 1-based slot (1..4) when guarding a Deep site
  battleCooldownEnd: number;
  oathsMask: number;
  oaths: ArmyOathInfo[];
  antidoteTier?: number; // 0 when unequipped; saves 10 * tier troops/tick in The Deep
  antidoteExpiresAt?: number;
  hasDamageBoost: boolean;
  hasDefenseBoost: boolean;
  hasStaminaBoost: boolean;
  damageBoostPct: number;
  damageBoostEndAt?: number;
  defenseBoostPct: number;
  defenseBoostEndAt?: number;
  staminaBoostPct: number;
  staminaBoostSecondsLeft?: number;
  exploreBoostPct: number;
  exploreBoostEndAt?: number;
}

export interface DeepGuardSquad {
  explorerId: string;
  slot: number; // 1-based slot (1..4)
  realmEntityId: string;
  realmId: number;
  ownerWallet: string;
  aspectId: AspectId;
  category: string;
  tier: string;
  troops: number;
  oathsMask: number;
  oaths: ArmyOathInfo[];
  antidoteTier?: number;
  antidoteExpiresAt?: number;
  damageBoostPct: number;
  damageBoostEndAt?: number;
  defenseBoostPct: number;
  defenseBoostEndAt?: number;
  staminaBoostPct: number;
  staminaBoostSecondsLeft?: number;
  exploreBoostPct: number;
  exploreBoostEndAt?: number;
}

export interface BeastGuardInfo {
  slot: number;
  combatMark: 'Melee' | 'Ranged';
  troops: number;
}

export interface NormalizedDeepSite {
  entityId: string;
  siteNumber: number;
  ring: number;
  isHeart?: boolean; // True for the central Archive (+2 Height & +2 Glory/tick)
  maxGuardSlots?: number; // 4 for Archives & Bane Altars; 1 solo slot for Cores & Mines
  kindCode: number;
  kindName: 'Hyperstructure Archive' | 'Bane Altar' | 'Essence Core' | 'Ethereal Mine';
  controllingAspect: AspectId | null;
  guardTroops: number;
  guardSlotsUsed: number;
  guards: DeepGuardSquad[];
  beastGuards: BeastGuardInfo[];
  isBeastGuarded: boolean;
  isUnoccupied: boolean;
}

export interface NormalizedHistoryEvent {
  id: string;
  blockNumber: number;
  timestamp: number;
  type: string;
  ownerWallet: string;
  realmEntityId?: string;
  summary: string;
  coord?: { x: number; y: number; alt: boolean };
}

export interface FrontierDashboardData {
  confirmedBlock: number;
  game: GameSummary;
  realms: NormalizedRealm[];
  armies: NormalizedArmy[];
  deepSites: NormalizedDeepSite[];
  deepRealmsCount: number;
  deepSiteExpansions: Array<{ day: number; size: number; points: number[] }>;
  recentEvents: NormalizedHistoryEvent[];
  worldBaneKind: number;
  teamBaneAspects: AspectId[];
  priorDayActivity: Record<AspectId, number>;
  dailyActivity: Array<{ day: number; byAspect: Record<AspectId, number> }>;
  altarBars: Record<AspectId, number>;
  fetchedAt: number;
}