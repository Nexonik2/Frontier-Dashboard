import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AspectId } from '../../types/frontier';
import type {
  RecapDailyReset,
  RecapHourlyPoint,
  RecapPlayerRow,
  RecapRetentionAnalytics,
} from '../../types/recap';
import { ASPECT_META, formatNumber } from '../../utils/parsers';
import { InfoPopover } from '../common/InfoPopover';
import {
  DailySeriesBarChart,
  type DailyBarDayPoint,
  type DailyBarSeriesDef,
} from './DailySeriesBarChart';
import { SeasonTimelineChart, type TimelineSeriesDef } from './SeasonTimelineChart';

interface RecapRetentionSectionProps {
  players: RecapPlayerRow[];
  hourlySeries: RecapHourlyPoint[];
  dailyResets: RecapDailyReset[];
  retention?: RecapRetentionAnalytics;
}

const ASPECT_IDS: readonly AspectId[] = [1, 2, 3, 4];

const COHORT_COLORS: Record<string, string> = {
  launch: '#F5C43D',
  early: '#38bdf8',
  mid: '#a864f5',
  late: '#34d399',
};

const ACTIVE_DAY_BUCKETS: ReadonlyArray<{
  key: string;
  label: string;
  min: number;
  max: number;
  barClass: string;
}> = [
  { key: '0', label: '0d', min: 0, max: 0, barClass: 'bg-slate-600/80' },
  { key: '1', label: '1d', min: 1, max: 1, barClass: 'bg-slate-500/85' },
  { key: '2-3', label: '2–3d', min: 2, max: 3, barClass: 'bg-sky-500/75' },
  { key: '4-6', label: '4–6d', min: 4, max: 6, barClass: 'bg-sky-400/85' },
  { key: '7-10', label: '7–10d', min: 7, max: 10, barClass: 'bg-purple-400/85' },
  { key: '11-14', label: '11–14d', min: 11, max: 14, barClass: 'bg-[#c9a86a]' },
  { key: '15+', label: '15–18d', min: 15, max: 50, barClass: 'bg-[#F5C43D]' },
];

