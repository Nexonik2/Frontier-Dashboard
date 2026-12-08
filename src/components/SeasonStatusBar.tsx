import React, { useEffect, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';
import type { AspectId, GameSummary } from '../types/frontier';
import {
  ASPECT_META,
  formatCountdown,
  formatNumber,
  type TeamBaneAspectStatus,
} from '../utils/parsers';
import { AspectEmblem } from './common/AspectEmblem';
import { GameIcon, type GameIconName } from './common/GameIcon';

interface SeasonStatusBarProps {
  game: GameSummary;
  worldBaneKind: number;
  teamBaneStatus?: Partial<Record<AspectId, TeamBaneAspectStatus>>;
}

const WORLD_BANE_LABELS: Record<
  number,
  { title: string; effect: string; icon: GameIconName }
> = {
  1: {
    title: 'Blood Moon',
    effect: 'PvE beasts gain +50% combat strength above The Deep.',
    icon: 'blood-moon',
  },
  2: {
    title: 'Mist Tide',
    effect: 'Army stamina regenerates at 50% speed above The Deep.',
    icon: 'mist-tide',
  },
  3: {
    title: 'Ash Fall',
    effect: 'Realm resource production runs at 50% output.',
    icon: 'ash-fall',
  },
};

export const SeasonStatusBar: React.FC<SeasonStatusBarProps> = ({
  game,
  worldBaneKind,
  teamBaneStatus,
}) => {
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [baneOpen, setBaneOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!baneOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setBaneOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [baneOpen]);

  const activeBane = worldBaneKind > 0 ? WORLD_BANE_LABELS[worldBaneKind] : null;
  const teamBaneList = ([1, 2, 3, 4] as AspectId[])
    .map((id) => teamBaneStatus?.[id])
    .filter((entry): entry is TeamBaneAspectStatus => Boolean(entry));
  const displayDay = Math.max(0, game.day_index ?? 0) + 1;
  const nextDayHours = Math.round((game.next_day_length || 86400) / 3600);

  return (
    <div
      ref={containerRef}
      className="rounded-xl bg-slate-900/90 border border-white/[0.08] px-3 sm:px-4 py-2.5 sm:py-3 mb-2.5 sm:mb-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 text-xs"
    >
      {/* Left: Settled Realms | Game Day: Y/50 (Ends in ...) | Next Day Length */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-3 gap-y-1.5">
        <span className="text-slate-300">
          <strong className="font-mono font-bold text-white">
            {formatNumber(game.settled_realms_count)}
          </strong>{' '}
          Settled Realms
        </span>

        <span className="hidden sm:inline text-slate-700">|</span>

        <span className="text-slate-300">
          Game Day:{' '}
          <strong className="font-mono font-bold text-white">
            {displayDay}/{game.aspect_race.season_days}
          </strong>{' '}
          <span className="text-slate-400">
            (Ends in{' '}
            <strong className="font-mono font-bold text-[#F3D08A]">
              {formatCountdown(game.day_ends_at, nowSec)}
            </strong>
            )
          </span>
        </span>

        <span className="hidden sm:inline text-slate-700">|</span>

        <span className="text-slate-400">
          Next Day Length:{' '}
          <strong className="font-mono text-slate-200">{nextDayHours}h</strong>
        </span>
      </div>

      {/* Right: Team Bane Pills + World Bane Status & Info Popover */}
      <div className="relative flex flex-wrap items-center gap-2">
        {teamBaneList.map((tb) => {
          const meta = ASPECT_META[tb.aspectId];
          return (
            <button
              key={tb.aspectId}
              type="button"
              onClick={() => setBaneOpen((v) => !v)}
              title={
                tb.lifted
                  ? `${meta.name} Team Bane lifted early (${tb.completed}/${tb.target})`
                  : `${meta.name} active Team Bane (${tb.completed}/${tb.target} quests completed to lift)`
              }
              className={`px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1.5 font-medium transition cursor-pointer ${
                tb.lifted
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/22'
              }`}
            >
              <AspectEmblem aspectId={tb.aspectId} size="xs" />
              <span>
                {tb.lifted ? `${meta.name} Lifted` : `Team Bane: ${meta.name}`}
              </span>
              <span className="font-mono text-[11px] opacity-85">
                {tb.completed}/{tb.target}
              </span>
            </button>
          );
        })}

        <button
          onClick={() => setBaneOpen((v) => !v)}
          className={`w-full sm:w-auto justify-between sm:justify-start px-3 py-1.5 rounded-lg border inline-flex items-center gap-1.5 font-medium transition cursor-pointer ${
            activeBane
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/20'
              : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {activeBane ? (
              <>
                <GameIcon name={activeBane.icon} size="xs" />
                <span>World Bane: {activeBane.title}</span>
              </>
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-400/75 shrink-0" />
                <span>No World Bane</span>
              </>
            )}
          </span>
          <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        </button>

        {baneOpen && (
          <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-full mt-2 w-auto sm:w-80 max-w-[calc(100vw-1.5rem)] rounded-xl bg-slate-900 border border-slate-700/90 shadow-2xl p-3.5 sm:p-4 text-left z-40 space-y-2.5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-xs font-bold text-slate-100">
                {activeBane ? `Active World Bane: ${activeBane.title}` : 'Normal World Conditions'}
              </span>
              <button
                onClick={() => setBaneOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {activeBane
                ? activeBane.effect
                : 'No World Bane occurs during the season’s first 3 days; each clear day thereafter raises next-day odds by +10%.'}
            </p>

            {teamBaneList.length > 0 && (
              <div className="p-2.5 rounded-lg bg-rose-950/30 border border-rose-500/30 space-y-1.5">
                <div className="text-[11px] font-semibold text-rose-200">
                  Active Team Bane{teamBaneList.length > 1 ? 's' : ''} Today
                </div>
                {teamBaneList.map((tb) => {
                  const meta = ASPECT_META[tb.aspectId];
                  return (
                    <div
                      key={tb.aspectId}
                      className="flex items-center justify-between text-[11px]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <AspectEmblem aspectId={tb.aspectId} size="xs" />
                        <span className={`font-semibold ${meta.badgeText}`}>
                          {meta.name}
                        </span>
                      </span>
                      <span
                        className={`font-mono ${
                          tb.lifted ? 'text-emerald-300' : 'text-rose-200'
                        }`}
                      >
                        {tb.completed}/{tb.target} {tb.lifted ? '· Lifted' : 'quests'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
              <strong className="text-slate-200">Lifting a Bane:</strong> On Bane days, Bane
              Quests replace Daily Quests. Once <strong className="text-slate-200">25%</strong> of
              an Aspect&apos;s prior-day active players finish the quest, the debuff lifts early
              and pays the daily reward a second time.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};