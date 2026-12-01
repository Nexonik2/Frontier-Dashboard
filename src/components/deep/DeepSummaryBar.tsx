import React from 'react';
import type { AspectId, NormalizedArmy, NormalizedDeepSite } from '../../types/frontier';
import { ASPECT_META, formatNumber } from '../../utils/parsers';
import { InfoPopover } from '../common/InfoPopover';

interface DeepSummaryBarProps {
  selectedAspect: AspectId | 'ALL';
  onSelectAspect: (val: AspectId | 'ALL') => void;
  deepSites: NormalizedDeepSite[];
  deepArmies: NormalizedArmy[];
  deepRealmsCount: number;
}

export const DeepSummaryBar: React.FC<DeepSummaryBarProps> = ({
  selectedAspect,
  onSelectAspect,
  deepSites,
  deepArmies,
  deepRealmsCount,
}) => {
  const aspectStats = ([1, 2, 3, 4] as AspectId[]).map((id) => {
    const meta = ASPECT_META[id];
    const armies = deepArmies.filter((a) => a.aspectId === id);
    const totalTroops = armies.reduce((s, a) => s + a.troops, 0);
    const defendedSites = deepSites.filter((s) => s.controllingAspect === id).length;
    return {
      id,
      meta,
      armyCount: armies.length,
      totalTroops,
      defendedSites,
    };
  });

  // Dynamic Archive payout rate: 1 open = 6, 2 open = 3, 3+ open = 2
  const ringThreshold: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 50, 3: 100, 4: 150 };
  const openArchives = deepSites.filter(
    (s) => s.kindName === 'Hyperstructure Archive' && deepRealmsCount >= ringThreshold[s.ring]
  ).length;
  const archiveTickRate = openArchives <= 1 ? 6 : openArchives === 2 ? 3 : 2;

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Ring Progress & Archive Payout Bar */}
      <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 sm:gap-2.5 text-xs">
        <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 inline-flex items-center justify-between sm:justify-start gap-1.5">
          <span>
            Active Deep Realms:{' '}
            <strong className="font-mono text-slate-100">{deepRealmsCount}</strong>
          </span>
          <InfoPopover
            title="Deep Ring Unlocks"
            description="Outer rings unlock server-wide as unique Realms descend into The Deep today: Ring 1 (0), Ring 2 (50), Ring 3 (100), Ring 4 (150)."
          />
        </div>

        <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200">
          Archive Rate: <strong>+{archiveTickRate} Height &amp; Glory</strong> / 2m tick
        </div>
      </div>

      {/* 4-Aspect Deep Presence Summary Cards (Centered Alignment) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {aspectStats.map((st) => {
          const isSelected = selectedAspect === st.id;
          const isDimmed = selectedAspect !== 'ALL' && !isSelected;

          return (
            <div
              key={st.id}
              onClick={() =>
                onSelectAspect(isSelected ? 'ALL' : st.id)
              }
              className={`rounded-xl bg-slate-900/90 border p-3 sm:p-3.5 transition-all cursor-pointer space-y-2.5 text-center ${
                isSelected
                  ? `${st.meta.border} bg-slate-800/40`
                  : 'border-slate-800 hover:border-slate-700'
              } ${isDimmed ? 'opacity-45 hover:opacity-85' : 'opacity-100'}`}
            >
              {/* Centered Aspect Card Header */}
              <div className="flex items-center justify-center gap-1.5">
                <span className={`h-2 w-2 rounded-full shrink-0 ${st.meta.barFill}`} />
                <span className={`text-xs font-bold ${st.meta.badgeText}`}>
                  {st.meta.name}
                </span>
              </div>

              {/* Centered 3-Cell Mini-Grid */}
              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded-lg bg-slate-950/80 border border-slate-800/80 px-2 py-1.5 min-w-0 flex flex-col items-center justify-center">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1 max-w-full">
                    <span className="truncate">Troops</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold font-mono text-amber-300 mt-0.5 truncate max-w-full">
                    {formatNumber(st.totalTroops)}
                  </div>
                </div>

                <div className="rounded-lg bg-slate-950/80 border border-slate-800/80 px-2 py-1.5 min-w-0 flex flex-col items-center justify-center">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1 max-w-full">
                    <span className="truncate">Armies</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold font-mono text-slate-100 mt-0.5 truncate max-w-full">
                    {st.armyCount}
                  </div>
                </div>

                <div className="rounded-lg bg-slate-950/80 border border-slate-800/80 px-2 py-1.5 min-w-0 flex flex-col items-center justify-center">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1 max-w-full">
                    <span className="truncate">Sites</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold font-mono text-slate-100 mt-0.5 truncate max-w-full">
                    {st.defendedSites}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};