export const RecapRetentionSection: React.FC<RecapRetentionSectionProps> = ({
  players,
  hourlySeries,
  dailyResets,
  retention,
}) => {
  const [activityView, setActivityView] = useState<'aspect' | 'onboarding'>('aspect');
  const [depthScope, setDepthScope] = useState<'subterranean' | 'all'>('subterranean');
  const [depthMode, setDepthMode] = useState<'stacked-area' | 'line'>('stacked-area');
  const [retentionView, setRetentionView] = useState<'histogram' | 'cohorts'>('histogram');
  const [hoveredBucketKey, setHoveredBucketKey] = useState<string | null>(null);
  const [hiddenCohorts, setHiddenCohorts] = useState<Record<string, boolean>>({});
  const [cohortHoverDay, setCohortHoverDay] = useState<number | null>(null);

  const cohortBoxRef = useRef<HTMLDivElement | null>(null);
  const cohortSvgRef = useRef<SVGSVGElement | null>(null);
  const [cohortBox, setCohortBox] = useState<{ w: number; h: number }>({ w: 540, h: 205 });

  useEffect(() => {
    if (retentionView !== 'cohorts') return;
    const el = cohortBoxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCohortBox({
          w: Math.max(300, Math.round(rect.width)),
          h: Math.max(175, Math.round(rect.height)),
        });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [retentionView]);

  // 1. Daily Active Players & New vs Returning data
  const { activeDaysData, activeSeriesDefs } = useMemo(() => {
    if (activityView === 'aspect' || !retention?.daily?.length) {
      const days: DailyBarDayPoint[] = dailyResets.map((dr) => ({
        day: dr.day,
        values: {
          a1: dr.activeByAspect['1'] ?? 0,
          a2: dr.activeByAspect['2'] ?? 0,
          a3: dr.activeByAspect['3'] ?? 0,
          a4: dr.activeByAspect['4'] ?? 0,
        },
      }));
      const series: DailyBarSeriesDef[] = ASPECT_IDS.map((id) => ({
        key: `a${id}`,
        label: ASPECT_META[id].name,
        color: ASPECT_META[id].color,
      }));
      return { activeDaysData: days, activeSeriesDefs: series };
    }

    const days: DailyBarDayPoint[] = retention.daily.map((d) => ({
      day: d.day,
      values: {
        returning: d.returningActive,
        newActive: d.newActive,
      },
    }));
    const series: DailyBarSeriesDef[] = [
      { key: 'returning', label: 'Returning Realms', color: '#38bdf8' },
      { key: 'newActive', label: 'New Realms (Join Day)', color: '#34d399' },
    ];
    return { activeDaysData: days, activeSeriesDefs: series };
  }, [activityView, dailyResets, retention]);

  // 2. Deepest Layer Reached Over Time series
  const hasDepthTimeline = useMemo(
    () => hourlySeries.some((p) => Array.isArray(p.depthsCum)),
    [hourlySeries]
  );

  const depthSeries = useMemo<TimelineSeriesDef[]>(() => {
    if (!hasDepthTimeline) return [];
    const base: TimelineSeriesDef[] = [
      ...(depthScope === 'all'
        ? [
            {
              key: 'd0',
              label: 'Surface (Depth 0)',
              color: '#64748b',
              values: hourlySeries.map((p) => p.depthsCum?.[0] ?? 0),
            },
          ]
        : []),
      {
        key: 'd1',
        label: 'Cavern (Depth 1)',
        color: '#38bdf8',
        values: hourlySeries.map((p) => p.depthsCum?.[1] ?? 0),
      },
      {
        key: 'd2',
        label: 'Abyss (Depth 2)',
        color: '#a864f5',
        values: hourlySeries.map((p) => p.depthsCum?.[2] ?? 0),
      },
      {
        key: 'd3',
        label: 'The Deep (Depth 3)',
        color: '#F5C43D',
        values: hourlySeries.map((p) => p.depthsCum?.[3] ?? 0),
      },
    ];
    return base;
  }, [hourlySeries, hasDepthTimeline, depthScope]);

  // 3. Player Progression Funnel
  const funnelSteps = useMemo(() => {
    const total = Math.max(1, players.length);
    const defs: Array<{
      key: string;
      label: string;
      count: number;
      barClass: string;
    }> = [
      {
        key: 'settled',
        label: 'Settled Realms',
        count: players.length,
        barClass: 'bg-slate-500/80',
      },
      {
        key: 'explored',
        label: 'Explored ≥1 Tile',
        count: players.filter((p) => p.explores > 0).length,
        barClass: 'bg-sky-500/80',
      },
      {
        key: 'pve',
        label: 'Fought PvE Combat',
        count: players.filter((p) => p.pveBattles > 0).length,
        barClass: 'bg-sky-400/80',
      },
      {
        key: 'city',
        label: 'Upgraded to City+',
        count: players.filter((p) => p.level >= 1).length,
        barClass: 'bg-cyan-400/80',
      },
      {
        key: 'quests',
        label: 'Completed ≥1 Daily Quest',
        count: players.filter((p) => p.questsCompleted > 0).length,
        barClass: 'bg-emerald-400/80',
      },
      {
        key: 'kingdom',
        label: 'Upgraded to Kingdom+',
        count: players.filter((p) => p.level >= 2).length,
        barClass: 'bg-purple-400/80',
      },
      {
        key: 'empire',
        label: 'Reached Empire Tier',
        count: players.filter((p) => p.level >= 3).length,
        barClass: 'bg-purple-500/85',
      },
      {
        key: 'deep',
        label: 'Reached The Deep (Layer 3)',
        count: players.filter((p) => p.deepestDepth >= 3).length,
        barClass: 'bg-[#c9a86a]',
      },
      {
        key: 'guard',
        label: 'Garrisoned Troops in Deep',
        count: players.filter((p) => p.deepGuardTransfers > 0).length,
        barClass: 'bg-[#c9a86a]',
      },
      {
        key: 'glory',
        label: 'Earned Season Glory / LORDS',
        count: players.filter((p) => p.glory > 0).length,
        barClass: 'bg-[#e2b857]',
      },
      {
        key: 'pvp',
        label: 'Engaged in PvP Combat',
        count: players.filter((p) => p.pvpBattles > 0).length,
        barClass: 'bg-rose-400/85',
      },
      {
        key: 'height',
        label: 'Added Hyperstructure Height',
        count: players.filter((p) => (p.heightAdded ?? 0) > 0).length,
        barClass: 'bg-[#F5C43D]',
      },
    ];
    return defs.map((s) => ({
      ...s,
      pct: Math.round((s.count / total) * 1000) / 10,
      widthPct: Math.min(100, (s.count / total) * 100),
    }));
  }, [players]);

  // 4a. Active Days Histogram Buckets
  const { bucketRows, maxBucketCount, tenPlusCount } = useMemo(() => {
    const counts = retention?.activeDaysCounts ?? [];
    const total = Math.max(1, retention?.totalRealms ?? players.length);
    let tenPlus = 0;
    for (let d = 10; d < counts.length; d++) {
      tenPlus += counts[d] ?? 0;
    }

    const rows = ACTIVE_DAY_BUCKETS.map((b) => {
      let sum = 0;
      for (let d = b.min; d <= b.max; d++) {
        sum += counts[d] ?? 0;
      }
      return {
        ...b,
        count: sum,
        pct: Math.round((sum / total) * 100),
      };
    });
    const maxCnt = Math.max(1, ...rows.map((r) => r.count));
    return { bucketRows: rows, maxBucketCount: maxCnt, tenPlusCount: tenPlus };
  }, [retention, players.length]);

  const inspectedBucket = hoveredBucketKey
    ? bucketRows.find((b) => b.key === hoveredBucketKey) ?? null
    : null;

  // 4b. Cohort Retention SVG Geometry
  const cohorts = useMemo(() => retention?.cohorts ?? [], [retention?.cohorts]);
  const numCohortDays = dailyResets.length;
  const maxDayIdx = Math.max(0, numCohortDays - 1);
  const activeCohortDay =
    cohortHoverDay !== null && cohortHoverDay >= 0 && cohortHoverDay <= maxDayIdx
      ? cohortHoverDay
      : maxDayIdx;

  const toggleCohort = (key: string) => {
    if (cohorts.length <= 1) return;
    setHiddenCohorts((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const remaining = cohorts.filter((c) => !next[c.key]).length;
      return remaining === 0 ? prev : next;
    });
  };

  const SVG_W = cohortBox.w;
  const SVG_H = cohortBox.h;
  const PAD_L = 36;
  const PAD_R = 14;
  const PAD_T = 12;
  const PAD_B = 22;
  const PLOT_W = Math.max(80, SVG_W - PAD_L - PAD_R);
  const PLOT_H = Math.max(80, SVG_H - PAD_T - PAD_B);
  const BASE_Y = PAD_T + PLOT_H;

  const cohortPaths = useMemo(() => {
    if (cohorts.length === 0 || numCohortDays === 0) return [];
    const span = Math.max(1, maxDayIdx);
    return cohorts
      .filter((c) => !hiddenCohorts[c.key])
      .map((c) => {
        const denom = Math.max(1, c.size);
        const pts: Array<{ day: number; x: number; y: number; pct: number; cnt: number }> = [];
        for (let d = c.startDay; d <= maxDayIdx; d++) {
          const cnt = c.activeByDay[String(d)] ?? 0;
          const pct = Math.min(100, (cnt / denom) * 100);
          const x = PAD_L + (d / span) * PLOT_W;
          const y = BASE_Y - (pct / 100) * PLOT_H;
          pts.push({ day: d, x, y, pct, cnt });
        }
        const dPath = pts
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
          .join(' ');
        return { cohort: c, color: COHORT_COLORS[c.key] ?? '#94a3b8', pts, dPath };
      });
  }, [cohorts, hiddenCohorts, numCohortDays, maxDayIdx, PLOT_W, PLOT_H, BASE_Y]);

  const handleCohortPointer = (clientX: number) => {
    if (!cohortSvgRef.current || maxDayIdx <= 0) return;
    const rect = cohortSvgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * SVG_W;
    const frac = Math.min(1, Math.max(0, (svgX - PAD_L) / PLOT_W));
    setCohortHoverDay(Math.round(frac * maxDayIdx));
  };

  return (
    <section className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div>
          <h3 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
            Player Activity & Retention
          </h3>
          <p className="text-[11px] text-slate-400">
            Daily turnout, subterranean depth progression, progression funnel, and multi-day retention across all {formatNumber(players.length)} settled Realms.
          </p>
        </div>
      </div>

      {/* Row 1: Daily Active Players + Deepest Layer Reached */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DailySeriesBarChart
          title="Daily Active Players & Onboarding"
          infoDescription="Distinct active Realms recorded onchain on each Game Day (ArmyDay + Daily Quests). Switch between Aspect turnout and New vs. Returning Realms."
          days={activeDaysData}
          series={activeSeriesDefs}
          mode="stacked"
          headerRight={
            <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setActivityView('aspect')}
                className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                  activityView === 'aspect'
                    ? 'bg-slate-800 text-slate-100 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                By Aspect
              </button>
              <button
                type="button"
                onClick={() => setActivityView('onboarding')}
                className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                  activityView === 'onboarding'
                    ? 'bg-slate-800 text-slate-100 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                New vs Returning
              </button>
            </div>
          }
        />

        {hasDepthTimeline ? (
          <SeasonTimelineChart
            title="Deepest Layer Reached Over Time"
            infoDescription="Tracks Realms pushing through Cavern (Depth 1), Abyss (Depth 2), and into The Deep (Depth 3) across the season. Toggle All Realms to include players who remained on the Surface."
            infoDetails={[
              {
                label: 'Depth 1–3 Focus',
                text: 'Hides Surface-only Realms (Depth 0) by default so the progression curve into The Deep is clearly legible.',
              },
            ]}
            hourlySeries={hourlySeries}
            dailyResets={dailyResets}
            series={depthSeries}
            mode={depthMode}
            showResetMarkers
            trimLeadingZeros={depthScope === 'subterranean'}
            headerRight={
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setDepthScope('subterranean')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                      depthScope === 'subterranean'
                        ? 'bg-slate-800 text-slate-100 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Depth 1–3
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepthScope('all')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                      depthScope === 'all'
                        ? 'bg-slate-800 text-slate-100 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    All Realms
                  </button>
                </div>

                <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setDepthMode('stacked-area')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                      depthMode === 'stacked-area'
                        ? 'bg-slate-800 text-slate-100 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Stacked
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepthMode('line')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                      depthMode === 'line'
                        ? 'bg-slate-800 text-slate-100 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Lines
                  </button>
                </div>
              </div>
            }
          />
        ) : (
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 text-xs text-slate-500 flex items-center justify-center">
            Deepest layer timeline unavailable in cached archive.
          </div>
        )}
      </div>

      {/* Row 2: Progression Funnel + Retention & Stickiness */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 3: Season 1 Player Progression Funnel */}
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-100 truncate">
                Season 1 Player Progression Funnel
              </h3>
              <InfoPopover
                title="Season 1 Player Progression Funnel"
                align="left"
                description="Share of all 1,204 settled Realms reaching each gameplay milestone across exploration, Castle upgrades, Daily Quests, The Deep, PvP, and Hyperstructure Height construction."
              />
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              % of {formatNumber(players.length)} Realms
            </span>
          </div>

          <div className="space-y-2 flex-1 flex flex-col justify-between">
            {funnelSteps.map((step) => (
              <div key={step.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-200 font-medium truncate">{step.label}</span>
                  <span className="font-mono text-[11px] shrink-0">
                    <strong className="text-slate-100">{formatNumber(step.count)}</strong>{' '}
                    <span className="text-slate-500">({step.pct.toFixed(1)}%)</span>
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-950 border border-slate-800/90 overflow-hidden">
                  <div
                    style={{ width: `${Math.max(1.5, step.widthPct)}%` }}
                    className={`h-full rounded-full ${step.barClass}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Card 4: Player Retention & Stickiness */}
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-100 truncate">
                Player Retention & Stickiness
              </h3>
              <InfoPopover
                title="Player Retention & Stickiness"
                align="left"
                description="Measures how many distinct Game Days players remained active (via onchain ArmyDay & Daily Quests) and tracks survival % across four join-day cohorts."
                details={[
                  {
                    label: 'Active Days View',
                    text: 'Distribution of total active Game Days per Realm (from 0 active days up to 15–18 days).',
                  },
                  {
                    label: 'Cohort Retention View',
                    text: 'Percentage of Realms settled in each join wave still active on every subsequent Game Day.',
                  },
                ]}
              />
            </div>

            {retention && (
              <div className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono shrink-0">
                <button
                  type="button"
                  onClick={() => setRetentionView('histogram')}
                  className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                    retentionView === 'histogram'
                      ? 'bg-slate-800 text-slate-100 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Active Days
                </button>
                <button
                  type="button"
                  onClick={() => setRetentionView('cohorts')}
                  className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                    retentionView === 'cohorts'
                      ? 'bg-slate-800 text-slate-100 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Cohort Curve
                </button>
              </div>
            )}
          </div>

          {!retention ? (
            <div className="py-16 text-center text-xs text-slate-500">
              Retention telemetry unavailable in cached archive.
            </div>
          ) : retentionView === 'histogram' ? (
            <>
              {/* Stickiness Summary KPI Row */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/75 border border-slate-800">
                  <div className="text-[10px] font-mono text-slate-400">Active ≥1 Day</div>
                  <div className="font-mono text-sm font-bold text-slate-100">
                    {formatNumber(retention.activeRealmsCount)}{' '}
                    <span className="text-[10px] font-normal text-slate-500">
                      ({Math.round((retention.activeRealmsCount / Math.max(1, retention.totalRealms)) * 100)}%)
                    </span>
                  </div>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/75 border border-slate-800">
                  <div className="text-[10px] font-mono text-slate-400">Avg Active Days</div>
                  <div className="font-mono text-sm font-bold text-sky-300">
                    {retention.avgActiveDays.toFixed(1)}{' '}
                    <span className="text-[10px] font-normal text-slate-500">/ {numCohortDays}d</span>
                  </div>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/75 border border-slate-800">
                  <div className="text-[10px] font-mono text-slate-400">Core (10+ Days)</div>
                  <div className="font-mono text-sm font-bold text-[#F3D08A]">
                    {formatNumber(tenPlusCount)}{' '}
                    <span className="text-[10px] font-normal text-slate-500">
                      ({Math.round((tenPlusCount / Math.max(1, retention.activeRealmsCount)) * 100)}%)
                    </span>
                  </div>
                </div>
              </div>

              {/* Hover Readout Strip */}
              <div className="min-h-[24px] px-2.5 py-1 rounded-lg bg-slate-950/75 border border-slate-800/80 flex items-center justify-between gap-2 text-[11px] font-mono">
                {inspectedBucket ? (
                  <>
                    <span className="text-[#F3D08A] font-semibold">
                      {inspectedBucket.label === '0d'
                        ? '0 Active Days (Settled only)'
                        : `Active ${inspectedBucket.label}`}
                    </span>
                    <span className="text-slate-200">
                      <strong>{formatNumber(inspectedBucket.count)} Realms</strong>{' '}
                      <span className="text-slate-500">({inspectedBucket.pct}% of server)</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-slate-400">Hover a bucket to inspect player share</span>
                    <span className="text-slate-500">
                      {formatNumber(retention.totalRealms)} total Realms
                    </span>
                  </>
                )}
              </div>

              {/* Histogram Bars */}
              <div
                onMouseLeave={() => setHoveredBucketKey(null)}
                className="flex-1 flex items-stretch gap-1.5 min-w-0 min-h-[200px]"
              >
                <div className="w-8 shrink-0 flex flex-col select-none" aria-hidden="true">
                  <div className="h-3 shrink-0" />
                  <div className="relative flex-1 text-[9px] font-mono text-slate-500 text-right pr-1">
                    <span className="absolute right-1 top-0 -translate-y-1/2 leading-none">
                      {formatNumber(maxBucketCount)}
                    </span>
                    <span className="absolute right-1 top-1/2 -translate-y-1/2 leading-none">
                      {formatNumber(Math.round(maxBucketCount / 2))}
                    </span>
                    <span className="absolute right-1 bottom-0 translate-y-1/2 leading-none">
                      0
                    </span>
                  </div>
                  <div className="h-5 shrink-0" />
                </div>

                <div className="flex-1 min-w-0 relative flex items-stretch gap-2">
                  <div
                    className="pointer-events-none absolute inset-x-0 top-3 bottom-5"
                    aria-hidden="true"
                  >
                    <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-800/70" />
                    <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-800/70" />
                    <div className="absolute inset-x-0 bottom-0 border-b border-slate-800" />
                  </div>

                  {bucketRows.map((b) => {
                    const isHov = hoveredBucketKey === b.key;
                    const hPct = Math.min(100, (b.count / maxBucketCount) * 100);
                    return (
                      <div
                        key={b.key}
                        onMouseEnter={() => setHoveredBucketKey(b.key)}
                        className={`relative flex-1 min-w-0 flex flex-col items-center transition-opacity ${
                          hoveredBucketKey && !isHov ? 'opacity-45' : 'opacity-100'
                        }`}
                      >
                        <div className="relative flex-1 w-full mt-3">
                          <div className="absolute inset-0 flex items-end justify-center">
                            <div
                              style={{ height: `${hPct}%`, minHeight: b.count > 0 ? '3px' : '0px' }}
                              className={`w-full max-w-[36px] rounded-t-md ${b.barClass} transition-all duration-300 relative flex justify-center`}
                            >
                              <span className="absolute -top-4 text-[10px] font-mono text-slate-300 leading-none">
                                {b.count}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="h-5 shrink-0 flex items-center justify-center">
                          <span
                            className={`text-[10px] font-mono ${
                              isHov ? 'text-[#F3D08A] font-semibold' : 'text-slate-400'
                            }`}
                          >
                            {b.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Cohort Interactive Readout Strip */}
              <div className="min-h-[24px] px-2.5 py-1 rounded-lg bg-slate-950/75 border border-slate-800/80 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono">
                <span className="text-slate-300 shrink-0">
                  <span className={cohortHoverDay !== null ? 'text-[#F3D08A] font-semibold' : 'text-slate-400'}>
                    {cohortHoverDay !== null ? 'Inspect:' : 'Final:'}
                  </span>{' '}
                  Day {activeCohortDay + 1}
                </span>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  {cohorts.map((c) => {
                    const isHidden = Boolean(hiddenCohorts[c.key]);
                    const cnt = c.activeByDay[String(activeCohortDay)];
                    const pct = cnt !== undefined && c.size > 0 ? Math.round((cnt / c.size) * 100) : null;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => toggleCohort(c.key)}
                        title="Click to toggle cohort visibility"
                        className={`inline-flex items-center gap-1.5 rounded px-1 -mx-1 py-0.5 cursor-pointer hover:bg-slate-800/70 transition ${
                          isHidden ? 'opacity-40 line-through' : ''
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: COHORT_COLORS[c.key] ?? '#94a3b8' }}
                        />
                        <span className="text-slate-400">{c.label}:</span>
                        <strong className="text-slate-100">
                          {pct !== null ? `${pct}%` : '—'}
                        </strong>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Responsive Cohort Retention SVG */}
              <div ref={cohortBoxRef} className="relative flex-1 w-full min-h-[236px]">
                <svg
                  ref={cohortSvgRef}
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  className="w-full h-full select-none touch-none overflow-visible"
                  onMouseMove={(e) => handleCohortPointer(e.clientX)}
                  onMouseLeave={() => setCohortHoverDay(null)}
                >
                  {[0, 25, 50, 75, 100].map((pct) => {
                    const y = BASE_Y - (pct / 100) * PLOT_H;
                    return (
                      <g key={pct}>
                        <line
                          x1={PAD_L}
                          x2={SVG_W - PAD_R}
                          y1={y}
                          y2={y}
                          stroke={pct === 0 ? '#334155' : '#1e293b'}
                          strokeDasharray={pct === 0 ? undefined : '2,3'}
                        />
                        <text
                          x={PAD_L - 6}
                          y={y + 3}
                          textAnchor="end"
                          className="fill-slate-500 text-[9.5px] font-mono"
                        >
                          {pct}%
                        </text>
                      </g>
                    );
                  })}

                  {dailyResets.map((dr) => {
                    const d = dr.day;
                    const x = PAD_L + (d / Math.max(1, maxDayIdx)) * PLOT_W;
                    const showLbl = d === 0 || d === maxDayIdx || (d + 1) % 3 === 0;
                    return showLbl ? (
                      <text
                        key={d}
                        x={x}
                        y={BASE_Y + 14}
                        textAnchor="middle"
                        className="fill-slate-400 text-[9px] font-mono"
                      >
                        D{d + 1}
                      </text>
                    ) : null;
                  })}

                  {cohortPaths.map((cp) => (
                    <path
                      key={cp.cohort.key}
                      d={cp.dPath}
                      fill="none"
                      stroke={cp.color}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  ))}

                  {maxDayIdx > 0 && (
                    <g>
                      <line
                        x1={PAD_L + (activeCohortDay / maxDayIdx) * PLOT_W}
                        x2={PAD_L + (activeCohortDay / maxDayIdx) * PLOT_W}
                        y1={PAD_T}
                        y2={BASE_Y}
                        stroke={cohortHoverDay !== null ? '#94a3b8' : '#334155'}
                        strokeDasharray="2,2"
                      />
                      {cohortPaths.map((cp) => {
                        const pt = cp.pts.find((p) => p.day === activeCohortDay);
                        if (!pt) return null;
                        return (
                          <circle
                            key={cp.cohort.key}
                            cx={pt.x}
                            cy={pt.y}
                            r={3.8}
                            fill={cp.color}
                            stroke="#090b10"
                            strokeWidth={1.5}
                          />
                        );
                      })}
                    </g>
                  )}
                </svg>
              </div>
            </>
          )}
        </section>
      </div>
    </section>
  );
};
