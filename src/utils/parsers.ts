import type {
  ArmyOathInfo,
  AspectId,
  AspectMeta,
  NormalizedRealm,
} from '../types/frontier';

export interface TeamBaneAspectStatus {
  aspectId: AspectId;
  completed: number;
  target: number;
  lifted: boolean;
}

export function getTeamBaneStatusByAspect(
  realms: NormalizedRealm[],
  priorDayActivity: Record<AspectId, number> | undefined,
  teamBaneAspects: AspectId[] | undefined
): Partial<Record<AspectId, TeamBaneAspectStatus>> {
  const result: Partial<Record<AspectId, TeamBaneAspectStatus>> = {};
  if (!teamBaneAspects || teamBaneAspects.length === 0) return result;

  for (const aspectId of teamBaneAspects) {
    const members = realms.filter((r) => r.aspectId === aspectId);
    const priorActive = priorDayActivity?.[aspectId] ?? 0;
    const target = Math.max(1, Math.ceil(priorActive * 0.25));
    let completed = 0;
    for (const m of members) {
      if (
        m.questCompletedLevel > 0 ||
        m.questLaborGranted > 0 ||
        m.questEssenceGranted > 0
      ) {
        completed += 1;
      }
    }
    result[aspectId] = {
      aspectId,
      completed,
      target,
      lifted: members.length > 0 && completed >= target,
    };
  }

  return result;
}

export const SCALE_1E9 = 1_000_000_000n;

// Release 38 (Season 1) canonical constants
export const VITRIOL_OATH_BIT = 13; // 0x2000 — saves 50 troops/tick in The Deep (200 -> 150/tick)
export const DEEP_TICK_SECONDS = 120; // Onchain DeepTick.paid_tick = floor(unix_timestamp / 120)
export const DEEP_BASE_BLEED_PER_TICK = 200;
export const VITRIOL_BLEED_SAVED_PER_TICK = 50;
export const ANTIDOTE_BLEED_SAVED_PER_TIER = 10;

export interface DeepSurvivalInput {
  troops: number;
  oathsMask: number;
  antidoteTier?: number;
  antidoteExpiresAt?: number;
}

export interface DeepSurvivalEstimate {
  totalTicks: number;
  totalSeconds: number;
  hasVitriol: boolean;
  antidoteActive: boolean;
  antidoteTier: number;
  antidoteRemainingSeconds: number;
  protectedTicks: number;
  postAntidoteTicks: number;
  currentDrainPerTick: number;
  postAntidoteDrainPerTick: number;
  rateChanges: boolean;
}

/**
 * Estimates how long an army/guard squad will survive Deep poison attrition
 * across two phases: while an active Antidote relic lasts (reducing bleed by 10 * tier)
 * and after it expires (reverting to 150/tick with Vitriol Oath or 200/tick base).
 */
