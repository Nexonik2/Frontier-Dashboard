import React, { useMemo, useState } from 'react';
import type { AspectId } from '../../types/frontier';
import type { RecapDailyDeepReward } from '../../types/recap';
import { ASPECT_META, formatNumber } from '../../utils/parsers';
import { InfoPopover } from '../common/InfoPopover';

interface DailyDeepRewardsChartProps {
  dailyDeepRewards: RecapDailyDeepReward[];
}

type DeepRewardMetric = 'heightGained' | 'baneChargeGained' | 'deepGloryGained' | 'resourceHours';

const METRIC_OPTIONS: Array<{
  key: DeepRewardMetric;
  label: string;
  unitLabel: string;
}> = [
  { key: 'heightGained', label: 'Height / Day', unitLabel: 'Height' },
  { key: 'baneChargeGained', label: 'Bane Charge', unitLabel: 'Charge' },
  { key: 'deepGloryGained', label: 'Deep Glory', unitLabel: 'Deep Glory' },
  { key: 'resourceHours', label: 'Resource Sites', unitLabel: 'Site-hrs' },
];

const ASPECT_IDS: readonly AspectId[] = [1, 2, 3, 4];

function computeNiceMax(rawMax: number): number {
  if (rawMax <= 0) return 10;
  const exp = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const frac = rawMax / exp;
  let niceFrac = 10;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 1.2) niceFrac = 1.2;
  else if (frac <= 1.5) niceFrac = 1.5;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 3) niceFrac = 3;
  else if (frac <= 4) niceFrac = 4;
  else if (frac <= 5) niceFrac = 5;
  else if (frac <= 6) niceFrac = 6;
  else if (frac <= 8) niceFrac = 8;
  return Math.ceil(niceFrac * exp);
}

