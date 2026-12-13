import React, { useMemo, useState } from 'react';
import { formatNumber } from '../../utils/parsers';
import { InfoPopover, type InfoPopoverDetail } from '../common/InfoPopover';

export interface DailyBarSeriesDef {
  key: string;
  label: string;
  color: string;
}

export interface DailyBarDayPoint {
  day: number;
  values: Record<string, number>;
}

interface DailySeriesBarChartProps {
  title: string;
  infoDescription?: string;
  infoDetails?: InfoPopoverDetail[];
  days: DailyBarDayPoint[];
  series: DailyBarSeriesDef[];
  mode?: 'grouped' | 'stacked';
  headerRight?: React.ReactNode;
}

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

function formatAxisCompact(val: number): string {
  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (val >= 1_000) {
    const k = val / 1000;
    return `${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return String(Math.round(val));
}

export const DailySeriesBarChart: React.FC<DailySeriesBarChartProps> = ({
  title,
  infoDescription,
  infoDetails,
  days,
  series,
  mode = 'grouped',
  headerRight,
}) => {
  const [hiddenKeys, setHiddenKeys] = useState<Record<string, boolean>>({});
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const visibleSeries = useMemo(() => {
    const active = series.filter((s) => !hiddenKeys[s.key]);
    return active.length > 0 ? active : series.slice(0, 1);
  }, [series, hiddenKeys]);

  const toggleSeries = (key: string) => {
    if (series.length <= 1) return;
    setHiddenKeys((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const remaining = series.filter((s) => !next[s.key]).length;
      if (remaining === 0) return prev;
      return next;
    });
  };

  const yMax = useMemo(() => {
    let rawMax = 0;
    for (const d of days) {
      if (mode === 'stacked') {
        let sum = 0;
        for (const s of visibleSeries) {
          sum += d.values[s.key] ?? 0;
        }
        if (sum > rawMax) rawMax = sum;
      } else {
        for (const s of visibleSeries) {
          const val = d.values[s.key] ?? 0;
          if (val > rawMax) rawMax = val;
        }
      }
    }
    return computeNiceMax(rawMax);
  }, [days, visibleSeries, mode]);

  const yMid = Math.round(yMax / 2);

  const inspectedRow = useMemo(() => {
    if (days.length === 0) return null;
    if (hoveredDay !== null) {
      return days.find((d) => d.day === hoveredDay) ?? days[days.length - 1];
    }
    return days[days.length - 1];
  }, [days, hoveredDay]);

  const inspectedTotal = useMemo(() => {
    if (!inspectedRow) return 0;
    return visibleSeries.reduce((sum, s) => sum + (inspectedRow.values[s.key] ?? 0), 0);
  }, [inspectedRow, visibleSeries]);

  return (
    <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="font-display text-sm font-bold tracking-wide text-slate-100 truncate">
            {title}
          </h3>
          {infoDescription && (
            <InfoPopover
              title={title}
              align="left"
              description={infoDescription}
              details={infoDetails}
            />
          )}
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      {/* Live Day Readout Strip (also acts as interactive series toggle) */}
      {inspectedRow && (
        <div className="min-h-[24px] px-2.5 py-1 rounded-lg bg-slate-950/75 border border-slate-800/80 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono">
          <span className="text-slate-300 shrink-0">
            <span className={hoveredDay !== null ? 'text-[#F3D08A] font-semibold' : 'text-slate-400'}>
              {hoveredDay !== null ? 'Day:' : 'Final:'}
            </span>{' '}
            Day {inspectedRow.day + 1}
            {mode === 'stacked' && (
              <span className="text-slate-500"> · {formatNumber(Math.round(inspectedTotal))} total</span>
            )}
          </span>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            {series.map((s) => {
              const isHidden = Boolean(hiddenKeys[s.key]);
              const val = inspectedRow.values[s.key] ?? 0;
              return (
                <button
                  key={s.key}
                  type="button"
                  disabled={series.length <= 1}
                  onClick={() => toggleSeries(s.key)}
                  title={series.length > 1 ? 'Click to toggle series visibility' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded px-1 -mx-1 py-0.5 transition ${
                    series.length > 1 ? 'cursor-pointer hover:bg-slate-800/70' : 'cursor-default'
                  } ${isHidden ? 'opacity-40 line-through' : ''}`}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="text-slate-400">{s.label}:</span>
                  <strong className="text-slate-100">{formatNumber(Math.round(val))}</strong>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {days.length === 0 ? (
        <div className="py-16 text-center text-xs text-slate-500">
          No daily activity recorded.
        </div>
      ) : (
        <div className="flex-1 flex items-stretch gap-1.5 min-w-0 min-h-[216px]">
          {/* Pinned Y-Axis */}
          <div className="w-10 shrink-0 flex flex-col select-none" aria-hidden="true">
            <div className="h-3 shrink-0" />
            <div className="relative flex-1 text-[9px] font-mono text-slate-500 text-right pr-1">
              <span className="absolute right-1 top-0 -translate-y-1/2 leading-none">
                {formatAxisCompact(yMax)}
              </span>
              <span className="absolute right-1 top-1/2 -translate-y-1/2 leading-none">
                {formatAxisCompact(yMid)}
              </span>
              <span className="absolute right-1 bottom-0 translate-y-1/2 leading-none">
                0
              </span>
            </div>
            <div className="h-5 shrink-0" />
          </div>

          {/* Day Columns */}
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

            {days.map((d) => {
              const isHovered = hoveredDay === d.day;
              const totalVal = visibleSeries.reduce(
                (sum, s) => sum + (d.values[s.key] ?? 0),
                0
              );
              const tooltipParts = visibleSeries.map(
                (s) => `${s.label}: ${formatNumber(Math.round(d.values[s.key] ?? 0))}`
              );
              const showXLabel = days.length <= 18 || d.day === 0 || (d.day + 1) % 2 === 1;

              return (
                <div
                  key={d.day}
                  onMouseEnter={() => setHoveredDay(d.day)}
                  onClick={() => setHoveredDay((prev) => (prev === d.day ? null : d.day))}
                  title={`Day ${d.day + 1} · ${tooltipParts.join(' · ')}`}
                  className={`relative flex-1 min-w-0 flex flex-col items-center px-[1px] sm:px-0.5 transition-opacity ${
                    hoveredDay !== null && !isHovered ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  {mode === 'stacked' ? (
                    <div className="relative flex-1 w-full mt-3">
                      <div className="absolute inset-0 flex items-end justify-center">
                        <div
                          style={{
                            height: `${totalVal > 0 ? Math.min(100, (totalVal / Math.max(1, yMax)) * 100) : 0}%`,
                            minHeight: totalVal > 0 ? '2px' : '0px',
                          }}
                          className="w-full max-w-[18px] flex flex-col-reverse overflow-hidden rounded-t-[2px]"
                        >
                          {visibleSeries.map((s) => {
                            const val = d.values[s.key] ?? 0;
                            const slicePct = totalVal > 0 ? (val / totalVal) * 100 : 0;
                            if (slicePct <= 0) return null;
                            return (
                              <div
                                key={s.key}
                                style={{ height: `${slicePct}%`, backgroundColor: s.color }}
                                className="w-full transition-all duration-300"
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="relative flex-1 w-full mt-3">
                      <div className="absolute inset-0 flex items-end justify-center gap-[1px]">
                        {visibleSeries.map((s) => {
                          const val = d.values[s.key] ?? 0;
                          const heightPct =
                            val > 0 ? Math.min(100, (val / Math.max(1, yMax)) * 100) : 0;
                          return (
                            <div
                              key={s.key}
                              style={{
                                height: `${heightPct}%`,
                                minHeight: val > 0 ? '2px' : '0px',
                                backgroundColor: s.color,
                              }}
                              className="flex-1 max-w-[8px] rounded-t-[2px] transition-all duration-300"
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="h-5 shrink-0 flex items-center justify-center">
                    <span
                      className={`text-[9px] font-mono leading-none ${
                        isHovered ? 'text-[#F3D08A] font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {showXLabel ? `D${d.day + 1}` : ''}
                    </span>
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
