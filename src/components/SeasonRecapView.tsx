import React, { useEffect, useMemo, useState } from 'react';
import { Crown } from 'lucide-react';
import type { AspectId } from '../types/frontier';
import {
  fetchSeasonRecapData,
  type RecapAspectSummary,
  type RecapPlayerRow,
  type SeasonRecapData,
} from '../types/recap';
import { canonicalAddress, type PlayerProfileMap } from '../utils/identity';
import { ASPECT_META, formatNumber } from '../utils/parsers';
import { AspectEmblem } from './common/AspectEmblem';
import { GameIcon, type GameIconName } from './common/GameIcon';
import { InfoPopover, type InfoPopoverDetail } from './common/InfoPopover';
import { DailyDeepRewardsChart } from './recap/DailyDeepRewardsChart';
import {
  DailySeriesBarChart,
  type DailyBarDayPoint,
  type DailyBarSeriesDef,
} from './recap/DailySeriesBarChart';
import { RecapHallOfFame } from './recap/RecapHallOfFame';
import { RecapMetaAnalytics } from './recap/RecapMetaAnalytics';
import { RecapPlayerDrawer } from './recap/RecapPlayerDrawer';
import { RecapPlayersTable } from './recap/RecapPlayersTable';
import { RecapRetentionSection } from './recap/RecapRetentionSection';
import {
  SeasonTimelineChart,
  type TimelineSeriesDef,
} from './recap/SeasonTimelineChart';

interface SeasonRecapViewProps {
  profiles: PlayerProfileMap;
}

type LedgerBarMetric =
  | 'heartHours'
  | 'realms'
  | 'pvpKilled'
  | 'pveKilled'
  | 'troopsRecruited'
  | 'deepGuardTroops'
  | 'questsCompleted'
  | 'teamBanesDealt';

const LEDGER_BAR_OPTIONS: ReadonlyArray<{
  key: LedgerBarMetric;
  label: string;
  format: (a: RecapAspectSummary) => string;
  getRaw: (a: RecapAspectSummary) => number;
}> = [
    {
      key: 'heartHours',
      label: 'Heart Held',
      format: (a) => `${a.heartHours.toFixed(1)}h`,
      getRaw: (a) => a.heartHours,
    },
    {
      key: 'realms',
      label: 'Settled Realms',
      format: (a) => formatNumber(a.realms),
      getRaw: (a) => a.realms,
    },
    {
      key: 'pvpKilled',
      label: 'PvP Slain',
      format: (a) => formatNumber(a.pvpKilled),
      getRaw: (a) => a.pvpKilled,
    },
    {
      key: 'pveKilled',
      label: 'PvE Slain',
      format: (a) => formatNumber(a.pveKilled),
      getRaw: (a) => a.pveKilled,
    },
    {
      key: 'troopsRecruited',
      label: 'Troops Deployed',
      format: (a) => formatNumber(a.troopsRecruited),
      getRaw: (a) => a.troopsRecruited,
    },
    {
      key: 'deepGuardTroops',
      label: 'Deep Guards',
      format: (a) => formatNumber(a.deepGuardTroops),
      getRaw: (a) => a.deepGuardTroops,
    },
    {
      key: 'questsCompleted',
      label: 'Quests',
      format: (a) => formatNumber(a.questsCompleted),
      getRaw: (a) => a.questsCompleted,
    },
    {
      key: 'teamBanesDealt',
      label: 'Team Banes Sent',
      format: (a) => formatNumber(a.teamBanesDealt),
      getRaw: (a) => a.teamBanesDealt,
    },
  ];

const DEEP_START_CALLOUT: InfoPopoverDetail = {
  label: 'Why does this start on Day 4?',
  text: 'Realms had to upgrade their Castles before anyone could enter The Deep on Day 4. Leading zero hours from Days 1–3 are trimmed so the chart focuses on active Deep competition.',
};

const TIMELINE_MARKER_DETAILS: InfoPopoverDetail[] = [
  {
    label: 'Deep Expansion (D14*)',
    text: 'Gold diamond on a vertical reset line marks when enough Realms enter The Deep in one Game Day to permanently expand the Deep map from 13 sites (2 rings) to 25 sites (3 rings) — triggered on Day 14 in Season 1.',
  },
  {
    label: 'World Bane',
    text: 'Amber dot on a reset line marks a server-wide debuff rolled for that Game Day (e.g., Mist Tide on Day 6).',
  },
];

const WORLD_BANE_META: Record<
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

const ASPECT_IDS: readonly AspectId[] = [1, 2, 3, 4];

function buildCumulative(arr: number[]): number[] {
  const out = new Array<number>(arr.length);
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    sum += arr[i] ?? 0;
    out[i] = sum;
  }
  return out;
}