export const DailyDeepRewardsChart: React.FC<DailyDeepRewardsChartProps> = ({
  dailyDeepRewards,
}) => {
  const [metric, setMetric] = useState<DeepRewardMetric>('deepGloryGained');
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  // Trim leading days before any Deep activity started
  const activeDays = useMemo(() => {
    const firstActiveIdx = dailyDeepRewards.findIndex((d) =>
      ASPECT_IDS.some(
        (a) =>
          (d.heightGained[String(a)] ?? 0) > 0 ||
          (d.baneChargeGained[String(a)] ?? 0) > 0 ||
          (d.resourceHours[String(a)] ?? 0) > 0 ||
          (d.archiveHours[String(a)] ?? 0) > 0
      )
    );
    if (firstActiveIdx <= 0) return dailyDeepRewards;
    return dailyDeepRewards.slice(firstActiveIdx);
  }, [dailyDeepRewards]);

  const yMax = useMemo(() => {
    let rawMax = 0;
    for (const d of activeDays) {
      for (const a of ASPECT_IDS) {
        const val = d[metric][String(a)] ?? 0;
        if (val > rawMax) rawMax = val;
      }
    }
    return computeNiceMax(rawMax);
  }, [activeDays, metric]);

  const yMid = Math.round(yMax / 2);
  const activeMetaOption =
    METRIC_OPTIONS.find((m) => m.key === metric) ?? METRIC_OPTIONS[0];

  const inspectedRow = useMemo(() => {
    if (activeDays.length === 0) return null;
    if (hoveredDay !== null) {
      return activeDays.find((d) => d.day === hoveredDay) ?? activeDays[activeDays.length - 1];
    }
    return activeDays[activeDays.length - 1];
  }, [activeDays, hoveredDay]);

  const inspectedRowsSorted = useMemo(() => {
    if (!inspectedRow) return [];
    return [...ASPECT_IDS]
      .map((a) => ({
        aspectId: a,
        meta: ASPECT_META[a],
        val: inspectedRow[metric][String(a)] ?? 0,
        resets: inspectedRow.altarResets[String(a)] ?? 0,
      }))
      .sort((x, y) => y.val - x.val);
  }, [inspectedRow, metric]);

  return (
    <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="font-display text-sm font-bold tracking-wide text-slate-100 truncate">
            Daily Deep Focus & Rewards
          </h3>
          <InfoPopover
            title="Daily Deep Focus & Rewards"
            align="left"
            callout={{
              label: 'Why does this start on Day 4?',
              text: 'Realms had to upgrade their Castles before anyone could enter The Deep on Day 4, so leading zero days are trimmed to focus on active Deep competition.',
            }}
            description="Day-by-day comparison of what each Aspect farmed inside The Deep across every Game Day."
            details={[
              {
                label: 'Height / Day',
                text: 'Hyperstructure Height gained from Archives & The Heart.',
              },
              {
                label: 'Bane Charge',
                text: 'Bane Altar charge accumulated, including full 1,000-charge Team Bane resets.',
              },
              {
                label: 'Deep Glory',
                text: 'Combined Archive Height and Bane Altar Charge generated inside The Deep.',
              },
              {
                label: 'Resource Sites',
                text: 'Essence Core & Labor Mine site-control hours held that day.',
              },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Metric:
          </span>
          <div
            role="group"
            aria-label="Select Deep focus metric"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-950 border border-slate-800 p-1 text-[11px] font-mono"
          >
            {METRIC_OPTIONS.map((opt) => {
              const active = metric === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMetric(opt.key)}
                  className={`px-2.5 py-1 rounded-md border cursor-pointer transition ${
                    active
                      ? 'bg-[#c9a86a]/18 border-[#c9a86a]/55 text-[#F3D08A] font-semibold'
                      : 'bg-slate-900/75 border-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Day Readout Strip */}
      {inspectedRow && (
        <div className="min-h-[24px] px-2.5 py-1 rounded-lg bg-slate-950/75 border border-slate-800/80 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono">
          <span className="text-slate-300 shrink-0">
            <span className={hoveredDay !== null ? 'text-[#F3D08A] font-semibold' : 'text-slate-400'}>
              {hoveredDay !== null ? 'Day:' : 'Latest:'}
            </span>{' '}
            Day {inspectedRow.day + 1}
          </span>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            {inspectedRowsSorted.map((r) => (
              <span key={r.aspectId} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: r.meta.color }}
                />
                <span className="text-slate-400">{r.meta.name}:</span>
                <strong className="text-slate-100">
                  {metric === 'resourceHours'
                    ? `${r.val.toFixed(1)}h`
                    : formatNumber(Math.round(r.val))}
                </strong>
                {metric === 'baneChargeGained' && r.resets > 0 && (
                  <span className="text-[10px] text-rose-400">({r.resets}×Bane)</span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {activeDays.length === 0 ? (
        <div className="py-16 text-center text-xs text-slate-500">
          No Deep activity recorded yet.
        </div>
      ) : (
        <div className="flex-1 flex items-stretch gap-1.5 min-w-0 min-h-[224px]">
          {/* Pinned Y-Axis */}
          <div className="w-9 shrink-0 flex flex-col select-none" aria-hidden="true">
            <div className="h-3 shrink-0" />
            <div className="relative flex-1 text-[9px] font-mono text-slate-500 text-right pr-1">
              <span className="absolute right-1 top-0 -translate-y-1/2 leading-none">
                {formatNumber(yMax)}
              </span>
              <span className="absolute right-1 top-1/2 -translate-y-1/2 leading-none">
                {formatNumber(yMid)}
              </span>
              <span className="absolute right-1 bottom-0 translate-y-1/2 leading-none">
                0
              </span>
            </div>
            <div className="h-5 shrink-0" />
          </div>

          {/* Grouped Day Columns */}
          <div
            onMouseLeave={() => setHoveredDay(null)}
            className="flex-1 min-w-0 relative flex items-stretch"
          >
            {/* Reference Gridlines */}
            <div
              className="pointer-events-none absolute inset-x-0 top-3 bottom-5"
              aria-hidden="true"
            >
              <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-800/70" />
              <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-800/70" />
              <div className="absolute inset-x-0 bottom-0 border-b border-slate-800" />
            </div>

            {activeDays.map((d) => {
              const isHovered = hoveredDay === d.day;
              const totalResets = ASPECT_IDS.reduce(
                (s, a) => s + (d.altarResets[String(a)] ?? 0),
                0
              );

              return (
                <div
                  key={d.day}
                  onMouseEnter={() => setHoveredDay(d.day)}
                  onClick={() => setHoveredDay((prev) => (prev === d.day ? null : d.day))}
                  className={`relative flex-1 min-w-0 flex flex-col items-center px-0.5 sm:px-1 transition-opacity ${
                    hoveredDay !== null && !isHovered ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  <div className="relative flex-1 w-full mt-3">
                    <div className="absolute inset-0 flex items-end justify-center gap-[1.5px] sm:gap-[2px]">
                      {ASPECT_IDS.map((a) => {
                        const val = d[metric][String(a)] ?? 0;
                        const heightPct =
                          val > 0 ? Math.min(100, (val / Math.max(1, yMax)) * 100) : 0;
                        const meta = ASPECT_META[a];
                        return (
                          <div
                            key={a}
                            style={{
                              height: `${heightPct}%`,
                              minHeight: val > 0 ? '2px' : '0px',
                            }}
                            className={`flex-1 max-w-[10px] rounded-t-[2px] transition-all duration-300 ${meta.barFill}`}
                            title={`Day ${d.day + 1} · ${meta.name}: ${
                              metric === 'resourceHours'
                                ? `${val.toFixed(1)} hrs`
                                : `${formatNumber(Math.round(val))} ${activeMetaOption.unitLabel}`
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-5 shrink-0 flex items-center justify-center gap-0.5">
                    <span
                      className={`text-[9.5px] font-mono leading-none ${
                        isHovered ? 'text-[#F3D08A] font-semibold' : 'text-slate-400'
                      }`}
                    >
                      D{d.day + 1}
                    </span>
                    {metric === 'baneChargeGained' && totalResets > 0 && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0"
                        title={`${totalResets} Team Bane reset(s)`}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

    </section>
  );
};
