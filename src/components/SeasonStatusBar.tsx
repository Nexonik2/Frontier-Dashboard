import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Info,
  Users,
  X,
} from 'lucide-react';
import type { GameSummary } from '../types/frontier';
import { formatCountdown, formatNumber } from '../utils/parsers';

interface SeasonStatusBarProps {
  game: GameSummary;
  worldBaneKind: number;
}

const WORLD_BANE_LABELS: Record<number, { title: string; effect: string }> = {
  1: {
    title: 'Blood Moon',
    effect: 'PvE beasts gain +50% combat strength above The Deep.',
  },
  2: {
    title: 'Mist Tide',
    effect: 'Army stamina regenerates at 50% speed above The Deep.',
  },
  3: {
    title: 'Ash Fall',
    effect: 'Realm resource production runs at 50% output.',
  },
};

export const SeasonStatusBar: React.FC<SeasonStatusBarProps> = ({
  game,
  worldBaneKind,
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
  const displayDay = Math.max(0, game.day_index ?? 0) + 1;
  const nextDayHours = Math.round((game.next_day_length || 86400) / 3600);

  return (
    <div
      ref={containerRef}
      className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 sm:px-4 py-2.5 sm:py-3 mb-4 sm:mb-6 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 text-xs"
    >
      {/* Left: Settled Realms | Game Day: Y/50 (Ends in ...) | Next Day Length */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-3 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <Users className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span>
            <strong className="text-slate-100">
              {formatNumber(game.settled_realms_count)}
            </strong>{' '}
            Settled Realms
          </span>
        </span>

        <span className="hidden sm:inline text-slate-700">|</span>

        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <Clock className="h-3.5 w-3.5 text-sky-400 shrink-0" />
          <span>
            Game Day:{' '}
            <strong className="text-slate-100">
              {displayDay}/{game.aspect_race.season_days}
            </strong>{' '}
            <span className="text-slate-400">
              (Ends in{' '}
              <strong className="font-mono text-sky-300">
                {formatCountdown(game.day_ends_at, nowSec)}
              </strong>
              )
            </span>
          </span>
        </span>

        <span className="hidden sm:inline text-slate-700">|</span>

        <span className="text-slate-400 pl-5 sm:pl-0">
          Next Day Length: <strong className="text-slate-200">{nextDayHours}h</strong>
        </span>
      </div>

      {/* Right: World Bane Status & Info Popover */}
      <div className="relative">
        <button
          onClick={() => setBaneOpen((v) => !v)}
          className={`w-full sm:w-auto justify-between sm:justify-start px-3 py-1.5 rounded-lg border inline-flex items-center gap-1.5 font-medium transition cursor-pointer ${
            activeBane
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/20'
              : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {activeBane ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <span>World Bane: {activeBane.title}</span>
              </>
            ) : (
              <>
                <Activity className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>No World Bane</span>
              </>
            )}
          </span>
          <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        </button>

        {baneOpen && (
          <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 mt-2 w-auto sm:w-80 max-w-[calc(100vw-1.5rem)] rounded-xl bg-slate-900 border border-slate-700/90 shadow-2xl p-3.5 sm:p-4 text-left z-40 space-y-2.5">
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