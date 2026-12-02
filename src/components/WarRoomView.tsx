import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  Coins,
  Info,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import type {
  AspectId,
  FrontierDashboardData,
  GameSummary,
  NormalizedRealm,
} from '../types/frontier';
import { ASPECT_META, formatNumber } from '../utils/parsers';
import { formatPlayerIdentity, type PlayerProfileMap } from '../utils/identity';

interface WarRoomViewProps {
  data: FrontierDashboardData;
  profiles: PlayerProfileMap;
  onInspectPlayer: (realm: NormalizedRealm) => void;
}

type SortField = 'glory' | 'tier' | 'troops';
type SortDirection = 'desc' | 'asc';

const STAGE_TICKS = [
  { pct: 20, height: 2000, label: '2k' },
  { pct: 40, height: 4000, label: '4k' },
  { pct: 60, height: 6000, label: '6k' },
  { pct: 80, height: 8000, label: '8k' },
];

const TRIUMPH_STAGES = [
  { height: '2,000', name: 'Clear Mist', perk: '2× discovery rate when revealing tiles' },
  { height: '4,000', name: 'Second Wind', perk: '2× stamina regeneration speed' },
  { height: '6,000', name: 'Pale Moon', perk: 'PvE beasts reduced to 50% strength' },
  { height: '8,000', name: 'Spoils', perk: '2× loot from cleared sites' },
  {
    height: '10,000',
    name: 'Victory',
    perk: 'Ends season & awards 100,000 LORDS bonus only to finishing Aspect(s) (split if tied on same tick)',
  },
];

function resolveFinishWinners(
  rawWinner: GameSummary['aspect_race']['winner'],
  standings: Array<{ id: AspectId; height: number }>,
  finishHeight: number
): Set<AspectId> {
  const winners = new Set<AspectId>();

  const tryAdd = (val: unknown) => {
    if (val === null || val === undefined || val === '') return;
    const num = Number(val);
    if (num >= 1 && num <= 4 && Number.isInteger(num)) {
      winners.add(num as AspectId);
      return;
    }
    if (typeof val === 'string') {
      const lower = val.trim().toLowerCase();
      for (const id of [1, 2, 3, 4] as AspectId[]) {
        if (ASPECT_META[id].name.toLowerCase() === lower) {
          winners.add(id);
        }
      }
    }
  };

  if (Array.isArray(rawWinner)) {
    rawWinner.forEach(tryAdd);
  } else {
    tryAdd(rawWinner);
  }

  if (winners.size === 0 && finishHeight > 0) {
    for (const st of standings) {
      if (st.height >= finishHeight) {
        winners.add(st.id);
      }
    }
  }

  return winners;
}

