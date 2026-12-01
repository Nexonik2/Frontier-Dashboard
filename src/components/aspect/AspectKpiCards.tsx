import React from 'react';
import { Activity, CheckCircle2, ShieldAlert, Swords, Users } from 'lucide-react';
import type { AspectId, AspectMeta } from '../../types/frontier';
import { formatNumber } from '../../utils/parsers';

export interface AspectBaneSummary {
  id: AspectId;
  meta: AspectMeta;
  completed: number;
  target: number;
  priorActive: number;
  loaded: boolean;
}

interface AspectKpiCardsProps {
  selectedAspect: AspectId | 'ALL';
  isBaneActiveToday: boolean;
  hasTeamBane: boolean;
  baneLiftTarget: number;
  priorActive: number;
  fieldedPlayerCount: number;
  totalMembers: number;
  loadedQuestCount: number;
  completedQuestCount: number;
  aspectBaneBreakdown: AspectBaneSummary[];
  totalTroops: number;
  armyCount: number;
  tierBreakdown: Record<'Empire' | 'Kingdom' | 'City' | 'Settlement', number>;
}

export const AspectKpiCards: React.FC<AspectKpiCardsProps> = ({
  selectedAspect,
  isBaneActiveToday,
  hasTeamBane,
  baneLiftTarget,
  priorActive,
  fieldedPlayerCount,
  totalMembers,
  loadedQuestCount,
  completedQuestCount,
  aspectBaneBreakdown,
  totalTroops,
  armyCount,
  tierBreakdown,
}) => {
  const participationPct =
    totalMembers > 0 ? Math.round((fieldedPlayerCount / totalMembers) * 100) : 0;
  const upgradedCount =
    tierBreakdown.Empire + tierBreakdown.Kingdom + tierBreakdown.City;
  const upgradedPct =
    totalMembers > 0 ? Math.round((upgradedCount / totalMembers) * 100) : 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
      {/* Card 1: Per-Aspect Bane Bars on "All", Single Aspect Bane Target, or Participation */}
      {isBaneActiveToday && selectedAspect === 'ALL' ? (
        <div className="rounded-xl bg-slate-900 border border-rose-500/40 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between text-xs text-rose-300 font-medium">
            <span>World Bane Progress (25% Lift)</span>
            <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
          </div>

          <div className="space-y-2">
            {aspectBaneBreakdown.map((item) => {
              const lifted = item.loaded && item.completed >= item.target;
              const pct =
                item.target > 0
                  ? Math.min(100, Math.round((item.completed / item.target) * 100))
                  : 0;
              return (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={`font-semibold ${item.meta.badgeText}`}>
                      {item.meta.name}
                    </span>
                    <span className="font-mono text-slate-300 inline-flex items-center gap-1">
                      {lifted && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                      {item.loaded ? `${item.completed} / ${item.target}` : `— / ${item.target}`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full transition-all duration-500 ${
                        lifted ? 'bg-emerald-400' : item.meta.barFill
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : isBaneActiveToday ? (
        <div className="rounded-xl bg-slate-900 border border-rose-500/40 p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-rose-300 font-medium">
            <span>{hasTeamBane ? 'Team Bane Lift Target' : 'World Bane Lift Target'}</span>
            <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-100 mt-2">
            {loadedQuestCount > 0
              ? `${completedQuestCount} / ${baneLiftTarget}`
              : `${baneLiftTarget} players`}
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            25% of {priorActive} active yesterday
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Player Participation</span>
            <Activity className="h-4 w-4 text-emerald-400 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-100 mt-2">
            {fieldedPlayerCount}{' '}
            <span className="text-xs sm:text-sm font-sans font-normal text-slate-400">
              / {totalMembers} ({participationPct}%)
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            Players with deployed armies
          </p>
        </div>
      )}

      {/* Card 2: Standing Field Strength */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5 sm:p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Standing Field Strength</span>
          <Swords className="h-4 w-4 text-amber-400 shrink-0" />
        </div>
        <div className="text-xl sm:text-2xl font-bold font-mono text-slate-100 mt-2">
          {formatNumber(totalTroops)}{' '}
          <span className="text-xs sm:text-sm font-sans font-normal text-slate-400">
            deployed troops
          </span>
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5">
          {armyCount} deployed armies
        </p>
      </div>

      {/* Card 3: Upgraded Realms (City+) */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5 sm:p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Upgraded Realms (City+)</span>
          <Users className="h-4 w-4 text-sky-400 shrink-0" />
        </div>
        <div className="text-xl sm:text-2xl font-bold font-mono text-slate-100 mt-2">
          {upgradedCount}{' '}
          <span className="text-xs sm:text-sm font-sans font-normal text-slate-400">
            / {totalMembers} ({upgradedPct}%)
          </span>
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5">
          {tierBreakdown.Empire} Empire • {tierBreakdown.Kingdom} Kingdom •{' '}
          {tierBreakdown.City} City
        </p>
      </div>
    </div>
  );
};