export function calcDeepSurvival(
  input: DeepSurvivalInput,
  nowSec = Math.floor(Date.now() / 1000)
): DeepSurvivalEstimate {
  const hasVitriol = (input.oathsMask & (1 << VITRIOL_OATH_BIT)) !== 0;
  const postAntidoteDrainPerTick = Math.max(
    0,
    DEEP_BASE_BLEED_PER_TICK - (hasVitriol ? VITRIOL_BLEED_SAVED_PER_TICK : 0)
  );
  const rawTier = Math.max(0, Math.floor(input.antidoteTier ?? 0));
  const expiresAt = input.antidoteExpiresAt ?? 0;
  const nextTickSec = (Math.floor(nowSec / DEEP_TICK_SECONDS) + 1) * DEEP_TICK_SECONDS;

  let antidoteRemainingSeconds = 0;
  let availableProtectedTicks = 0;
  if (rawTier > 0 && expiresAt > nowSec) {
    antidoteRemainingSeconds = expiresAt - nowSec;
    availableProtectedTicks =
      expiresAt > nextTickSec
        ? Math.floor((expiresAt - 1 - nextTickSec) / DEEP_TICK_SECONDS) + 1
        : 0;
  } else if (rawTier > 0 && expiresAt === 0) {
    availableProtectedTicks = Infinity;
  }

  const reducedDrain = Math.max(
    0,
    postAntidoteDrainPerTick - rawTier * ANTIDOTE_BLEED_SAVED_PER_TIER
  );
  const antidoteActive = availableProtectedTicks > 0;
  const currentDrainPerTick = antidoteActive ? reducedDrain : postAntidoteDrainPerTick;

  if (input.troops <= 0) {
    return {
      totalTicks: 0,
      totalSeconds: 0,
      hasVitriol,
      antidoteActive,
      antidoteTier: rawTier,
      antidoteRemainingSeconds,
      protectedTicks: 0,
      postAntidoteTicks: 0,
      currentDrainPerTick,
      postAntidoteDrainPerTick,
      rateChanges: false,
    };
  }

  let protectedTicks = 0;
  let postAntidoteTicks: number;
  let totalTicks: number;
  let rateChanges = false;

  if (antidoteActive) {
    if (reducedDrain === 0) {
      if (availableProtectedTicks === Infinity) {
        protectedTicks = Infinity;
        postAntidoteTicks = 0;
        totalTicks = Infinity;
      } else {
        protectedTicks = availableProtectedTicks;
        postAntidoteTicks =
          postAntidoteDrainPerTick > 0
            ? Math.ceil(input.troops / postAntidoteDrainPerTick)
            : Infinity;
        totalTicks = protectedTicks + postAntidoteTicks;
        rateChanges = postAntidoteDrainPerTick > 0;
      }
    } else {
      const ticksAtReduced = Math.ceil(input.troops / reducedDrain);
      if (ticksAtReduced <= availableProtectedTicks) {
        protectedTicks = ticksAtReduced;
        postAntidoteTicks = 0;
        totalTicks = ticksAtReduced;
      } else {
        protectedTicks = availableProtectedTicks;
        const remainingTroops = input.troops - protectedTicks * reducedDrain;
        postAntidoteTicks =
          postAntidoteDrainPerTick > 0
            ? Math.ceil(remainingTroops / postAntidoteDrainPerTick)
            : Infinity;
        totalTicks = protectedTicks + postAntidoteTicks;
        rateChanges = reducedDrain < postAntidoteDrainPerTick;
      }
    }
  } else {
    postAntidoteTicks =
      postAntidoteDrainPerTick > 0
        ? Math.ceil(input.troops / postAntidoteDrainPerTick)
        : Infinity;
    totalTicks = postAntidoteTicks;
  }

  const totalSeconds = Number.isFinite(totalTicks)
    ? totalTicks * DEEP_TICK_SECONDS
    : Infinity;

  return {
    totalTicks,
    totalSeconds,
    hasVitriol,
    antidoteActive,
    antidoteTier: rawTier,
    antidoteRemainingSeconds,
    protectedTicks,
    postAntidoteTicks,
    currentDrainPerTick,
    postAntidoteDrainPerTick,
    rateChanges,
  };
}

export function formatDeepSurvivalDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds)) return '∞';
  const totalMins = Math.max(0, Math.round(totalSeconds / 60));
  if (totalMins < 60) return `${totalMins}m`;
  if (totalMins < 1440) {
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  const days = Math.floor(totalMins / 1440);
  const hrs = Math.floor((totalMins % 1440) / 60);
  return hrs > 0 ? `${days}d ${hrs}h` : `${days}d`;
}

export function formatDeepDrainRate(est: DeepSurvivalEstimate): string {
  return est.rateChanges
    ? `${est.currentDrainPerTick}→${est.postAntidoteDrainPerTick}/tick`
    : `${est.currentDrainPerTick}/tick`;
}

export function formatDeepSurvivalTooltip(est: DeepSurvivalEstimate): string {
  if (est.rateChanges) {
    return `Survives ~${formatDeepSurvivalDuration(est.totalSeconds)} (${est.totalTicks} ticks): -${est.currentDrainPerTick}/tick for ${est.protectedTicks} ticks (~${formatDeepSurvivalDuration(est.protectedTicks * DEEP_TICK_SECONDS)}) while Antidote T${est.antidoteTier} is active, then -${est.postAntidoteDrainPerTick}/tick for ${est.postAntidoteTicks} ticks (${est.hasVitriol ? 'Vitriol Oath' : 'base Deep poison'})`;
  }
  if (est.antidoteActive && est.protectedTicks > 0) {
    return `Survives ~${formatDeepSurvivalDuration(est.totalSeconds)} (${est.totalTicks} ticks) at -${est.currentDrainPerTick}/tick (Antidote T${est.antidoteTier}${est.hasVitriol ? ' + Vitriol Oath' : ''} outlasts remaining troops)`;
  }
  return `Survives ~${formatDeepSurvivalDuration(est.totalSeconds)} (${est.totalTicks} ticks) at -${est.postAntidoteDrainPerTick}/tick (${est.hasVitriol ? 'Vitriol Oath: -50/tick' : 'base Deep poison'})`;
}