export const SeasonRecapView: React.FC<SeasonRecapViewProps> = ({ profiles }) => {
  const [recap, setRecap] = useState<SeasonRecapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [advancedMode, setAdvancedMode] = useState(true);
  const [inspectedWallet, setInspectedWallet] = useState<string | null>(null);

  // Advanced chart & ledger controls
  const [ledgerMetric, setLedgerMetric] = useState<LedgerBarMetric>('heartHours');
  const [warfareScope, setWarfareScope] = useState<'all' | 'players'>('all');
  const [warfareScale, setWarfareScale] = useState<'cumulative' | 'daily'>('cumulative');
  const [recruitScale, setRecruitScale] = useState<'cumulative' | 'daily'>('cumulative');
  const [tierChartMode, setTierChartMode] = useState<'stacked-area' | 'line'>('stacked-area');

  useEffect(() => {
    let cancelled = false;
    fetchSeasonRecapData()
      .then((d) => {
        if (!cancelled) {
          setRecap(d);
          setErrorMsg(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load Season 1 Recap data.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const playerByWallet = useMemo(() => {
    const map = new Map<string, RecapPlayerRow>();
    if (!recap) return map;
    for (const p of recap.players) {
      const key = canonicalAddress(p.wallet);
      const prev = map.get(key);
      if (!prev || p.glory > prev.glory) {
        map.set(key, p);
      }
    }
    return map;
  }, [recap]);

  const inspectedPlayer = inspectedWallet
    ? playerByWallet.get(canonicalAddress(inspectedWallet)) ?? null
    : null;

  const handleSelectWallet = (wallet: string) => {
    const key = canonicalAddress(wallet);
    if (playerByWallet.has(key)) {
      setInspectedWallet(wallet);
    }
  };

  const chartBundles = useMemo(() => {
    if (!recap) return null;
    const pts = recap.hourlySeries;

    const heightSeries: TimelineSeriesDef[] = ASPECT_IDS.map((id) => ({
      key: `h-${id}`,
      label: ASPECT_META[id].name,
      color: ASPECT_META[id].color,
      aspectId: id,
      values: pts.map((p) => p.heights[String(id)] ?? 0),
    }));

    const realmsSeries: TimelineSeriesDef[] = ASPECT_IDS.map((id) => ({
      key: `r-${id}`,
      label: ASPECT_META[id].name,
      color: ASPECT_META[id].color,
      aspectId: id,
      values: pts.map((p) => p.realmsCum[String(id)] ?? 0),
    }));

    const pveBeastsHourly = pts.map(
      (p) => p.pveBeastsSlain ?? Math.round(p.troopsSlainPve * 0.8)
    );
    const pvePlayerLostHourly = pts.map(
      (p) =>
        p.pvePlayerLost ??
        Math.max(0, p.troopsSlainPve - Math.round(p.troopsSlainPve * 0.8))
    );
    const pvpPlayerHourly = pts.map((p) => p.pvpPlayerSlain ?? p.troopsSlainPvp);

    const warfareSeries: TimelineSeriesDef[] = [
      ...(warfareScope === 'all'
        ? [
          {
            key: 'pve-beasts',
            label: 'PvE Beasts Slain',
            color: '#c9a86a',
            values: buildCumulative(pveBeastsHourly),
          },
        ]
        : []),
      {
        key: 'pve-player',
        label: 'Player Losses (PvE)',
        color: '#38bdf8',
        values: buildCumulative(pvePlayerLostHourly),
      },
      {
        key: 'pvp-player',
        label: 'Player Losses (PvP)',
        color: '#E53E3E',
        values: buildCumulative(pvpPlayerHourly),
      },
    ];

    const kHourly = pts.map((p) => p.troopsRecruited.Knight);
    const aHourly = pts.map((p) => p.troopsRecruited.Archer);
    const sHourly = pts.map((p) => p.troopsRecruited.Scout);
    const recruitSeries: TimelineSeriesDef[] = [
      {
        key: 'Knight',
        label: 'Knights',
        color: '#c8964e',
        values: buildCumulative(kHourly),
      },
      {
        key: 'Archer',
        label: 'Archers',
        color: '#5d8aa8',
        values: buildCumulative(aHourly),
      },
      {
        key: 'Scout',
        label: 'Scouts',
        color: '#6e9e77',
        values: buildCumulative(sHourly),
      },
    ];

    // Per-Game-Day aggregates for clean non-spiky Daily Bar view
    const dayBucketMap = new Map<
      number,
      {
        pveBeasts: number;
        pvePlayer: number;
        pvpPlayer: number;
        Knight: number;
        Archer: number;
        Scout: number;
      }
    >();
    for (const dr of recap.dailyResets) {
      dayBucketMap.set(dr.day, {
        pveBeasts: 0,
        pvePlayer: 0,
        pvpPlayer: 0,
        Knight: 0,
        Archer: 0,
        Scout: 0,
      });
    }
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      let b = dayBucketMap.get(p.day);
      if (!b) {
        b = { pveBeasts: 0, pvePlayer: 0, pvpPlayer: 0, Knight: 0, Archer: 0, Scout: 0 };
        dayBucketMap.set(p.day, b);
      }
      b.pveBeasts += pveBeastsHourly[i] ?? 0;
      b.pvePlayer += pvePlayerLostHourly[i] ?? 0;
      b.pvpPlayer += pvpPlayerHourly[i] ?? 0;
      b.Knight += p.troopsRecruited.Knight;
      b.Archer += p.troopsRecruited.Archer;
      b.Scout += p.troopsRecruited.Scout;
    }

    const sortedDayNums = [...dayBucketMap.keys()].sort((a, b) => a - b);
    const dailyWarfareDays: DailyBarDayPoint[] = sortedDayNums.map((day) => {
      const b = dayBucketMap.get(day)!;
      return {
        day,
        values: {
          'pve-beasts': b.pveBeasts,
          'pve-player': b.pvePlayer,
          'pvp-player': b.pvpPlayer,
        },
      };
    });
    const dailyWarfareBarSeries: DailyBarSeriesDef[] = [
      ...(warfareScope === 'all'
        ? [{ key: 'pve-beasts', label: 'PvE Beasts Slain', color: '#c9a86a' }]
        : []),
      { key: 'pve-player', label: 'Player Losses (PvE)', color: '#38bdf8' },
      { key: 'pvp-player', label: 'Player Losses (PvP)', color: '#E53E3E' },
    ];

    const dailyRecruitDays: DailyBarDayPoint[] = sortedDayNums.map((day) => {
      const b = dayBucketMap.get(day)!;
      return {
        day,
        values: {
          Knight: b.Knight,
          Archer: b.Archer,
          Scout: b.Scout,
        },
      };
    });
    const dailyRecruitBarSeries: DailyBarSeriesDef[] = [
      { key: 'Knight', label: 'Knights', color: '#c8964e' },
      { key: 'Archer', label: 'Archers', color: '#5d8aa8' },
      { key: 'Scout', label: 'Scouts', color: '#6e9e77' },
    ];

    const tierSeries: TimelineSeriesDef[] = [
      {
        key: 't0',
        label: 'Settlement',
        color: '#64748b',
        values: pts.map((p) => p.tiersCum[0] ?? 0),
      },
      {
        key: 't1',
        label: 'City',
        color: '#38bdf8',
        values: pts.map((p) => p.tiersCum[1] ?? 0),
      },
      {
        key: 't2',
        label: 'Kingdom',
        color: '#a864f5',
        values: pts.map((p) => p.tiersCum[2] ?? 0),
      },
      {
        key: 't3',
        label: 'Empire',
        color: '#F5C43D',
        values: pts.map((p) => p.tiersCum[3] ?? 0),
      },
    ];

    return {
      heightSeries,
      realmsSeries,
      warfareSeries,
      recruitSeries,
      dailyWarfareDays,
      dailyWarfareBarSeries,
      dailyRecruitDays,
      dailyRecruitBarSeries,
      tierSeries,
    };
  }, [recap, warfareScope]);

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">
        Loading Season 1 historical archive…
      </div>
    );
  }

  if (errorMsg || !recap || !chartBundles) {
    return (
      <div className="p-6 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 text-center">
        {errorMsg ?? 'Season 1 Recap archive is not available yet.'}
      </div>
    );
  }

  const rankedByHeight = [...recap.aspects].sort(
    (a, b) => b.height - a.height || b.glory - a.glory
  );
  const rankedByGlory = [...recap.aspects].sort(
    (a, b) => b.glory - a.glory || b.height - a.height
  );
  const maxGlory = Math.max(1, rankedByGlory[0]?.glory ?? 1);

  const leaderAspect = rankedByHeight[0];
  const primaryWinnerId: AspectId =
    recap.game.winnerAspects[0] ?? leaderAspect.aspectId;
  const primaryWinnerMeta = ASPECT_META[primaryWinnerId];

  const totalExplores = recap.aspects.reduce((s, a) => s + a.explores, 0);
  const totalBattles = recap.aspects.reduce(
    (s, a) => s + a.pveBattles + a.pvpBattles,
    0
  );
  const totalPlayerLosses = recap.aspects.reduce((s, a) => s + a.troopsLost, 0);
  const totalBeastsSlain = recap.aspects.reduce((s, a) => s + a.pveKilled, 0);
  const totalRecruited = recap.aspects.reduce((s, a) => s + a.troopsRecruited, 0);

  const activeLedgerOption =
    LEDGER_BAR_OPTIONS.find((o) => o.key === ledgerMetric) ?? LEDGER_BAR_OPTIONS[0];
  const rankedByLedgerMetric = [...recap.aspects].sort(
    (a, b) => activeLedgerOption.getRaw(b) - activeLedgerOption.getRaw(a) || b.height - a.height
  );
  const maxLedgerVal = Math.max(
    1,
    rankedByLedgerMetric[0] ? activeLedgerOption.getRaw(rankedByLedgerMetric[0]) : 1
  );
  const totalLedgerVal = recap.aspects.reduce(
    (sum, a) => sum + activeLedgerOption.getRaw(a),
    0
  );

  return (
    <div className="space-y-4 sm:space-y-5 text-left">
      {/* Inline Section Header + Simple/Advanced Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-0.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-slate-100 truncate">
            Season {recap.game.seasonNumber} Recap
          </h2>
          <InfoPopover
            title="Historical Archive Index"
            align="left"
            description="Aggregates every BattleEvent, StoryEvent, player snapshot, Oath loadout, Research tree, and hourly Starknet archive state change. Toggle Advanced View for Civilization-style 1-hour resolution timelines with daily reset markers and the full player ledger."
          />
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={advancedMode}
          onClick={() => setAdvancedMode((v) => !v)}
          className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2.5 transition cursor-pointer shrink-0 ${advancedMode
            ? 'bg-[#c9a86a]/12 border-[#c9a86a]/55 text-[#F3D08A]'
            : 'bg-slate-900/90 border-slate-800 hover:border-slate-700 text-slate-300'
            }`}
        >
          <span>{advancedMode ? 'Advanced View' : 'Simple View'}</span>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-4 w-7 items-center rounded-full border transition-colors shrink-0 ${advancedMode
              ? 'bg-[#c9a86a]/85 border-[#F3D08A]/70'
              : 'bg-slate-800 border-slate-700'
              }`}
          >
            <span
              className={`inline-block h-3 w-3 rounded-full transition-transform duration-200 ${advancedMode
                ? 'translate-x-3.5 bg-slate-950'
                : 'translate-x-0.5 bg-slate-400'
                }`}
            />
          </span>
        </button>
      </div>

      {/* Neutral Server Overview Hero */}
      <section className="relative rounded-xl bg-slate-900/90 border border-slate-800 border-t-[#c9a86a]/60 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-display text-lg sm:text-xl font-bold text-slate-100">
              {recap.game.isFinished
                ? 'Final Standings & Server Totals'
                : 'Mid-Season Standings & Server Totals'}
            </h3>
            <p className="text-xs text-slate-400">
              {recap.hourlySeries.length} hourly snapshots across {recap.dailyResets.length} Game Days ·{' '}
              {formatNumber(recap.game.eventsIndexed)} onchain events indexed.
            </p>
          </div>

          {/* Compact Winner / Height Leader Badge */}
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/85 border border-[#c9a86a]/35 flex items-center gap-3 self-start lg:self-auto shrink-0">
            <AspectEmblem aspectId={primaryWinnerId} size="lg" />
            <div>
              <div className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[#F3D08A]">
                <Crown className="h-3 w-3" />
                <span>
                  {recap.game.winnerAspects.length > 0
                    ? 'Hyperstructure Winner'
                    : 'Height Leader'}
                </span>
              </div>
              <div className="text-sm font-bold text-slate-100">
                <span className={primaryWinnerMeta.badgeText}>
                  {primaryWinnerMeta.name}
                </span>{' '}
                <span className="font-mono text-xs text-slate-300">
                  {formatNumber(leaderAspect.height)} / {formatNumber(recap.game.finishHeight)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Season-wide Headline KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800">
            <div className="text-[10px] font-mono text-slate-400">Settled Realms</div>
            <div className="font-mono text-sm font-bold text-slate-100">
              {formatNumber(recap.game.totalPlayers)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800">
            <div className="text-[10px] font-mono text-slate-400">Tiles Revealed</div>
            <div className="font-mono text-sm font-bold text-sky-300">
              {formatNumber(totalExplores)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800">
            <div className="text-[10px] font-mono text-slate-400">Total Battles</div>
            <div className="font-mono text-sm font-bold text-slate-100">
              {formatNumber(totalBattles)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800">
            <div className="text-[10px] font-mono text-slate-400">Troops Deployed</div>
            <div className="font-mono text-sm font-bold text-emerald-300">
              {formatNumber(totalRecruited)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800">
            <div className="text-[10px] font-mono text-slate-400">Troops Lost</div>
            <div className="font-mono text-sm font-bold text-rose-300">
              {formatNumber(totalPlayerLosses)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800">
            <div className="text-[10px] font-mono text-slate-400">Beasts Slain</div>
            <div className="font-mono text-sm font-bold text-[#deb26f]">
              {formatNumber(totalBeastsSlain)}
            </div>
          </div>
        </div>

        {/* Vertical Shared-Baseline Aspect Comparisons: Height vs. Glory */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 pt-1">
          {/* Hyperstructure Height Vertical Comparison */}
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-display font-bold tracking-wide text-slate-100">
                Hyperstructure Height & LORDS Pool
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                Target: {formatNumber(recap.game.finishHeight)} ·{' '}
                <strong className="text-[#F5C43D]">
                  {formatNumber(
                    recap.aspects.reduce((sum, a) => {
                      const isWinner =
                        recap.game.winnerAspects.includes(a.aspectId) ||
                        a.height >= recap.game.finishHeight;
                      const pool =
                        a.lordsPool ??
                        Math.min(100_000, a.height * 10) + (isWinner ? 100_000 : 0);
                      return sum + pool;
                    }, 0)
                  )}{' '}
                  LORDS
                </strong>
              </span>
            </div>

            <div className="space-y-2.5">
              {rankedByHeight.map((a, idx) => {
                const meta = ASPECT_META[a.aspectId];
                const pct = Math.min(
                  100,
                  (a.height / Math.max(1, recap.game.finishHeight)) * 100
                );
                const isWinner =
                  recap.game.winnerAspects.includes(a.aspectId) ||
                  a.height >= recap.game.finishHeight;
                const lordsPool =
                  a.lordsPool ??
                  Math.min(100_000, a.height * 10) + (isWinner ? 100_000 : 0);
                return (
                  <div key={a.aspectId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <span className="font-mono text-[10px] text-slate-500 w-3.5">
                          {idx + 1}.
                        </span>
                        <AspectEmblem aspectId={a.aspectId} size="xs" />
                        <span className={meta.badgeText}>{meta.name}</span>
                      </span>
                      <span className="font-mono text-slate-200">
                        <strong>{formatNumber(a.height)}</strong>{' '}
                        <span className="text-slate-500">({Math.round(pct)}%)</span>
                        <span className="text-[#F3D08A] font-semibold">
                          {' '}
                          · {formatNumber(lordsPool)} LORDS
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-900 border border-slate-800/80 overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full ${meta.barFill}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Total Aspect Glory Vertical Comparison */}
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-display font-bold tracking-wide text-slate-100">
                Total Aspect Glory
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                Cumulative Faction Score
              </span>
            </div>

            <div className="space-y-2.5">
              {rankedByGlory.map((a, idx) => {
                const meta = ASPECT_META[a.aspectId];
                const pct = Math.min(100, (a.glory / maxGlory) * 100);
                return (
                  <div key={a.aspectId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <span className="font-mono text-[10px] text-slate-500 w-3.5">
                          {idx + 1}.
                        </span>
                        <AspectEmblem aspectId={a.aspectId} size="xs" />
                        <span className={meta.badgeText}>{meta.name}</span>
                      </span>
                      <span className="font-mono text-[#F3D08A] font-semibold">
                        {formatNumber(a.glory)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-900 border border-slate-800/80 overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full ${meta.barFill}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SIMPLE VIEW */}
      {!advancedMode && (
        <>
          <RecapHallOfFame
            awards={recap.awards}
            biggestBattles={recap.biggestBattles}
            seasonStartAt={recap.game.startAt}
            profiles={profiles}
            advancedMode={false}
            onSelectWallet={handleSelectWallet}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SeasonTimelineChart
              title="Hyperstructure Height Race (1h)"
              infoCallout={DEEP_START_CALLOUT}
              infoDescription="Tracks each Aspect's Hyperstructure Height from the first Deep entry toward the 10,000 Height victory target."
              hourlySeries={recap.hourlySeries}
              dailyResets={recap.dailyResets}
              series={chartBundles.heightSeries}
              goalLine={{
                value: recap.game.finishHeight,
                label: 'Victory',
              }}
              showResetMarkers={false}
              trimLeadingZeros
            />

            <SeasonTimelineChart
              title="Settled Realms Growth (1h)"
              infoDescription="Cumulative settled Realms per Aspect across the season."
              hourlySeries={recap.hourlySeries}
              dailyResets={recap.dailyResets}
              series={chartBundles.realmsSeries}
              showResetMarkers={false}
            />
          </div>
        </>
      )}

      {/* ADVANCED VIEW */}
      {advancedMode && (
        <>
          {/* Standalone Aspect Metric Comparison Card */}
          <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
                  Aspect Metric Comparison
                </h3>
                <InfoPopover
                  title="Aspect Metric Comparison"
                  align="left"
                  description="Compare all four Aspects side-by-side on a shared vertical baseline across territory, combat, troop deployment, quests, and Team Banes."
                />
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Active metric: <strong className="text-[#F3D08A]">{activeLedgerOption.label}</strong>
              </span>
            </div>

            <div
              role="group"
              aria-label="Select Aspect comparison metric"
              className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-950 border border-slate-800 p-1.5 text-[11px] font-mono"
            >
              {LEDGER_BAR_OPTIONS.map((opt) => {
                const active = ledgerMetric === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLedgerMetric(opt.key)}
                    className={`px-2.5 py-1 rounded-md border cursor-pointer transition ${active
                      ? 'bg-[#c9a86a]/18 border-[#c9a86a]/55 text-[#F3D08A] font-semibold'
                      : 'bg-slate-900/70 border-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                      }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
              {rankedByLedgerMetric.map((a, idx) => {
                const meta = ASPECT_META[a.aspectId];
                const rawVal = activeLedgerOption.getRaw(a);
                const pct = Math.min(100, (rawVal / maxLedgerVal) * 100);
                const sharePct = totalLedgerVal > 0 ? Math.round((rawVal / totalLedgerVal) * 100) : 0;
                return (
                  <div key={a.aspectId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <span className="font-mono text-[10px] text-slate-500 w-3.5">
                          {idx + 1}.
                        </span>
                        <AspectEmblem aspectId={a.aspectId} size="xs" />
                        <span className={meta.badgeText}>{meta.name}</span>
                      </span>
                      <span className="font-mono text-slate-200">
                        <strong className="text-slate-100">{activeLedgerOption.format(a)}</strong>{' '}
                        <span className="text-slate-500">({sharePct}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-900 border border-slate-800/80 overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full transition-all duration-300 ${meta.barFill}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4-Aspect War Comparison Ledger (Split into 2 Focused Tables) */}
          <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
                  Aspect War Ledger
                </h3>
                <InfoPopover
                  title="Aspect War Ledger"
                  align="left"
                  description="Season 1 totals split into Deep Control & Standing (left) and Combat & Mobilization (right)."
                  details={[
                    {
                      label: 'Banes Sent',
                      text: "Number of Team Banes an Aspect triggered against rivals by filling its Bane Altar to 1,000 charge.",
                    },
                    {
                      label: 'Banes Taken',
                      text: 'Number of Team Banes inflicted upon that Aspect by rival Aspects.',
                    },
                    {
                      label: 'Deep Guards',
                      text: 'Cumulative troops garrisoned inside Deep structures across the season.',
                    },
                  ]}
                />
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Full-season totals across all 4 Aspects
              </span>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* Table 1: Deep Control & Standing */}
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 pb-1 border-b border-slate-800/80">
                  Deep Control & Standing
                </div>
                <div className="overflow-x-auto custom-scrollbar pb-1">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                        <th className="py-2 pr-2">Aspect</th>
                        <th className="py-2 px-1.5 text-right">Height</th>
                        <th className="py-2 px-1.5 text-right">Glory</th>
                        <th className="py-2 px-1.5 text-right">Realms</th>
                        <th className="py-2 px-1.5 text-right">Heart</th>
                        <th className="py-2 px-1.5 text-right" title="Team Banes triggered against rivals">
                          Banes Sent
                        </th>
                        <th className="py-2 pl-1.5 text-right" title="Team Banes suffered from rivals">
                          Banes Taken
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {rankedByHeight.map((a) => {
                        const meta = ASPECT_META[a.aspectId];
                        return (
                          <tr key={a.aspectId} className="hover:bg-slate-900/60">
                            <td className="py-2 pr-2 font-sans whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 font-semibold">
                                <AspectEmblem aspectId={a.aspectId} size="xs" />
                                <span className={meta.badgeText}>{meta.name}</span>
                              </span>
                            </td>
                            <td className="py-2 px-1.5 text-right text-slate-100 font-semibold">
                              {formatNumber(a.height)}
                            </td>
                            <td className="py-2 px-1.5 text-right text-[#F3D08A]">
                              {formatNumber(a.glory)}
                            </td>
                            <td className="py-2 px-1.5 text-right text-slate-200">
                              {formatNumber(a.realms)}
                            </td>
                            <td className="py-2 px-1.5 text-right text-slate-200">
                              {a.heartHours.toFixed(1)}h
                            </td>
                            <td className="py-2 px-1.5 text-right text-emerald-300">
                              {formatNumber(a.teamBanesDealt)}
                            </td>
                            <td className="py-2 pl-1.5 text-right text-amber-300">
                              {formatNumber(a.teamBanesReceived)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Table 2: Combat & Mobilization */}
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 pb-1 border-b border-slate-800/80">
                  Combat & Mobilization
                </div>
                <div className="overflow-x-auto custom-scrollbar pb-1">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                        <th className="py-2 pr-2">Aspect</th>
                        <th className="py-2 px-1.5 text-right">PvP Slain</th>
                        <th className="py-2 px-1.5 text-right">PvE Slain</th>
                        <th className="py-2 px-1.5 text-right">Deployed</th>
                        <th className="py-2 px-1.5 text-right">Deep Guards</th>
                        <th className="py-2 pl-1.5 text-right">Quests</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {rankedByHeight.map((a) => {
                        const meta = ASPECT_META[a.aspectId];
                        return (
                          <tr key={a.aspectId} className="hover:bg-slate-900/60">
                            <td className="py-2 pr-2 font-sans whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 font-semibold">
                                <AspectEmblem aspectId={a.aspectId} size="xs" />
                                <span className={meta.badgeText}>{meta.name}</span>
                              </span>
                            </td>
                            <td className="py-2 px-1.5 text-right text-rose-300">
                              {formatNumber(a.pvpKilled)}
                            </td>
                            <td className="py-2 px-1.5 text-right text-slate-200">
                              {formatNumber(a.pveKilled)}
                            </td>
                            <td className="py-2 px-1.5 text-right text-slate-200">
                              {formatNumber(a.troopsRecruited)}
                            </td>
                            <td className="py-2 px-1.5 text-right text-slate-200">
                              {formatNumber(a.deepGuardTroops)}
                            </td>
                            <td className="py-2 pl-1.5 text-right text-emerald-300">
                              {formatNumber(a.questsCompleted)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* Civ-Style 1h Timeline Suite */}
          <SeasonTimelineChart
            title="Hyperstructure Height Race (1h Resolution)"
            infoCallout={DEEP_START_CALLOUT}
            infoDescription="Hour-by-hour Hyperstructure Height reconstructed from Starknet archive events toward the 10,000 Height victory target."
            infoDetails={TIMELINE_MARKER_DETAILS}
            hourlySeries={recap.hourlySeries}
            dailyResets={recap.dailyResets}
            series={chartBundles.heightSeries}
            goalLine={{
              value: recap.game.finishHeight,
              label: 'Victory',
            }}
            showResetMarkers
            trimLeadingZeros
            heightClass="h-64 sm:h-72"
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {warfareScale === 'cumulative' ? (
              <SeasonTimelineChart
                title="Warfare & Casualties (Beasts vs. Player Troops Lost)"
                infoDescription="Separates PvE Beast camp kills from player troop losses in PvE and PvP combat. Switch to 'Per Day' for clean Game-Day bar totals, or 'Troops Lost' to focus on player PvE vs. PvP losses."
                infoDetails={TIMELINE_MARKER_DETAILS}
                hourlySeries={recap.hourlySeries}
                dailyResets={recap.dailyResets}
                series={chartBundles.warfareSeries}
                showResetMarkers
                headerRight={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
                      <button
                        type="button"
                        onClick={() => setWarfareScope('all')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer transition ${warfareScope === 'all'
                          ? 'bg-slate-800 text-slate-100 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                          }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setWarfareScope('players')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer transition ${warfareScope === 'players'
                          ? 'bg-slate-800 text-slate-100 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                          }`}
                      >
                        Troops Lost
                      </button>
                    </div>

                    <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
                      <button
                        type="button"
                        onClick={() => setWarfareScale('cumulative')}
                        className="px-2 py-0.5 rounded-md cursor-pointer transition bg-slate-800 text-slate-100 font-semibold"
                      >
                        Cumulative
                      </button>
                      <button
                        type="button"
                        onClick={() => setWarfareScale('daily')}
                        className="px-2 py-0.5 rounded-md cursor-pointer transition text-slate-400 hover:text-slate-200"
                      >
                        Per Day
                      </button>
                    </div>
                  </div>
                }
              />
            ) : (
              <DailySeriesBarChart
                title="Warfare & Casualties (Per Game Day)"
                infoDescription="Daily totals separating PvE Beast camp kills from player troop losses in PvE and PvP combat across all 18 Game Days."
                days={chartBundles.dailyWarfareDays}
                series={chartBundles.dailyWarfareBarSeries}
                mode="grouped"
                headerRight={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
                      <button
                        type="button"
                        onClick={() => setWarfareScope('all')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer transition ${warfareScope === 'all'
                          ? 'bg-slate-800 text-slate-100 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                          }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setWarfareScope('players')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer transition ${warfareScope === 'players'
                          ? 'bg-slate-800 text-slate-100 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                          }`}
                      >
                        Troops Lost
                      </button>
                    </div>

                    <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
                      <button
                        type="button"
                        onClick={() => setWarfareScale('cumulative')}
                        className="px-2 py-0.5 rounded-md cursor-pointer transition text-slate-400 hover:text-slate-200"
                      >
                        Cumulative
                      </button>
                      <button
                        type="button"
                        onClick={() => setWarfareScale('daily')}
                        className="px-2 py-0.5 rounded-md cursor-pointer transition bg-slate-800 text-slate-100 font-semibold"
                      >
                        Per Day
                      </button>
                    </div>
                  </div>
                }
              />
            )}

            {recruitScale === 'cumulative' ? (
              <SeasonTimelineChart
                title="Troops Deployed by Unit"
                infoDescription="Troops spawned & reinforced into explorers (ExplorerCreateStory & ExplorerAddStory) across Knights, Archers, and Scouts. Switch to 'Per Day' to view daily deployment volume."
                infoDetails={TIMELINE_MARKER_DETAILS}
                hourlySeries={recap.hourlySeries}
                dailyResets={recap.dailyResets}
                series={chartBundles.recruitSeries}
                showResetMarkers
                headerRight={
                  <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setRecruitScale('cumulative')}
                      className="px-2 py-0.5 rounded-md cursor-pointer transition bg-slate-800 text-slate-100 font-semibold"
                    >
                      Cumulative
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecruitScale('daily')}
                      className="px-2 py-0.5 rounded-md cursor-pointer transition text-slate-400 hover:text-slate-200"
                    >
                      Per Day
                    </button>
                  </div>
                }
              />
            ) : (
              <DailySeriesBarChart
                title="Troops Deployed by Unit (Per Game Day)"
                infoDescription="Daily stacked volume of Knights, Archers, and Scouts deployed across all 18 Game Days."
                days={chartBundles.dailyRecruitDays}
                series={chartBundles.dailyRecruitBarSeries}
                mode="stacked"
                headerRight={
                  <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setRecruitScale('cumulative')}
                      className="px-2 py-0.5 rounded-md cursor-pointer transition text-slate-400 hover:text-slate-200"
                    >
                      Cumulative
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecruitScale('daily')}
                      className="px-2 py-0.5 rounded-md cursor-pointer transition bg-slate-800 text-slate-100 font-semibold"
                    >
                      Per Day
                    </button>
                  </div>
                }
              />
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SeasonTimelineChart
              title="Castle Tier Progression"
              infoDescription="Realm tier progression from Settlement through City, Kingdom, and Empire. Toggle Stacked vs. Lines to inspect individual tier trajectories."
              infoDetails={TIMELINE_MARKER_DETAILS}
              hourlySeries={recap.hourlySeries}
              dailyResets={recap.dailyResets}
              series={chartBundles.tierSeries}
              mode={tierChartMode}
              showResetMarkers
              headerRight={
                <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setTierChartMode('stacked-area')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition ${tierChartMode === 'stacked-area'
                      ? 'bg-slate-800 text-slate-100 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                      }`}
                  >
                    Stacked
                  </button>
                  <button
                    type="button"
                    onClick={() => setTierChartMode('line')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition ${tierChartMode === 'line'
                      ? 'bg-slate-800 text-slate-100 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                      }`}
                  >
                    Lines
                  </button>
                </div>
              }
            />

            <DailyDeepRewardsChart
              dailyDeepRewards={recap.dailyDeepRewards ?? []}
            />
          </div>

          {/* Oath Meta & Research Adoption */}
          <RecapMetaAnalytics
            oathMeta={recap.oathMeta}
            researchAdoption={recap.researchAdoption}
          />

          {/* Daily Reset & Quest Economy Breakdown */}
          <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
                  Daily Reset Log & Quest Economy
                </h3>
                <InfoPopover
                  title="Daily Reset Log & Quest Economy"
                  align="left"
                  description="Per-Game-Day log of active Realms, Deep site tier expansion, Daily Quest completions, Labor/Essence payouts, and any server-wide World Bane active that day."
                  details={[
                    {
                      label: 'World Banes',
                      text: 'Each daily reset can roll a server-wide debuff: Blood Moon (+50% PvE beast strength), Mist Tide (50% army stamina regen above The Deep), or Ash Fall (50% Realm resource output).',
                    },
                    {
                      label: '# of Deep Sites',
                      text: 'Expands permanently from 13 sites (2 rings) to 25 sites (3 rings) when enough Realms enter The Deep in a single Game Day (triggered Day 14 in Season 1).',
                    },
                  ]}
                />
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                All {recap.dailyResets.length} Game Days · Scroll to inspect
              </span>
            </div>
            <div className="overflow-x-auto max-h-80 overflow-y-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-900 z-10">
                  <tr className="border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-2">Day</th>
                    <th className="py-2 px-2 text-right"># of Deep Sites</th>
                    <th className="py-2 px-2 text-right">Active</th>
                    <th className="py-2 px-2 text-right">Quests</th>
                    <th className="py-2 px-2 text-right">Quest Labor</th>
                    <th className="py-2 pl-2 text-right">Quest Essence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {recap.dailyResets.map((dr) => {
                    const activeSum = ASPECT_IDS.reduce(
                      (s, id) => s + (dr.activeByAspect[String(id)] ?? 0),
                      0
                    );
                    const questSum = ASPECT_IDS.reduce(
                      (s, id) => s + (dr.questsCompletedByAspect[String(id)] ?? 0),
                      0
                    );
                    const laborSum = ASPECT_IDS.reduce(
                      (s, id) => s + (dr.laborByAspect[String(id)] ?? 0),
                      0
                    );
                    const essSum = ASPECT_IDS.reduce(
                      (s, id) => s + (dr.essenceByAspect[String(id)] ?? 0),
                      0
                    );
                    const siteCount =
                      dr.deepSize >= 3 ? 43 : dr.deepSize === 2 ? 25 : 13;
                    const baneMeta =
                      dr.worldBaneKind > 0 ? WORLD_BANE_META[dr.worldBaneKind] : undefined;

                    return (
                      <tr key={dr.day} className="hover:bg-slate-950/50">
                        <td className="py-1.5 pr-2 text-slate-200 font-semibold">
                          <span>Day {dr.day + 1}</span>
                          {dr.worldBaneKind > 0 && (
                            <span
                              title={baneMeta?.effect}
                              className="ml-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/12 border border-amber-500/30 text-[10px] font-sans font-medium text-amber-300 align-middle"
                            >
                              {baneMeta && <GameIcon name={baneMeta.icon} size="xs" />}
                              <span>{baneMeta?.title ?? `World Bane #${dr.worldBaneKind}`}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-300">{siteCount}</td>
                        <td className="py-1.5 px-2 text-right text-slate-200">
                          {formatNumber(activeSum)}
                        </td>
                        <td className="py-1.5 px-2 text-right text-emerald-300">
                          {formatNumber(questSum)}
                        </td>
                        <td className="py-1.5 px-2 text-right text-[#deb26f]">
                          {formatNumber(laborSum)}
                        </td>
                        <td className="py-1.5 pl-2 text-right text-purple-300">
                          {formatNumber(essSum)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <RecapHallOfFame
            awards={recap.awards}
            biggestBattles={recap.biggestBattles}
            seasonStartAt={recap.game.startAt}
            profiles={profiles}
            advancedMode
            onSelectWallet={handleSelectWallet}
          />

          {/* Player Activity, Depth Progression, Funnel & Retention */}
          <RecapRetentionSection
            players={recap.players}
            hourlySeries={recap.hourlySeries}
            dailyResets={recap.dailyResets}
            retention={recap.retention}
          />

          <RecapPlayersTable
            players={recap.players}
            profiles={profiles}
            onSelectWallet={handleSelectWallet}
          />
        </>
      )}

      <RecapPlayerDrawer
        player={inspectedPlayer}
        allPlayers={recap.players}
        aspects={recap.aspects}
        awards={recap.awards}
        biggestBattles={recap.biggestBattles}
        seasonStartAt={recap.game.startAt}
        profiles={profiles}
        onClose={() => setInspectedWallet(null)}
        onSelectWallet={handleSelectWallet}
      />
    </div>
  );
};
