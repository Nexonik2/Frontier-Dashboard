import React from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { AspectId, AspectMeta } from '../../types/frontier';
import { formatNumber } from '../../utils/parsers';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';
import { InfoPopover } from '../common/InfoPopover';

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
  hasWorldBane: boolean;
  teamBaneAspects: AspectId[];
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
  onSelectAspect?: (aspectId: AspectId) => void;
}

export const AspectKpiCards: React.FC<AspectKpiCardsProps> = ({
  selectedAspect,
  hasWorldBane,
  teamBaneAspects,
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
  onSelectAspect,
}) => {
  const participationPct =
    totalMembers > 0 ? Math.round((fieldedPlayerCount / totalMembers) * 100) : 0;
  const upgradedCount =
    tierBreakdown.Empire + tierBreakdown.Kingdom + tierBreakdown.City;
  const upgradedPct =
    totalMembers > 0 ? Math.round((upgradedCount / totalMembers) * 100) : 0;
  const hasAnyTeamBane = teamBaneAspects.length > 0;
  const allViewBaneRows = hasWorldBane
    ? aspectBaneBreakdown
    : aspectBaneBreakdown.filter((item) => teamBaneAspects.includes(item.id));

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
      {/* Card 1: Per-Aspect Bane Bars on "All" (World or Team Bane), Single Aspect Bane Target, or Participation */}
      {selectedAspect === 'ALL' && (hasWorldBane || hasAnyTeamBane) ? (
        <div className="rounded-xl bg-slate-900 border border-rose-500/40 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between text-xs text-rose-300 font-medium">
            <div className="flex items-center gap-1.5">
              <span>{hasWorldBane ? 'World Bane Progress' : 'Active Team Bane'}</span>
              <InfoPopover
                title="Bane Lift Requirement"
                align="left"
                description="On Bane days (World Bane or an Aspect's Team Bane), Bane Quests replace Daily Quests. Once 25% of an Aspect's prior-day active players (those who fielded an army yesterday) complete today's quest, the Bane lifts early for that Aspect and grants the daily reward a second time."
              />
            </div>
            <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
          </div>

          <div className="space-y-2">
            {allViewBaneRows.map((item) => {
              const lifted = item.loaded && item.completed >= item.target;
              const pct =
                item.target > 0
                  ? Math.min(100, Math.round((item.completed / item.target) * 100))
                  : 0;
              const isAlsoTeamBane = hasWorldBane && teamBaneAspects.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectAspect?.(item.id)}
                  className="w-full text-left space-y-1 rounded-md px-1.5 py-1 -mx-1.5 hover:bg-white/[0.04] transition cursor-pointer"
                  title={`Inspect ${item.meta.name} Bane Quest Progress`}
                >
                  <div className="flex items-center justify-between text-[11px] gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className={`font-semibold ${item.meta.badgeText}`}>
                        {item.meta.name}
                      </span>
                      {isAlsoTeamBane && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-rose-500/15 border border-rose-500/35 text-rose-300">
                          Team Bane
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-slate-300 inline-flex items-center gap-1 shrink-0">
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
                </button>
              );
            })}
          </div>

          {!hasWorldBane && (
            <p className="text-[11px] text-slate-400">
              Click an Aspect to inspect Bane Quest progress
            </p>
          )}
        </div>
      ) : isBaneActiveToday ? (
        <div
          style={getAspectTopBorderStyle(selectedAspect)}
          className="relative rounded-xl bg-slate-900 border border-rose-500/40 p-3.5 sm:p-4 flex flex-col justify-between"
        >
          <AspectTopGlow aspectId={selectedAspect} />
          <div className="relative flex items-center justify-between text-xs text-rose-300 font-medium">
            <div className="flex items-center gap-1.5">
              <span>{hasTeamBane ? 'Team Bane Lift Target' : 'World Bane Lift Target'}</span>
              <InfoPopover
                title="Bane Lift Requirement (25%)"
                align="left"
                description="On Bane days, Bane Quests replace Daily Quests. Once 25% of an Aspect's prior-day active players (those who fielded an army yesterday) complete today's quest, the Bane lifts early for that Aspect and grants the daily reward a second time."
              />
            </div>
            <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
          </div>
          <div className="relative text-xl sm:text-2xl font-bold font-mono text-slate-100 mt-2">
            {loadedQuestCount > 0
              ? `${completedQuestCount} / ${baneLiftTarget}`
              : `${baneLiftTarget} players`}
          </div>
          <p className="relative text-[11px] text-slate-400 mt-1.5">
            25% of {priorActive} active yesterday
          </p>
        </div>
      ) : (
        <div
          style={getAspectTopBorderStyle(selectedAspect)}
          className="relative rounded-xl bg-slate-900 border border-slate-800 p-3.5 sm:p-4 flex flex-col justify-between"
        >
          <AspectTopGlow aspectId={selectedAspect} />
          <div className="relative text-xs text-slate-400 font-medium">
            Player Participation
          </div>
          <div className="relative text-xl sm:text-2xl font-bold font-mono text-slate-100 mt-2">
            {fieldedPlayerCount}{' '}
            <span className="text-xs sm:text-sm font-sans font-normal text-slate-400">
              / {totalMembers} ({participationPct}%)
            </span>
          </div>
          <p className="relative text-[11px] text-slate-400 mt-1.5">
            Players with deployed armies
          </p>
        </div>
      )}

      {/* Card 2: Standing Field Strength */}
      <div
        style={getAspectTopBorderStyle(selectedAspect)}
        className="relative rounded-xl bg-slate-900 border border-slate-800 p-3.5 sm:p-4 flex flex-col justify-between"
      >
        <AspectTopGlow aspectId={selectedAspect} />
        <div className="relative text-xs text-slate-400 font-medium">
          Total Field Strength
        </div>
        <div className="relative text-xl sm:text-2xl font-bold font-mono text-slate-100 mt-2">
          {formatNumber(totalTroops)}{' '}
          <span className="text-xs sm:text-sm font-sans font-normal text-slate-400">
            deployed troops
          </span>
        </div>
        <p className="relative text-[11px] text-slate-400 mt-1.5">
          {armyCount} deployed armies
        </p>
      </div>

      {/* Card 3: Upgraded Realms (City+) */}
      <div
        style={getAspectTopBorderStyle(selectedAspect)}
        className="relative rounded-xl bg-slate-900 border border-slate-800 p-3.5 sm:p-4 flex flex-col justify-between"
      >
        <AspectTopGlow aspectId={selectedAspect} />
        <div className="relative text-xs text-slate-400 font-medium">
          Upgraded Realms (City+)
        </div>
        <div className="relative text-xl sm:text-2xl font-bold font-mono text-slate-100 mt-2">
          {upgradedCount}{' '}
          <span className="text-xs sm:text-sm font-sans font-normal text-slate-400">
            / {totalMembers} ({upgradedPct}%)
          </span>
        </div>
        <p className="relative text-[11px] text-slate-400 mt-1.5">
          {tierBreakdown.Empire} Empire • {tierBreakdown.Kingdom} Kingdom •{' '}
          {tierBreakdown.City} City
        </p>
      </div>
    </div>
  );
};