export function getDeepSurvivalColorClass(est: DeepSurvivalEstimate): string {
  if (est.totalSeconds < 30 * 60) return 'text-[#e87a7a]';
  if (est.totalSeconds < 120 * 60) return 'text-[#F3D08A]';
  return 'text-slate-200';
}
export const BANE_BAR_THRESHOLD = 1000;
export const BASE_MAX_STAMINA = 180;
export const LOGISTICS_STAMINA_PER_RANK = 30;
export const MAX_STAMINA_CAP = 330;
export const TITANS_OATH_STAMINA_BONUS = 60; // 390 max stamina with Titans Oath

export const OATH_CATALOG: ArmyOathInfo[] = [
  { bit: 0, name: 'Giants', aspectName: 'Prowess', effect: '-15% battle damage taken' },
  { bit: 1, name: 'Perfection', aspectName: 'Luminary', effect: '+50% site rewards (<15% lost)' },
  { bit: 2, name: 'Rage', aspectName: 'Havoc', effect: '+25% cleared site rewards' },
  { bit: 3, name: 'Fox', aspectName: 'Insight', effect: '20 → 16 reveal stamina' },
  { bit: 4, name: 'Twins', aspectName: 'Insight', effect: "+30% adjacent army's attack" },
  { bit: 5, name: 'Fury', aspectName: 'Havoc', effect: '+15 stamina back on kill' },
  { bit: 6, name: 'Reflection', aspectName: 'Insight', effect: '40% → 80% Well stamina refill' },
  { bit: 7, name: 'Detection', aspectName: 'Insight', effect: '4 empty reveals guarantee a find' },
  { bit: 8, name: 'Skill', aspectName: 'Prowess', effect: '+30% damage below 10 stamina' },
  { bit: 9, name: 'Brilliance', aspectName: 'Luminary', effect: '+25% tile reveal rewards' },
  { bit: 10, name: 'Protection', aspectName: 'Luminary', effect: '-25% damage taken guarding' },
  { bit: 11, name: 'Power', aspectName: 'Prowess', effect: '+20% battle damage dealt' },
  { bit: 12, name: 'Titans', aspectName: 'Prowess', effect: '+60 max & current stamina' },
  { bit: 13, name: 'Vitriol', aspectName: 'Havoc', effect: '200 → 150 Deep poison drain' },
  { bit: 14, name: 'Anger', aspectName: 'Havoc', effect: '30 → 20 attack stamina' },
  { bit: 15, name: 'Enlightenment', aspectName: 'Luminary', effect: '+50% stamina recovery' },
];

/**
 * Normalizes legacy/raw Dojo troop enum strings into Release 38 display names:
 * - "Crossbowman" / "Archer" -> "Archer"
 * - "Paladin" / "Scout" -> "Scout"
 */
export function normalizeTroopCategory(raw: string | undefined): string {
  if (!raw) return 'Knight';
  if (raw === 'Crossbowman' || raw === 'Archer') return 'Archer';
  if (raw === 'Paladin' || raw === 'Scout') return 'Scout';
  return raw;
}

export function decodeArmyOaths(rawOaths: string | number | bigint | null | undefined): {
  mask: number;
  oaths: ArmyOathInfo[];
} {
  const bigMask =
    typeof rawOaths === 'bigint' ? rawOaths : parseBigIntSafe(rawOaths);
  const mask = Number(bigMask & 0xffffn);
  if (mask === 0) {
    return { mask: 0, oaths: [] };
  }

  const oaths: ArmyOathInfo[] = [];
  for (const entry of OATH_CATALOG) {
    if ((mask & (1 << entry.bit)) !== 0) {
      oaths.push(entry);
    }
  }
  return { mask, oaths };
}

