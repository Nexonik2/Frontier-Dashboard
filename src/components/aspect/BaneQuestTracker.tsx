import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { AspectMeta, NormalizedRealm } from '../../types/frontier';
import { formatPlayerIdentity, type PlayerProfileMap } from '../../utils/identity';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';

export interface QuestProgressRow {
  realm: NormalizedRealm;
  progress: number;
  target: number | null;
  pct: number;
  isComplete: boolean;
  isLoaded: boolean;
}

interface BaneQuestTrackerProps {
  activeMeta: AspectMeta;
  isBaneActiveToday: boolean;
  hasTeamBane: boolean;
  baneLiftTarget: number;
  priorActive: number;
  totalMembers: number;
  loadedCount: number;
  completedCount: number;
  questRows: QuestProgressRow[];
  profiles: PlayerProfileMap;
  onSelectPlayer: (realm: NormalizedRealm) => void;
}

export const BaneQuestTracker: React.FC<BaneQuestTrackerProps> = ({
  activeMeta,
  isBaneActiveToday,
  hasTeamBane,
  baneLiftTarget,
  priorActive,
  totalMembers,
  loadedCount,
  completedCount,
  questRows,
  profiles,
  onSelectPlayer,
}) => {
  if (loadedCount === 0 && !isBaneActiveToday) return null;

  return (
    <section
      style={getAspectTopBorderStyle(activeMeta.id)}
      className={`relative rounded-xl bg-slate-900/90 border p-3.5 sm:p-4 shadow-sm space-y-3 ${
        isBaneActiveToday ? 'border-rose-500/40' : 'border-slate-800'
      }`}
    >
      <AspectTopGlow aspectId={activeMeta.id} />
      <div className="relative flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div>
          <h3 className="font-display text-sm font-bold tracking-wide text-slate-100 flex items-center gap-2">
            {isBaneActiveToday ? (
              <>
                <span>
                  {hasTeamBane ? 'Team Bane Quest Progress' : 'World Bane Quest Progress'}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 text-sky-400 shrink-0" />
                <span>{activeMeta.name} Daily Quest Progress</span>
              </>
            )}
          </h3>
          {isBaneActiveToday && (
            <p className="text-xs text-slate-400 mt-0.5">
              Target: <strong className="text-slate-200">{baneLiftTarget}</strong> completions (25%
              of {priorActive} prior-day active players) to lift the Bane early.
            </p>
          )}
        </div>

        {loadedCount > 0 && (
          <span className="text-xs font-mono text-slate-300">
            <strong className="text-emerald-300">{completedCount}</strong> /{' '}
            {isBaneActiveToday ? baneLiftTarget : totalMembers} Completed
          </span>
        )}
      </div>

      {loadedCount > 0 && (
        <>
          {isBaneActiveToday && (
            <div className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
              <div
                style={{
                  width: `${Math.min(
                    100,
                    (completedCount / Math.max(1, baneLiftTarget)) * 100
                  )}%`,
                }}
                className={`h-full transition-all duration-500 ${completedCount >= baneLiftTarget ? 'bg-emerald-400' : 'bg-rose-400'
                  }`}
              />
            </div>
          )}

          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5 max-h-60 overflow-y-auto custom-scrollbar pr-1">
            {questRows.map((row) => {
              const identity = formatPlayerIdentity(row.realm, profiles);
              return (
                <button
                  key={row.realm.entityId}
                  onClick={() => onSelectPlayer(row.realm)}
                  className={`px-2.5 py-1.5 rounded-lg border text-left text-[11px] transition cursor-pointer space-y-1 ${row.isComplete
                    ? 'bg-emerald-950/25 border-emerald-500/30 hover:border-emerald-500/50'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                    }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-semibold text-slate-100 truncate">
                      {identity.primaryName}
                    </span>
                    {row.isComplete ? (
                      <span className="text-[10px] font-mono font-bold text-emerald-300 inline-flex items-center gap-0.5 shrink-0">
                        <CheckCircle2 className="h-3 w-3" /> Done
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-slate-300 shrink-0">
                        {row.target !== null ? `${row.progress}/${row.target}` : row.progress}
                      </span>
                    )}
                  </div>

                  <div className="h-1 w-full rounded-full bg-slate-900 overflow-hidden">
                    <div
                      style={{ width: `${row.pct}%` }}
                      className={`h-full transition-all duration-500 ${row.isComplete
                        ? 'bg-emerald-400'
                        : row.progress > 0
                          ? 'bg-amber-400'
                          : 'bg-slate-700'
                        }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
};