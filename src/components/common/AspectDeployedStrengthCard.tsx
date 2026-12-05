import React, { useState } from 'react';
import type { AspectId, AspectMeta } from '../../types/frontier';
import { formatNumber } from '../../utils/parsers';
import { AspectEmblem } from './AspectEmblem';
import { GameIcon } from './GameIcon';
import { InfoPopover } from './InfoPopover';

export interface AspectStrengthRow {
  id: AspectId;
  meta: AspectMeta;
  knights: number;
  crossbows: number;
  scouts: number;
  totalTroops: number;
  tiers?: Record<'Empire' | 'Kingdom' | 'City' | 'Settlement', number>;
}

interface AspectDeployedStrengthCardProps {
  selectedAspect: AspectId | 'ALL';
  rows: AspectStrengthRow[];
  maxAspectTroops?: number;
  title?: string;
  tooltipDescription?: string;
  className?: string;
}

export const AspectDeployedStrengthCard: React.FC<AspectDeployedStrengthCardProps> = ({
  selectedAspect,
  rows,
  maxAspectTroops,
  title = 'Aspect Deployed Strength',
  tooltipDescription = "Compares currently deployed troops across all four Aspects. 'Troops' scales bar widths relative to the #1 Aspect; 'Relative' normalizes each Aspect to 100% to compare unit ratios.",
  className = '',
}) => {
  const [strengthMode, setStrengthMode] = useState<'troops' | 'relative'>('troops');

  const resolvedMaxTroops =
    maxAspectTroops ?? rows.reduce((max, r) => Math.max(max, r.totalTroops), 0);

  return (
    <section
      className={`rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-4 ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5">
          <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">{title}</h3>
          <InfoPopover
            title={title}
            align="left"
            description={tooltipDescription}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5 text-[11px] text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-950 border-[2.5px] border-[#c8964e] shrink-0 overflow-hidden">
                <GameIcon name="knight" size="xs" />
              </span>
              <span className="text-[#deb26f] font-medium">Knights</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-950 border-[2.5px] border-[#5d8aa8] shrink-0 overflow-hidden">
                <GameIcon name="archer" size="xs" />
              </span>
              <span className="text-[#86b1cf] font-medium">Archers</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-950 border-[2.5px] border-[#6e9e77] shrink-0 overflow-hidden">
                <GameIcon name="scout" size="xs" />
              </span>
              <span className="text-[#90bd98] font-medium">Scouts</span>
            </span>
          </div>

          <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[11px]">
            <button
              type="button"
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
              type="button"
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
        {rows.map((row) => {
          const isHighlighted =
            selectedAspect === 'ALL' || selectedAspect === row.id;
          const vsLeaderPct =
            resolvedMaxTroops > 0 ? (row.totalTroops / resolvedMaxTroops) * 100 : 0;
          const barScale = strengthMode === 'troops' ? vsLeaderPct : 100;

          const knightPct =
            row.totalTroops > 0 ? (row.knights / row.totalTroops) * 100 : 0;
          const archerPct =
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
                <span className={`inline-flex items-center gap-1.5 font-bold truncate ${row.meta.badgeText}`}>
                  <AspectEmblem aspectId={row.id} size="xs" />
                  <span className="truncate">{row.meta.name}</span>
                </span>
                {strengthMode === 'troops' ? (
                  <span className="font-mono text-slate-200 shrink-0">
                    {formatNumber(row.totalTroops)}{' '}
                    <span className="text-slate-500">({Math.round(vsLeaderPct)}%)</span>
                  </span>
                ) : (
                  <div className="inline-flex items-center gap-1.5 sm:gap-2.5 font-mono text-[10px] sm:text-[11px] text-slate-300 shrink-0">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-[#c8964e]" />
                      {Math.round(knightPct)}%
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-[#5d8aa8]" />
                      {Math.round(archerPct)}%
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-[#6e9e77]" />
                      {Math.round(scoutPct)}%
                    </span>
                  </div>
                )}
              </div>

              <div className="h-3.5 w-full rounded-full bg-slate-950 border border-slate-800/80 overflow-hidden flex">
                <div
                  style={{ width: `${(knightPct / 100) * barScale}%` }}
                  className="h-full bg-[#c8964e] transition-all duration-500 flex items-center justify-center text-[9px] font-mono font-bold text-slate-950 overflow-hidden"
                  title={`Knights: ${formatNumber(row.knights)} (${Math.round(knightPct)}%)`}
                >
                  {strengthMode === 'relative' && knightPct >= 14 && `${Math.round(knightPct)}%`}
                </div>
                <div
                  style={{ width: `${(archerPct / 100) * barScale}%` }}
                  className="h-full bg-[#5d8aa8] transition-all duration-500 flex items-center justify-center text-[9px] font-mono font-bold text-slate-950 overflow-hidden"
                  title={`Archers: ${formatNumber(row.crossbows)} (${Math.round(archerPct)}%)`}
                >
                  {strengthMode === 'relative' && archerPct >= 14 && `${Math.round(archerPct)}%`}
                </div>
                <div
                  style={{ width: `${(scoutPct / 100) * barScale}%` }}
                  className="h-full bg-[#6e9e77] transition-all duration-500 flex items-center justify-center text-[9px] font-mono font-bold text-slate-950 overflow-hidden"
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
  );
};