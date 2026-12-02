import type { ArmyOathInfo, AspectId, AspectMeta } from '../types/frontier';

export const SCALE_1E9 = 1_000_000_000n;

// Release 38 (Season 1) canonical constants
export const VITRIOL_OATH_BIT = 13; // 0x2000 — saves 50 troops/tick in The Deep (200 -> 150/tick)
export const DEEP_BASE_BLEED_PER_TICK = 200;
export const VITRIOL_BLEED_SAVED_PER_TICK = 50;
export const ANTIDOTE_BLEED_SAVED_PER_TIER = 10;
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
    color: '#f59e0b',
    badgeBg: 'bg-amber-500/15',
    badgeText: 'text-amber-300',
    border: 'border-amber-500/40',
    barFill: 'bg-amber-500',
  },
  2: {
    id: 2,
    name: 'Luminary',
    color: '#38bdf8',
    badgeBg: 'bg-sky-500/15',
    badgeText: 'text-sky-300',
    border: 'border-sky-500/40',
    barFill: 'bg-sky-500',
  },
  3: {
    id: 3,
    name: 'Havoc',
    color: '#f43f5e',
    badgeBg: 'bg-rose-500/15',
    badgeText: 'text-rose-300',
    border: 'border-rose-500/40',
    barFill: 'bg-rose-500',
  },
  4: {
    id: 4,
    name: 'Insight',
    color: '#a855f7',
    badgeBg: 'bg-purple-500/15',
    badgeText: 'text-purple-300',
    border: 'border-purple-500/40',
    barFill: 'bg-purple-500',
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