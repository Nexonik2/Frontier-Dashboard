import React, { useMemo } from 'react';
import type { AspectId, NormalizedArmy, NormalizedDeepSite } from '../../types/frontier';
import { ASPECT_META, normalizeTroopCategory } from '../../utils/parsers';
import {
  AspectDeployedStrengthCard,
  type AspectStrengthRow,
} from '../common/AspectDeployedStrengthCard';
import { AspectEmblem } from '../common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';
import { InfoPopover } from '../common/InfoPopover';

interface DeepSummaryBarProps {
  selectedAspect: AspectId | 'ALL';
  onSelectAspect?: (val: AspectId | 'ALL') => void;
  deepSites: NormalizedDeepSite[];
  deepArmies: NormalizedArmy[];
  deepRealmsCount: number;
}

interface DeepAspectMetrics extends AspectStrengthRow {
  armyCount: number;
}

export const DeepSummaryBar: React.FC<DeepSummaryBarProps> = ({
  selectedAspect,
  deepSites,
  deepArmies,
  deepRealmsCount,
}) => {
  const deepAspectMetrics: DeepAspectMetrics[] = useMemo(() => {
    return ([1, 2, 3, 4] as AspectId[]).map((id) => {
      const meta = ASPECT_META[id];
      const armies = deepArmies.filter((a) => a.aspectId === id);

      let knights = 0;
      let crossbows = 0;
      let scouts = 0;
      for (const a of armies) {
        const cat = normalizeTroopCategory(a.category);
        if (cat === 'Knight') knights += a.troops;
        else if (cat === 'Archer') crossbows += a.troops;
        else scouts += a.troops;
      }

      return {
        id,
        meta,
        knights,
        crossbows,
        scouts,
        totalTroops: knights + crossbows + scouts,
        armyCount: armies.length,
      };
    });
  }, [deepArmies]);

  const strengthRankedRows = useMemo(
    () => [...deepAspectMetrics].sort((a, b) => b.totalTroops - a.totalTroops),
    [deepAspectMetrics]
  );

  const armiesRankedRows = useMemo(
    () => [...deepAspectMetrics].sort((a, b) => b.armyCount - a.armyCount || a.id - b.id),
    [deepAspectMetrics]
  );

  const maxDeepTroops = strengthRankedRows[0]?.totalTroops ?? 0;
  const maxDeepArmies = armiesRankedRows[0]?.armyCount ?? 0;
  const activeSitesCount = deepSites.length > 0 ? deepSites.length : 13;

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Deep Expansion & Archive Payout Bar */}
      <div
        style={getAspectTopBorderStyle(selectedAspect)}
        className="relative rounded-xl bg-slate-900/90 border border-slate-800 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 sm:gap-2.5 text-xs"
      >
        <AspectTopGlow aspectId={selectedAspect} heightClass="h-10" />
        <div className="relative px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 inline-flex items-center justify-between sm:justify-start gap-1.5">
          <span>
            Active Deep Realms:{' '}
            <strong className="font-mono text-slate-100">{deepRealmsCount}</strong>
            <span className="text-slate-500"> · {activeSitesCount} Sites</span>
          </span>
          <InfoPopover
            title="Active Deep Realms & Hex Expansion"
            align="left"
            description="Unique player Realms with at least one surviving army currently deployed in The Deep today. The Deep opens with 13 sites around the Heart and expands permanently to 25 sites the day after 100 Realms enter in one day, and 43 sites the day after 200 Realms enter."
          />
        </div>

        <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200">
          Archives: <strong>+2 Height &amp; Glory</strong> (Heart) ·{' '}
          <strong>+1</strong> (Outer) / 2m tick
        </div>
      </div>

      {/* Row 1: Reused Aspect Deployed Strength (The Deep) + Deployed Armies per Aspect */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <AspectDeployedStrengthCard
          className="lg:col-span-2"
          selectedAspect={selectedAspect}
          rows={strengthRankedRows}
          maxAspectTroops={maxDeepTroops}
          tooltipDescription="Compares troops currently deployed inside The Deep across all four Aspects. 'Troops' scales bar widths relative to the #1 Aspect; 'Relative' normalizes each Aspect to 100% to compare unit ratios."
        />

        {/* Deployed Armies in The Deep by Aspect */}
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">Deployed Armies</h3>
              <InfoPopover
                title="Deployed Armies in The Deep"
                description="Counts surviving roaming expeditions and site defenders currently active inside The Deep per Aspect."
              />
            </div>

            <span className="text-[11px] font-mono text-slate-400">
              {deepArmies.length} total
            </span>
          </div>

          <div className="space-y-3">
            {armiesRankedRows.map((row) => {
              const isHighlighted =
                selectedAspect === 'ALL' || selectedAspect === row.id;
              const widthPct =
                maxDeepArmies > 0 ? (row.armyCount / maxDeepArmies) * 100 : 0;

              return (
                <div
                  key={row.id}
                  className={`space-y-1 transition-opacity duration-300 ${isHighlighted ? 'opacity-100' : 'opacity-30'
                    }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`inline-flex items-center gap-1.5 font-bold truncate ${row.meta.badgeText}`}>
                      <AspectEmblem aspectId={row.id} size="xs" />
                      <span className="truncate">{row.meta.name}</span>
                    </span>
                    <span className="font-mono text-slate-200 shrink-0">
                      {row.armyCount}
                    </span>
                  </div>

                  <div className="h-3.5 w-full rounded-full bg-slate-950 border border-slate-800/80 overflow-hidden">
                    {widthPct > 0 && (
                      <div
                        style={{ width: `${widthPct}%` }}
                        className={`h-full rounded-full transition-all duration-500 ${row.meta.barFill}`}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};