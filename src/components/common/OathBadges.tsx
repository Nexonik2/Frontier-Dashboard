import React from 'react';
import type { ArmyOathInfo } from '../../types/frontier';

export function getGloryTextClass(glory: number): string {
  if (glory >= 100) return 'text-[#90bd98] font-bold';
  if (glory > 0) return 'text-slate-200 font-semibold';
  return 'text-slate-500';
}

export function getOathPillClass(oathName: string): string {
  if (oathName === 'Vitriol') {
    return 'bg-[#6e9e77]/12 text-[#90bd98] border-[#6e9e77]/35';
  }
  if (oathName === 'Protection' || oathName === 'Giants') {
    return 'bg-[#c9a86a]/12 text-[#F3D08A] border-[#c9a86a]/35';
  }
  return 'bg-[#5d8aa8]/12 text-[#86b1cf] border-[#5d8aa8]/35';
}

function formatRemainingDuration(secondsLeft: number): string {
  const sec = Math.max(0, Math.floor(secondsLeft));
  if (sec < 60) return '<1m';
  const totalMins = Math.floor(sec / 60);
  if (totalMins < 60) return `${totalMins}m`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function formatEndAtSuffix(endAtSec: number | undefined, nowSec: number): string | null {
  if (!endAtSec || endAtSec <= 0) return '';
  const remaining = endAtSec - nowSec;
  if (remaining <= 0) return null; // expired
  return ` (${formatRemainingDuration(remaining)})`;
}

export function formatArmyBoostBadges(
  army: {
    damageBoostPct: number;
    damageBoostEndAt?: number;
    defenseBoostPct: number;
    defenseBoostEndAt?: number;
    staminaBoostPct: number;
    staminaBoostSecondsLeft?: number;
    exploreBoostPct: number;
    exploreBoostEndAt?: number;
    antidoteTier?: number;
    antidoteExpiresAt?: number;
  },
  nowSec = Math.floor(Date.now() / 1000)
): string[] {
  const list: string[] = [];

  if (army.damageBoostPct > 0) {
    const suffix = formatEndAtSuffix(army.damageBoostEndAt, nowSec);
    if (suffix !== null) list.push(`+${army.damageBoostPct}% DMG${suffix}`);
  }
  if (army.defenseBoostPct > 0) {
    const suffix = formatEndAtSuffix(army.defenseBoostEndAt, nowSec);
    if (suffix !== null) list.push(`-${army.defenseBoostPct}% DMG Taken${suffix}`);
  }
  if (army.staminaBoostPct > 0) {
    const rem = army.staminaBoostSecondsLeft ?? 0;
    const suffix = rem > 0 ? ` (${formatRemainingDuration(rem)})` : '';
    list.push(`+${army.staminaBoostPct}% Stamina${suffix}`);
  }
  if (army.exploreBoostPct > 0) {
    const suffix = formatEndAtSuffix(army.exploreBoostEndAt, nowSec);
    if (suffix !== null) list.push(`+${army.exploreBoostPct}% Loot${suffix}`);
  }
  if ((army.antidoteTier ?? 0) > 0) {
    const suffix = formatEndAtSuffix(army.antidoteExpiresAt, nowSec);
    if (suffix !== null) list.push(`Antidote T${army.antidoteTier}${suffix}`);
  }

  return list;
}

export const BOOST_PILL_CLASS =
  'bg-slate-800/75 text-slate-300 border-slate-700/80';

interface OathPillProps {
  oath: ArmyOathInfo;
  size?: 'xs' | 'sm';
}

export const OathPill: React.FC<OathPillProps> = ({ oath, size = 'xs' }) => (
  <span
    title={`${oath.name} (${oath.aspectName}): ${oath.effect}`}
    className={`rounded border font-medium cursor-help ${
      size === 'sm' ? 'text-[11px] px-2 py-0.5' : 'text-[10px] px-1.5 py-0.5'
    } ${getOathPillClass(oath.name)}`}
  >
    {oath.name}
  </span>
);

interface BoostPillProps {
  label: string;
  size?: 'xs' | 'sm';
}

export const BoostPill: React.FC<BoostPillProps> = ({ label, size = 'xs' }) => (
  <span
    className={`rounded border font-medium ${
      size === 'sm' ? 'text-[11px] px-2 py-0.5' : 'text-[10px] px-1.5 py-0.5'
    } ${BOOST_PILL_CLASS}`}
  >
    {label}
  </span>
);