export const WarRoomView: React.FC<WarRoomViewProps> = ({
  data,
  profiles,
  onInspectPlayer,
}) => {
  const [aspectFilter, setAspectFilter] = useState<AspectId | 'ALL'>('ALL');
  const [onlyEligible, setOnlyEligible] = useState(false);
  const [sortBy, setSortBy] = useState<SortField>('glory');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [triumphsOpen, setTriumphsOpen] = useState(false);
  const triumphsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!triumphsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (triumphsRef.current && !triumphsRef.current.contains(e.target as Node)) {
        setTriumphsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [triumphsOpen]);

  const { game, realms, armies } = data;
  const finishHeight = game.aspect_race.finish_height || 10000;

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  };

  const forceByRealm = useMemo(() => {
    const map = new Map<string, { armyCount: number; totalTroops: number }>();
    for (const army of armies) {
      const prev = map.get(army.realmEntityId) ?? { armyCount: 0, totalTroops: 0 };
      prev.armyCount += 1;
      prev.totalTroops += army.troops;
      map.set(army.realmEntityId, prev);
    }
    return map;
  }, [armies]);

  const aspectStandings = useMemo(() => {
    const list = ([1, 2, 3, 4] as AspectId[]).map((id) => {
      const height = Number(game.aspect_race.heights[String(id)] ?? 0);
      const members = Number(game.aspect_members[String(id)] ?? 0);
      const eligibleGlory = realms
        .filter((r) => r.aspectId === id && r.glory >= 100)
        .reduce((acc, r) => acc + r.glory, 0);

      return { id, meta: ASPECT_META[id], height, members, eligibleGlory };
    });

    const totalMembers = list.reduce((sum, item) => sum + item.members, 0);
    const maxHeight = list.reduce((max, item) => Math.max(max, item.height), 0);
    const leaders = maxHeight > 0 ? list.filter((item) => item.height === maxHeight) : [];
    const leaderIds = new Set(leaders.map((l) => l.id));

    // Release 38: The 100,000 LORDS Victory bonus is credited ONLY to the Aspect(s)
    // that actually finish the Hyperstructure (via aspect_race.winner or reaching finishHeight),
    // never to whichever Aspect merely leads in Height mid-season.
    const finishWinners = resolveFinishWinners(
      game.aspect_race.winner,
      list,
      finishHeight
    );
    const finishBonusPerWinner =
      finishWinners.size > 0 ? 100_000 / finishWinners.size : 0;

    return list.map((item) => {
      const buildLords = Math.min(100_000, item.height * 10);
      const isWinner = finishWinners.has(item.id);
      const isLeader = leaderIds.has(item.id);
      const finishBonus = isWinner ? finishBonusPerWinner : 0;
      const memberSharePct = totalMembers > 0 ? (item.members / totalMembers) * 100 : 25;
      return {
        ...item,
        memberSharePct,
        isWinner,
        isLeader,
        finishBonus,
        projectedLordsPool: buildLords + finishBonus,
      };
    });
  }, [game, realms, finishHeight]);

  const hasFinishWinner = useMemo(
    () => aspectStandings.some((st) => st.isWinner),
    [aspectStandings]
  );

  const standingByAspect = useMemo(() => {
    const map = new Map<AspectId, (typeof aspectStandings)[0]>();
    aspectStandings.forEach((s) => map.set(s.id, s));
    return map;
  }, [aspectStandings]);

  const filteredRealms = useMemo(() => {
    const dir = sortDir === 'desc' ? 1 : -1;
    return realms
      .filter((r) => (aspectFilter === 'ALL' ? true : r.aspectId === aspectFilter))
      .filter((r) => (onlyEligible ? r.glory >= 100 : true))
      .sort((a, b) => {
        if (sortBy === 'tier') {
          if (b.level !== a.level) return (b.level - a.level) * dir;
          if (b.glory !== a.glory) return b.glory - a.glory;
          return a.realmId - b.realmId;
        }
        if (sortBy === 'troops') {
          const tA = forceByRealm.get(a.entityId)?.totalTroops ?? 0;
          const tB = forceByRealm.get(b.entityId)?.totalTroops ?? 0;
          if (tB !== tA) return (tB - tA) * dir;
          return a.realmId - b.realmId;
        }
        if (b.glory !== a.glory) return (b.glory - a.glory) * dir;
        if (b.level !== a.level) return b.level - a.level;
        return a.realmId - b.realmId;
      });
  }, [realms, aspectFilter, onlyEligible, sortBy, sortDir, forceByRealm]);

  const renderSortIcon = (field: SortField) => {
    if (sortBy !== field) return <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="h-3.5 w-3.5 text-sky-400" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-sky-400" />
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6 text-left">
      {/* Faction Realm Balance Bar */}
      <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Faction Balance
          </span>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] sm:text-xs">
            {aspectStandings.map((st) => (
              <span key={st.id} className="inline-flex items-center gap-1.5 text-slate-300">
                <span className={`h-2.5 w-2.5 rounded-xs shrink-0 ${st.meta.barFill}`} />
                <strong className={st.meta.badgeText}>{st.meta.name}:</strong>
                <span className="font-mono">
                  {st.members} ({st.memberSharePct.toFixed(0)}%)
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden flex gap-0.5">
          {aspectStandings.map((st) => (
            <div
              key={st.id}
              style={{ width: `${st.memberSharePct}%` }}
              className={`h-full ${st.meta.barFill} transition-all duration-500`}
            />
          ))}
        </div>
      </section>

      {/* Hyperstructure Race Section + Contextual Stage Triumphs Helper */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Hyperstructure Height Race
          </h2>

          <div className="relative shrink-0" ref={triumphsRef}>
            <button
              onClick={() => setTriumphsOpen((v) => !v)}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-[11px] sm:text-xs text-slate-300 inline-flex items-center gap-1.5 font-medium transition cursor-pointer"
            >
              <Award className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>Stage Triumphs</span>
              <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            </button>

            {triumphsOpen && (
              <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 mt-2 w-auto sm:w-96 max-w-[calc(100vw-1.5rem)] rounded-xl bg-slate-900 border border-slate-700/90 shadow-2xl p-3.5 sm:p-4 text-left z-40 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-slate-100">
                    Hyperstructure Stage Milestones
                  </span>
                  <button
                    onClick={() => setTriumphsOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="text-[11px] text-slate-400">
                  Crossing each 2,000-height stage unlocks a team-wide buff above The Deep on the following Game Day:
                </p>

                <div className="space-y-1.5">
                  {TRIUMPH_STAGES.map((s) => (
                    <div
                      key={s.height}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2 p-2 rounded-lg bg-slate-950/80 border border-slate-800/80 text-[11px]"
                    >
                      <div className="shrink-0">
                        <span className="font-mono font-bold text-amber-300">{s.height}</span>
                        <span className="text-slate-500 mx-1.5">•</span>
                        <strong className="text-slate-200">{s.name}</strong>
                      </div>
                      <span className="text-slate-400 sm:text-right">{s.perk}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 2x2 Hyperstructure Race Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          {aspectStandings.map((st) => {
            const pct = Math.min(100, (st.height / finishHeight) * 100);
            return (
              <div
                key={st.id}
                className={`rounded-xl bg-slate-900/90 border ${st.meta.border} p-3.5 sm:p-4 flex flex-col justify-between gap-3.5 shadow-sm`}
              >
                {/* Top Row: Left-most Leader Pill + Aspect Title + Realms Pill | Top-Right LORDS */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {st.isWinner ? (
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 inline-flex items-center gap-1 font-bold">
                        <Trophy className="h-3 w-3" /> Winner
                      </span>
                    ) : (
                      st.isLeader && (
                        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 inline-flex items-center gap-1 font-bold">
                          <Trophy className="h-3 w-3" /> Leader
                        </span>
                      )
                    )}
                    <span className={`text-sm sm:text-base font-bold ${st.meta.badgeText}`}>
                      {st.meta.name}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-950/80 border border-slate-800 text-slate-300 font-medium">
                      {st.members} Realms
                    </span>
                  </div>

                  <div className="text-[11px] sm:text-xs font-mono text-amber-300/90 inline-flex items-center gap-1">
                    <Coins className="h-3.5 w-3.5 shrink-0" />
                    <span>~{formatNumber(st.projectedLordsPool)} LORDS</span>
                  </div>
                </div>

                {/* Unified Height Readout Directly Coupled to Its Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Height
                    </span>
                    <div className="font-mono text-sm sm:text-base font-bold text-slate-100">
                      {formatNumber(st.height)}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        / {formatNumber(finishHeight)}
                      </span>
                    </div>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden relative">
                    <div
                      className={`h-full ${st.meta.barFill} transition-all duration-500`}
                      style={{ width: `${pct}%` }}
                    />
                    {STAGE_TICKS.map((m) => (
                      <div
                        key={m.height}
                        className="absolute top-0 bottom-0 w-px bg-slate-950/90"
                        style={{ left: `${m.pct}%` }}
                      />
                    ))}
                  </div>

                  <div className="relative h-4 text-[10px] sm:text-[11px] font-mono text-slate-500">
                    {STAGE_TICKS.map((m) => (
                      <span
                        key={m.height}
                        style={{ left: `${m.pct}%` }}
                        className={`absolute -translate-x-1/2 ${
                          st.height >= m.height ? 'text-emerald-400 font-semibold' : ''
                        }`}
                      >
                        {m.label}
                      </span>
                    ))}
                    <span
                      className={`absolute right-0 ${
                        st.height >= finishHeight ? 'text-amber-300 font-semibold' : ''
                      }`}
                    >
                      10k
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Aspect Glory Standings Table */}
      <section className="rounded-xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-sm">
        <div className="p-3.5 sm:p-5 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-100">
              Glory Standings & Estimated LORDS
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {hasFinishWinner
                ? 'Includes Height built (10 LORDS/Height) + 100,000 LORDS Victory bonus to the finishing Aspect.'
                : 'Based on Height built so far (10 LORDS/Height); the 100,000 LORDS Victory bonus is credited only to the Aspect that finishes the Hyperstructure.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
            {/* Color-Matched Aspect Filter */}
            <div className="flex items-center rounded-lg bg-slate-950 p-1 border border-slate-800 text-xs gap-1 overflow-x-auto no-scrollbar max-w-full">
              <button
                onClick={() => setAspectFilter('ALL')}
                className={`shrink-0 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  aspectFilter === 'ALL'
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All
              </button>
              {([1, 2, 3, 4] as AspectId[]).map((id) => {
                const m = ASPECT_META[id];
                const isSelected = aspectFilter === id;
                return (
                  <button
                    key={id}
                    onClick={() => setAspectFilter(id)}
                    className={`shrink-0 px-2.5 py-1 rounded-md font-medium border transition inline-flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? `${m.badgeBg} ${m.badgeText} ${m.border}`
                        : `border-transparent ${m.badgeText} opacity-75 hover:opacity-100 hover:bg-slate-900`
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${m.barFill}`} />
                    <span>{m.name}</span>
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => setOnlyEligible((v) => !v)}
              className={`self-start sm:self-auto shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                onlyEligible
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              ≥ 100 Glory Only
            </button>
          </div>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/60 whitespace-nowrap">
                <th className="py-2.5 sm:py-3 px-3 sm:px-4 font-semibold">Player</th>
                <th className="py-2.5 sm:py-3 px-3 sm:px-4 font-semibold">Aspect</th>
                <th className="py-2.5 sm:py-3 px-3 sm:px-4 font-semibold">
                  <button
                    onClick={() => handleSort('tier')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-200 cursor-pointer"
                  >
                    <span>Realm Tier</span>
                    {renderSortIcon('tier')}
                  </button>
                </th>
                <th className="py-2.5 sm:py-3 px-3 sm:px-4 font-semibold">
                  <button
                    onClick={() => handleSort('troops')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-200 cursor-pointer"
                  >
                    <span>Active Force</span>
                    {renderSortIcon('troops')}
                  </button>
                </th>
                <th className="py-2.5 sm:py-3 px-3 sm:px-4 font-semibold text-right">
                  <button
                    onClick={() => handleSort('glory')}
                    className="inline-flex items-center justify-end gap-1.5 hover:text-slate-200 cursor-pointer ml-auto"
                  >
                    <span>Season Glory</span>
                    {renderSortIcon('glory')}
                  </button>
                </th>
                <th className="py-2.5 sm:py-3 px-3 sm:px-4 font-semibold text-right">Est. LORDS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredRealms.map((realm) => {
                const meta = ASPECT_META[realm.aspectId];
                const identity = formatPlayerIdentity(realm, profiles);
                const st = standingByAspect.get(realm.aspectId);
                const force = forceByRealm.get(realm.entityId);
                const eligible = realm.glory >= 100;
                const estLords =
                  eligible && st && st.eligibleGlory > 0
                    ? (realm.glory / st.eligibleGlory) * st.projectedLordsPool
                    : 0;

                return (
                  <tr
                    key={realm.entityId}
                    onClick={() => onInspectPlayer(realm)}
                    className="hover:bg-slate-800/50 transition cursor-pointer whitespace-nowrap"
                  >
                    <td className="py-2.5 sm:py-3 px-3 sm:px-4">
                      <div className="font-semibold text-slate-100">
                        {identity.primaryName}
                      </div>
                      {identity.subtitle && (
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          {identity.subtitle}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 sm:py-3 px-3 sm:px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${meta.badgeBg} ${meta.badgeText} ${meta.border}`}
                      >
                        {meta.name}
                      </span>
                    </td>

                    <td className="py-2.5 sm:py-3 px-3 sm:px-4 text-slate-300">
                      <span>{realm.tierName}</span>
                      {realm.hasWonder && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          Wonder
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 sm:py-3 px-3 sm:px-4">
                      {force && force.armyCount > 0 ? (
                        <div className="inline-flex items-center gap-1.5 text-slate-200">
                          <Swords className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                          <span className="font-mono">
                            {force.armyCount}/{realm.maxArmies}
                          </span>
                          <span className="text-slate-500">•</span>
                          <span className="font-mono text-slate-300">
                            {formatNumber(force.totalTroops)} troops
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500">At Home</span>
                      )}
                    </td>

                    <td className="py-2.5 sm:py-3 px-3 sm:px-4 text-right font-mono">
                      <span className={eligible ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                        {formatNumber(realm.glory, 1)}
                      </span>
                      {eligible && (
                        <Award className="inline h-3.5 w-3.5 text-emerald-400 ml-1" />
                      )}
                    </td>

                    <td className="py-2.5 sm:py-3 px-3 sm:px-4 text-right font-mono">
                      {eligible ? (
                        <span className="text-amber-300 font-semibold">
                          {formatNumber(estLords, 1)} LORDS
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          Needs {formatNumber(Math.max(0, 100 - realm.glory), 0)} more Glory
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};