import React, { useMemo } from 'react';
import { Swords } from 'lucide-react';
import type { AspectId, NormalizedArmy, NormalizedDeepSite } from '../../types/frontier';
import { ASPECT_META } from '../../utils/parsers';
import {
  AspectDeployedStrengthCard,
  type AspectStrengthRow,
} from '../common/AspectDeployedStrengthCard';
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
        if (a.category === 'Knight') knights += a.troops;
        else if (a.category === 'Crossbowman') crossbows += a.troops;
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
            title="Active Deep Realms & Ring Unlocks"
            align="left"
            description="Unique player Realms with at least one surviving army currently deployed in The Deep today. Outer rings unlock server-wide as this count reaches 0 (Ring 1), 50 (Ring 2), 100 (Ring 3), and 150 (Ring 4)."
          />
        </div>

        <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200">
          Archive Rate: <strong>+{archiveTickRate} Height &amp; Glory</strong> / 2m tick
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
              <Swords className="h-4 w-4 text-sky-400 shrink-0" />
              <h3 className="text-sm font-bold text-slate-100">Deployed Armies</h3>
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
                  className={`space-y-1 transition-opacity duration-300 ${
                    isHighlighted ? 'opacity-100' : 'opacity-30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`font-bold truncate ${row.meta.badgeText}`}>
                      {row.meta.name}
                    </span>
                    <span className="font-mono text-slate-200 shrink-0">
                      {row.armyCount}{' '}
                      <span className="text-slate-500">
                        {row.armyCount === 1 ? 'army' : 'armies'}
                      </span>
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