export const ASPECT_META: Record<AspectId, AspectMeta> = {
  1: {
    id: 1,
    name: 'Prowess',
    color: '#F5C43D',
    badgeBg: 'bg-[#F5C43D]/12',
    badgeText: 'text-[#F5C43D]',
    border: 'border-[#F5C43D]/35',
    barFill: 'bg-[#F5C43D]',
  },
  2: {
    id: 2,
    name: 'Luminary',
    color: '#F2EFE9',
    badgeBg: 'bg-[#F2EFE9]/10',
    badgeText: 'text-[#F2EFE9]',
    border: 'border-[#A8B0B8]/40',
    barFill: 'bg-[#F2EFE9]',
  },
  3: {
    id: 3,
    name: 'Havoc',
    color: '#E53E3E',
    badgeBg: 'bg-[#E53E3E]/12',
    badgeText: 'text-[#E53E3E]',
    border: 'border-[#E53E3E]/35',
    barFill: 'bg-[#E53E3E]',
  },
  4: {
    id: 4,
    name: 'Insight',
    color: '#A864F5',
    badgeBg: 'bg-[#A864F5]/12',
    badgeText: 'text-[#A864F5]',
    border: 'border-[#A864F5]/35',
    barFill: 'bg-[#A864F5]',
  },
};

export const ORDERS: Record<number, string> = {
  1: 'Power',
  2: 'Giants',
  3: 'Titans',
  4: 'Skill',
  5: 'Perfection',
  6: 'Brilliance',
  7: 'Enlightenment',
  8: 'Protection',
  9: 'Anger',
  10: 'Rage',
  11: 'Fury',
  12: 'Vitriol',
  13: 'the Fox',
  14: 'Detection',
  15: 'Reflection',
  16: 'the Twins',
};

export const REALM_TIERS: Record<
  number,
  { name: 'Settlement' | 'City' | 'Kingdom' | 'Empire'; maxArmies: number }
> = {
  0: { name: 'Settlement', maxArmies: 3 },
  1: { name: 'City', maxArmies: 4 },
  2: { name: 'Kingdom', maxArmies: 5 },
  3: { name: 'Empire', maxArmies: 6 },
};

export function parseBigIntSafe(raw: string | number | null | undefined): bigint {
  if (raw === null || raw === undefined) return 0n;
  if (typeof raw === 'number') return BigInt(Math.trunc(raw));
  const cleaned = raw.trim();
  if (!cleaned) return 0n;
  try {
    return BigInt(cleaned);
  } catch {
    return 0n;
  }
}

/**
 * Normalizes decimal or hex entity IDs into lowercase 0x-prefixed hex
 * so /snapshot hex IDs join cleanly against /members decimal IDs.
 */
export function normalizeHexId(raw: string | number | null | undefined): string {
  const val = parseBigIntSafe(raw);
  return `0x${val.toString(16).toLowerCase()}`;
}

/**
 * Scales 10^9 onchain integers (Glory, troops, resources) into whole human-readable numbers.
 */
export function parseScaled1e9(raw: string | number | null | undefined): number {
  const big = parseBigIntSafe(raw);
  const whole = Number(big / SCALE_1E9);
  const frac = Number(big % SCALE_1E9) / 1e9;
  return Number((whole + frac).toFixed(2));
}

/**
 * Converts signed 32-bit two's complement hex coordinates (e.g., "0xffffe95b") to signed JS integers.
 */
export function parseSignedCoord32(raw: string | number | null | undefined): number {
  const val = parseBigIntSafe(raw);
  return Number(BigInt.asIntN(32, val));
}

export function formatNumber(n: number, decimals = 0): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCountdown(targetUnixSeconds: number, nowUnixSeconds: number): string {
  const diff = Math.max(0, targetUnixSeconds - nowUnixSeconds);
  const hrs = Math.floor(diff / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = Math.floor(diff % 60);
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function shortenAddress(addr: string): string {
  if (!addr || addr.length < 12) return addr || '0x0';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function formatRelativeTime(
  unixSeconds: number | null | undefined,
  nowUnixSeconds = Math.floor(Date.now() / 1000)
): string {
  if (!unixSeconds || unixSeconds <= 0) return 'No recent activity';
  const diff = Math.max(0, nowUnixSeconds - unixSeconds);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function formatFullTimestamp(
  unixSeconds: number | null | undefined,
  nowUnixSeconds = Math.floor(Date.now() / 1000)
): string {
  if (!unixSeconds || unixSeconds <= 0) return '—';
  const formatted = new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(unixSeconds * 1000));
  return `${formatted} (${formatRelativeTime(unixSeconds, nowUnixSeconds)})`;
}