import React from 'react';
import type { AspectId, AspectMeta } from '../../types/frontier';
import { ASPECT_META, formatNumber } from '../../utils/parsers';
import {
  AspectDeployedStrengthCard,
  type AspectStrengthRow,
} from '../common/AspectDeployedStrengthCard';
import { AspectEmblem } from '../common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';
import { GameIcon, type GameIconName } from '../common/GameIcon';
import { InfoPopover } from '../common/InfoPopover';

export interface AspectOverviewStrengthRow extends AspectStrengthRow {
  id: AspectId;
  meta: AspectMeta;
  tiers: Record<'Empire' | 'Kingdom' | 'City' | 'Settlement', number>;
}

export type { AspectStrengthRow };

interface AspectChartsRowProps {
  selectedAspect: AspectId | 'ALL';
  strengthRankedRows: AspectOverviewStrengthRow[];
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
  const activeMeta = selectedAspect === 'ALL' ? null : ASPECT_META[selectedAspect];

  const archerCount = (unitCounts.Archer ?? 0) + (unitCounts.Crossbowman ?? 0);
  const scopedTotalTroops =
    (unitCounts.Knight ?? 0) + archerCount + (unitCounts.Scout ?? 0);

  const unitRows: Array<{
    label: string;
    icon: GameIconName;
    count: number;
    bar: string;
    border: string;
    text: string;
  }> = [
    {
      label: 'Knights',
      icon: 'knight',
      count: unitCounts.Knight ?? 0,
      bar: 'bg-[#c8964e]',
      border: 'border-[#c8964e]',
      text: 'text-[#deb26f]',
    },
    {
      label: 'Archers',
      icon: 'archer',
      count: archerCount,
      bar: 'bg-[#5d8aa8]',
      border: 'border-[#5d8aa8]',
      text: 'text-[#86b1cf]',
    },
    {
      label: 'Scouts',
      icon: 'scout',
      count: unitCounts.Scout ?? 0,
      bar: 'bg-[#6e9e77]',
      border: 'border-[#6e9e77]',
      text: 'text-[#90bd98]',
    },
  ];

  const orderedAspects = [...strengthRankedRows].sort((a, b) => a.id - b.id);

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
        <AspectDeployedStrengthCard
          className="lg:col-span-2"
          selectedAspect={selectedAspect}
          rows={strengthRankedRows}
          maxAspectTroops={maxAspectTroops}
        />

        {/* Daily Active Players Vertical Column Chart */}
        <section
          style={getAspectTopBorderStyle(selectedAspect)}
          className="relative rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3"
        >
          <AspectTopGlow aspectId={selectedAspect} />
          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">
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
        <section
          style={getAspectTopBorderStyle(selectedAspect)}
          className="relative rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-4"
        >
          <AspectTopGlow aspectId={selectedAspect} />
          <div className="relative flex items-center gap-1.5">
            <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">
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
                    <span className={`inline-flex items-center gap-2 font-medium ${u.text}`}>
                      <span
                        className={`inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-950 border-[2.5px] ${u.border} shrink-0 overflow-hidden`}
                      >
                        <GameIcon name={u.icon} size="xs" />
                      </span>
                      <span>{u.label}</span>
                    </span>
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
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">Realm Tiers by Aspect</h3>
              <InfoPopover
                title="Realm Tiers by Aspect"
                description="Compares the number of settled Realms in each Castle tier (Settlement, City, Kingdom, Empire) across all four Aspects. Each tier group uses its own independent vertical scale (relative to the highest Aspect in that tier) so smaller higher-tier counts remain easy to compare."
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
                    <AspectEmblem aspectId={r.id} size="xs" />
                    <span className={r.meta.badgeText}>{r.meta.name}</span>
                  </span>
                );
              })}
            </div>
          </div>

          <div className="pt-1">
            <div className="h-40 grid grid-cols-4 gap-1.5 sm:gap-6 border-b border-slate-800 pb-1.5 px-0.5 sm:px-2">
              {TIER_ORDER.map((tier) => {
                const tierMax = Math.max(
                  1,
                  ...orderedAspects.map((r) => r.tiers[tier])
                );

                return (
                  <div
                    key={tier}
                    className="h-full flex items-end justify-center gap-1 sm:gap-2"
                  >
                    {orderedAspects.map((row) => {
                      const isHighlighted =
                        selectedAspect === 'ALL' || selectedAspect === row.id;
                      const count = row.tiers[tier];
                      const heightPct = count > 0 ? (count / tierMax) * 100 : 0;
                      return (
                        <div
                          key={row.id}
                          className={`flex-1 max-w-[22px] h-full flex flex-col items-center justify-end gap-1 group transition-opacity duration-300 ${
                            isHighlighted ? 'opacity-100' : 'opacity-25'
                          }`}
                          title={`${row.meta.name} ${tier}: ${count}`}
                        >
                          <span className="text-[10px] font-mono text-slate-300 shrink-0">
                            {count}
                          </span>
                          <div className="flex-1 w-full flex items-end">
                            <div
                              style={{
                                height: `${heightPct}%`,
                                minHeight: count > 0 ? '4px' : '2px',
                              }}
                              className={`w-full rounded-t-sm transition-all duration-500 ${
                                count > 0 ? row.meta.barFill : 'bg-slate-800/60'
                              } opacity-95 group-hover:opacity-100`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Tier X-Axis Labels + Per-Tier Totals */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-6 px-0.5 sm:px-2 pt-1.5 text-center">
              {TIER_ORDER.map((tier) => {
                const tierTotal = orderedAspects.reduce(
                  (sum, r) => sum + r.tiers[tier],
                  0
                );
                return (
                  <div key={tier} className="min-w-0">
                    <span className="text-[10px] sm:text-[11px] font-medium text-slate-300 truncate block">
                      {tier}{' '}
                      <span className="text-slate-500 font-mono">
                        ({formatNumber(tierTotal)})
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};