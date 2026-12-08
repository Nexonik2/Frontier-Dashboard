import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Info,
  Trophy,
  X,
} from 'lucide-react';
import type {
  AspectId,
  FrontierDashboardData,
  GameSummary,
  NormalizedRealm,
} from '../types/frontier';
import {
  ASPECT_META,
  formatNumber,
  getTeamBaneStatusByAspect,
} from '../utils/parsers';
import { formatPlayerIdentity, type PlayerProfileMap } from '../utils/identity';
import { AspectEmblem } from './common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from './common/AspectGlow';
import { InfoPopover } from './common/InfoPopover';
import { getGloryTextClass } from './common/OathBadges';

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

  const teamBaneByAspect = useMemo(
    () =>
      getTeamBaneStatusByAspect(
        realms,
        data.priorDayActivity,
        data.teamBaneAspects
      ),
    [realms, data.priorDayActivity, data.teamBaneAspects]
  );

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
      <ArrowDown className="h-3.5 w-3.5 text-[#d4b275]" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-[#d4b275]" />
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6 text-left">
      {/* Faction Realm Balance Bar */}
      <section className="rounded-xl bg-slate-900/90 border border-white/[0.08] p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
          <h2 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
            Faction Balance
          </h2>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] sm:text-xs">
            {aspectStandings.map((st) => (
              <span key={st.id} className="inline-flex items-center gap-1.5 text-slate-300">
                <AspectEmblem aspectId={st.id} size="xs" />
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
          <h2 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
            Hyperstructure Height Race
          </h2>

          <div className="relative shrink-0" ref={triumphsRef}>
            <button
              onClick={() => setTriumphsOpen((v) => !v)}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900 border border-white/[0.08] hover:border-white/[0.18] text-[11px] sm:text-xs text-slate-300 inline-flex items-center gap-1.5 font-medium transition cursor-pointer"
            >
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

        {/* Compact 2x2 Hyperstructure Race Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {aspectStandings.map((st) => {
            const pct = Math.min(100, (st.height / finishHeight) * 100);
            const cardBorderClass = st.isWinner
              ? 'border-emerald-400/75 shadow-[0_0_18px_rgba(52,211,153,0.16)]'
              : st.isLeader
                ? 'border-[#F5C43D]/85 ring-1 ring-[#F5C43D]/35 shadow-[0_0_20px_rgba(245,196,61,0.14)]'
                : st.meta.border;

            return (
              <div
                key={st.id}
                title={st.isLeader && !st.isWinner ? `${st.meta.name} (Leading)` : st.meta.name}
                style={{
                  background: `linear-gradient(135deg, ${st.meta.color}18 0%, rgba(17, 20, 28, 0.94) 58%)`,
                }}
                className={`rounded-xl border ${cardBorderClass} p-3 sm:p-3.5 flex flex-col gap-2.5 transition`}
              >
                {/* Compact Single Header Row: Aspect Emblem + Height | Projected LORDS */}
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AspectEmblem aspectId={st.id} size="lg" showTitle />
                    <div className="font-mono text-sm sm:text-base font-bold text-white truncate">
                      {formatNumber(st.height)}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        / {formatNumber(finishHeight)}
                      </span>
                    </div>
                    {st.isWinner && (
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 inline-flex items-center gap-1 font-bold shrink-0">
                        <Trophy className="h-3 w-3" /> Winner
                      </span>
                    )}
                    {teamBaneByAspect[st.id] && (
                      <span
                        title={
                          teamBaneByAspect[st.id]!.lifted
                            ? `${st.meta.name} Team Bane lifted early (${teamBaneByAspect[st.id]!.completed}/${teamBaneByAspect[st.id]!.target})`
                            : `${st.meta.name} active Team Bane (${teamBaneByAspect[st.id]!.completed}/${teamBaneByAspect[st.id]!.target} quests completed to lift)`
                        }
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                          teamBaneByAspect[st.id]!.lifted
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                            : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        }`}
                      >
                        <span>
                          {teamBaneByAspect[st.id]!.lifted ? 'Bane Lifted' : 'Team Bane'}
                        </span>
                        <span className="font-mono opacity-85">
                          {teamBaneByAspect[st.id]!.completed}/{teamBaneByAspect[st.id]!.target}
                        </span>
                      </span>
                    )}
                  </div>

                  <span
                    className={`text-xs sm:text-[13px] font-mono font-bold shrink-0 ${
                      st.projectedLordsPool > 0
                        ? 'text-[#F5C43D]'
                        : 'text-[#e2c68f]/65 font-medium'
                    }`}
                  >
                    ~{formatNumber(st.projectedLordsPool)} LORDS
                  </span>
                </div>

                {/* Progress Bar + Stage Ticks */}
                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden relative">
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

                  <div className="relative h-3.5 text-[10px] font-mono text-slate-500">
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
                        st.height >= finishHeight ? 'text-[#F5C43D] font-semibold' : ''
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
      <section
        style={getAspectTopBorderStyle(aspectFilter)}
        className="relative rounded-xl bg-slate-900/90 border border-white/[0.08] shadow-sm"
      >
        <AspectTopGlow aspectId={aspectFilter} heightClass="h-16" />
        <div className="relative p-4 sm:p-5 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
              Glory Standings &amp; Estimated Rewards
            </h2>
            <InfoPopover
              title="Estimated LORDS Calculation"
              align="left"
              description={
                hasFinishWinner
                  ? 'Includes Height built (10 LORDS/Height) plus the 100,000 LORDS Victory bonus credited to the finishing Aspect(s). Players need at least 100 Glory to qualify for payout.'
                  : 'Based on Height built so far (10 LORDS/Height). The 100,000 LORDS Victory bonus is credited only to the Aspect that finishes the Hyperstructure. Players need at least 100 Glory to qualify.'
              }
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
            {/* Aspect Filter with Official Emblems */}
            <div className="flex items-center rounded-xl bg-slate-950/90 p-1 border border-white/[0.08] text-xs gap-1 overflow-x-auto no-scrollbar max-w-full">
              <button
                onClick={() => setAspectFilter('ALL')}
                className={`shrink-0 px-3 py-1.5 rounded-lg font-semibold border transition cursor-pointer ${
                  aspectFilter === 'ALL'
                    ? 'bg-white/[0.08] text-slate-100 border-white/25'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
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
                    className={`shrink-0 px-2.5 py-1 rounded-lg font-semibold border transition inline-flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? `${m.badgeBg} ${m.badgeText} ${m.border}`
                        : `border-transparent text-slate-300 opacity-80 hover:opacity-100 hover:bg-slate-900`
                    }`}
                  >
                    <AspectEmblem aspectId={id} size="xs" />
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

        <div className="overflow-x-auto custom-scrollbar rounded-b-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/60 whitespace-nowrap">
                <th className="py-2.5 sm:py-3 px-3 sm:px-4 font-semibold">Player</th>
                <th className="py-2.5 sm:py-3 px-3 sm:px-4 font-semibold text-center">Aspect</th>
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
                    <span>Active Force (Armies · Troops)</span>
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
            <tbody className="divide-y divide-white/[0.06]">
              {filteredRealms.map((realm) => {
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
                    className="hover:bg-white/[0.03] transition cursor-pointer whitespace-nowrap"
                  >
                    <td className="py-3 px-3 sm:px-4">
                      <div className="font-semibold text-slate-100">
                        {identity.primaryName}
                      </div>
                      {identity.subtitle && (
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          {identity.subtitle}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 sm:px-4">
                      <div className="flex items-center justify-center">
                        <AspectEmblem
                          aspectId={realm.aspectId}
                          size="xl"
                          showTitle
                        />
                      </div>
                    </td>

                    <td className="py-3 px-3 sm:px-4 text-slate-300">
                      <span>{realm.tierName}</span>
                      {realm.hasWonder && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#c9a86a]/15 text-[#e8d5b0] border border-[#c9a86a]/30">
                          Wonder
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 sm:px-4">
                      {force && force.armyCount > 0 ? (
                        <div className="inline-flex items-center gap-1.5 font-mono">
                          <span className="text-slate-400">
                            {force.armyCount}/{realm.maxArmies}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="font-semibold text-slate-100">
                            {formatNumber(force.totalTroops)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500">At Home</span>
                      )}
                    </td>

                    <td className="py-3 px-3 sm:px-4 text-right font-mono">
                      <span className={getGloryTextClass(realm.glory)}>
                        {formatNumber(realm.glory, 1)}
                      </span>
                    </td>

                    <td className="py-3 px-3 sm:px-4 text-right font-mono">
                      {eligible ? (
                        <span className="text-[#F5C43D] font-bold">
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