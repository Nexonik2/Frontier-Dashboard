import React from 'react';
import { Castle, Shield, Swords } from 'lucide-react';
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
    <div className="space-y-4">
      {/* Top Filter & Ring Progress Bar */}
      <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onSelectAspect('ALL')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              selectedAspect === 'ALL'
                ? 'bg-slate-800 text-white border-slate-600'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            All
          </button>

          {([1, 2, 3, 4] as AspectId[]).map((id) => {
            const m = ASPECT_META[id];
            const active = selectedAspect === id;
            return (
              <button
                key={id}
                onClick={() => onSelectAspect(id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
                  active
                    ? `${m.badgeBg} ${m.badgeText} ${m.border}`
                    : `bg-slate-950 border-slate-800 ${m.badgeText} opacity-75 hover:opacity-100`
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${m.barFill}`} />
                <span>{m.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 inline-flex items-center gap-1.5">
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
      </div>

      {/* 4-Aspect Deep Presence Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {aspectStats.map((st) => {
          const isHighlighted = selectedAspect === st.id;
          return (
            <div
              key={st.id}
              onClick={() =>
                onSelectAspect(selectedAspect === st.id ? 'ALL' : st.id)
              }
              className={`rounded-xl bg-slate-900/90 border p-3.5 transition cursor-pointer ${
                isHighlighted
                  ? `${st.meta.border} bg-slate-800/40`
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold ${st.meta.badgeText}`}>
                  {st.meta.name}
                </span>
                <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                  <Castle className="h-3 w-3 text-slate-500" />
                  <strong className="font-mono text-slate-200">{st.defendedSites}</strong>{' '}
                  held
                </span>
              </div>

              <div className="mt-2 flex items-baseline justify-between">
                <div className="text-lg font-bold font-mono text-slate-100 inline-flex items-center gap-1.5">
                  <Swords className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span>{formatNumber(st.totalTroops)}</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1">
                  <Shield className="h-3 w-3 text-slate-500" />
                  {st.armyCount} {st.armyCount === 1 ? 'army' : 'armies'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};