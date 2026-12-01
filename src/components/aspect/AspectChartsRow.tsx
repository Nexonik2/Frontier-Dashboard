import React, { useState } from 'react';
import { BarChart3, Castle, Shield } from 'lucide-react';
import type { AspectId, AspectMeta } from '../../types/frontier';
import { ASPECT_META, formatNumber } from '../../utils/parsers';
import { InfoPopover } from '../common/InfoPopover';

export interface AspectStrengthRow {
  id: AspectId;
  meta: AspectMeta;
  knights: number;
  crossbows: number;
  scouts: number;
  totalTroops: number;
  tiers: Record<'Empire' | 'Kingdom' | 'City' | 'Settlement', number>;
}

interface AspectChartsRowProps {
  selectedAspect: AspectId | 'ALL';
  strengthRankedRows: AspectStrengthRow[];
  maxAspectTroops: number;
  unitCounts: Record<string, number>;
  dailyActivity: Array<{ day: number; byAspect: Record<AspectId, number> }>;
}

const TIER_ORDER = ['Settlement', 'City', 'Kingdom', 'Empire'] as const;

export const AspectChartsRow: React.FC<AspectChartsRowProps> = ({
  selectedAspect,
  strengthRankedRows,
  maxAspectTroops,
  unitCounts,
  dailyActivity,
}) => {
  const [strengthMode, setStrengthMode] = useState<'troops' | 'relative'>('troops');
  const activeMeta = selectedAspect === 'ALL' ? null : ASPECT_META[selectedAspect];

  const scopedTotalTroops =
    (unitCounts.Knight ?? 0) + (unitCounts.Crossbowman ?? 0) + (unitCounts.Scout ?? 0);

  const unitRows = [
    { label: 'Knights', count: unitCounts.Knight ?? 0, bar: 'bg-amber-400', text: 'text-amber-300' },
    {
      label: 'Crossbowmen',
      count: unitCounts.Crossbowman ?? 0,
      bar: 'bg-sky-400',
      text: 'text-sky-300',
    },
    { label: 'Scouts', count: unitCounts.Scout ?? 0, bar: 'bg-emerald-400', text: 'text-emerald-300' },
  ];

  const orderedAspects = [...strengthRankedRows].sort((a, b) => a.id - b.id);
  const maxTierCount = orderedAspects.reduce(
    (max, r) =>
      Math.max(max, r.tiers.Settlement, r.tiers.City, r.tiers.Kingdom, r.tiers.Empire),
    1
  );

  const dayPoints = dailyActivity.map((entry) => {
    const count =
      selectedAspect === 'ALL'
        ? ([1, 2, 3, 4] as AspectId[]).reduce(
            (s, id) => s + (entry.byAspect[id] ?? 0),
            0
          )
        : (entry.byAspect[selectedAspect] ?? 0);
    return { day: entry.day + 1, count };
  });
  const maxDailyVal = dayPoints.reduce((m, p) => Math.max(m, p.count), 1);

  return (
    <div className="space-y-4">
      {/* Row 1: Aspect Deployed Strength + Daily Active Players */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="lg:col-span-2 rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <BarChart3 className="h-4 w-4 text-amber-400 shrink-0" />
              <h3 className="text-sm font-bold text-slate-100">Aspect Deployed Strength</h3>
              <InfoPopover
                title="Aspect Deployed Strength"
                align="left"
                description="Compares currently deployed troops across all four Aspects. 'Troops' scales bar widths relative to the #1 Aspect; 'Relative' normalizes each Aspect to 100% to compare unit ratios."
              />
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3">
              <div className="flex items-center gap-2 sm:gap-2.5 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-amber-400" /> Knights
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-sky-400" /> Crossbowmen
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-emerald-400" /> Scouts
                </span>
              </div>

              <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[11px]">
                <button
                  onClick={() => setStrengthMode('troops')}
                  className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    strengthMode === 'troops'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Troops
                </button>
                <button
                  onClick={() => setStrengthMode('relative')}
                  className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    strengthMode === 'relative'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Relative
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {strengthRankedRows.map((row) => {
              const isHighlighted =
                selectedAspect === 'ALL' || selectedAspect === row.id;
              const vsLeaderPct =
                maxAspectTroops > 0 ? (row.totalTroops / maxAspectTroops) * 100 : 0;
              const barScale = strengthMode === 'troops' ? vsLeaderPct : 100;

              const knightPct =
                row.totalTroops > 0 ? (row.knights / row.totalTroops) * 100 : 0;
              const xbowPct =
                row.totalTroops > 0 ? (row.crossbows / row.totalTroops) * 100 : 0;
              const scoutPct =
                row.totalTroops > 0 ? (row.scouts / row.totalTroops) * 100 : 0;

              return (
                <div
                  key={row.id}
                  className={`space-y-1 transition-opacity duration-300 ${
                    isHighlighted ? 'opacity-100' : 'opacity-30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`font-bold truncate ${row.meta.badgeText}`}>
                      {row.meta.name}
                    </span>
                    {strengthMode === 'troops' ? (
                      <span className="font-mono text-slate-200 shrink-0">
                        {formatNumber(row.totalTroops)}{' '}
                        <span className="text-slate-500">({Math.round(vsLeaderPct)}%)</span>
                      </span>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 sm:gap-2.5 font-mono text-[10px] sm:text-[11px] text-slate-300 shrink-0">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-amber-400" />
                          {Math.round(knightPct)}%
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-sky-400" />
                          {Math.round(xbowPct)}%
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          {Math.round(scoutPct)}%
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="h-3.5 w-full rounded-full bg-slate-950 border border-slate-800/80 overflow-hidden flex">
                    <div
                      style={{ width: `${(knightPct / 100) * barScale}%` }}
                      className="h-full bg-amber-400 transition-all duration-500 flex items-center justify-center text-[9px] font-mono font-bold text-slate-950 overflow-hidden"
                      title={`Knights: ${formatNumber(row.knights)} (${Math.round(knightPct)}%)`}
                    >
                      {strengthMode === 'relative' && knightPct >= 14 && `${Math.round(knightPct)}%`}
                    </div>
                    <div
                      style={{ width: `${(xbowPct / 100) * barScale}%` }}
                      className="h-full bg-sky-400 transition-all duration-500 flex items-center justify-center text-[9px] font-mono font-bold text-slate-950 overflow-hidden"
                      title={`Crossbowmen: ${formatNumber(row.crossbows)} (${Math.round(xbowPct)}%)`}
                    >
                      {strengthMode === 'relative' && xbowPct >= 14 && `${Math.round(xbowPct)}%`}
                    </div>
                    <div
                      style={{ width: `${(scoutPct / 100) * barScale}%` }}
                      className="h-full bg-emerald-400 transition-all duration-500 flex items-center justify-center text-[9px] font-mono font-bold text-slate-950 overflow-hidden"
                      title={`Scouts: ${formatNumber(row.scouts)} (${Math.round(scoutPct)}%)`}
                    >
                      {strengthMode === 'relative' && scoutPct >= 14 && `${Math.round(scoutPct)}%`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Daily Active Players Vertical Column Chart */}
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-slate-100">
                Daily Active Players ({activeMeta ? activeMeta.name : 'All'})
              </h3>
              <InfoPopover
                title="Daily Active Players"
                description="Counts all unique players who deployed at least 1 army on each specific Game Day."
              />
            </div>
          </div>

          {dayPoints.length === 0 ? (
            <div className="text-xs text-slate-500 py-10 text-center">
              No daily activity history recorded yet.
            </div>
          ) : (
            <div className="pt-2 overflow-x-auto no-scrollbar">
              <div style={{ minWidth: `${Math.max(240, dayPoints.length * 22)}px` }}>
                <div className="h-36 flex items-end justify-between gap-1.5 px-1 border-b border-slate-800 pb-1.5">
                  {dayPoints.map((pt) => {
                    const heightPct = Math.max(8, Math.round((pt.count / maxDailyVal) * 100));
                    return (
                      <div
                        key={pt.day}
                        className="flex-1 h-full flex flex-col items-center justify-end gap-1 group"
                        title={`Day ${pt.day}: ${pt.count} active players`}
                      >
                        <span className="text-[10px] font-mono text-slate-300">{pt.count}</span>
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-[26px] rounded-t-md transition-all duration-500 ${
                            activeMeta ? activeMeta.barFill : 'bg-sky-400'
                          } opacity-90 group-hover:opacity-100`}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Numeric Day Labels Only */}
                <div className="flex items-center justify-between gap-1.5 px-1 pt-1.5">
                  {dayPoints.map((pt) => (
                    <span
                      key={pt.day}
                      className="flex-1 text-center text-[10px] font-mono text-slate-400"
                    >
                      {pt.day}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Scoped Troop Composition + Realm Tiers by Aspect (Settlement -> Empire) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <Shield className="h-4 w-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-100">
              Troop Composition ({activeMeta ? activeMeta.name : 'All'})
            </h3>
            <InfoPopover
              title="Troop Composition"
              align="left"
              description="Counts all currently deployed armies and unit types across the selected scope and all map floors."
            />
          </div>

          <div className="space-y-3 my-auto">
            {unitRows.map((u) => {
              const pct =
                scopedTotalTroops > 0 ? (u.count / scopedTotalTroops) * 100 : 0;
              return (
                <div key={u.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-medium ${u.text}`}>{u.label}</span>
                    <span className="font-mono text-slate-200">
                      {formatNumber(u.count)}{' '}
                      <span className="text-slate-500">({Math.round(pct)}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full ${u.bar} transition-all duration-500`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Common Vertical Grouped Bar Chart (Settlement -> City -> Kingdom -> Empire) */}
        <section className="lg:col-span-2 rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Castle className="h-4 w-4 text-amber-400 shrink-0" />
              <h3 className="text-sm font-bold text-slate-100">Realm Tiers by Aspect</h3>
              <InfoPopover
                title="Realm Tiers by Aspect"
                description="Compares the number of settled Realms in each Castle tier (Settlement, City, Kingdom, Empire) across all four Aspects."
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-[11px]">
              {orderedAspects.map((r) => {
                const isHighlighted =
                  selectedAspect === 'ALL' || selectedAspect === r.id;
                return (
                  <span
                    key={r.id}
                    className={`inline-flex items-center gap-1.5 text-slate-300 transition-opacity duration-300 ${
                      isHighlighted ? 'opacity-100' : 'opacity-30'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-xs ${r.meta.barFill}`} />
                    <span className={r.meta.badgeText}>{r.meta.name}</span>
                  </span>
                );
              })}
            </div>
          </div>

          <div className="pt-1">
            <div className="h-36 grid grid-cols-4 gap-1.5 sm:gap-6 border-b border-slate-800 pb-1.5 px-0.5 sm:px-2">
              {TIER_ORDER.map((tier) => (
                <div
                  key={tier}
                  className="h-full flex items-end justify-center gap-1 sm:gap-2"
                >
                  {orderedAspects.map((row) => {
                    const isHighlighted =
                      selectedAspect === 'ALL' || selectedAspect === row.id;
                    const count = row.tiers[tier];
                    const heightPct =
                      count > 0 ? Math.max(10, Math.round((count / maxTierCount) * 100)) : 4;
                    return (
                      <div
                        key={row.id}
                        className={`flex-1 max-w-[22px] h-full flex flex-col items-center justify-end gap-1 group transition-opacity duration-300 ${
                          isHighlighted ? 'opacity-100' : 'opacity-25'
                        }`}
                        title={`${row.meta.name} ${tier}: ${count}`}
                      >
                        <span className="text-[10px] font-mono text-slate-300">{count}</span>
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full rounded-t-sm transition-all duration-500 ${
                            count > 0 ? row.meta.barFill : 'bg-slate-800/60'
                          } opacity-95 group-hover:opacity-100`}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Tier X-Axis Labels */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-6 px-0.5 sm:px-2 pt-1.5 text-center">
              {TIER_ORDER.map((tier) => (
                <span
                  key={tier}
                  className="text-[10px] sm:text-[11px] font-medium text-slate-300 truncate"
                >
                  {tier}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};