import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AspectId } from '../../types/frontier';
import type { RecapDailyReset, RecapHourlyPoint } from '../../types/recap';
import { ASPECT_META, formatNumber } from '../../utils/parsers';
import { InfoPopover, type InfoPopoverDetail } from '../common/InfoPopover';

export interface TimelineSeriesDef {
  key: string;
  label: string;
  color: string;
  values: number[];
  aspectId?: AspectId;
}

interface SeasonTimelineChartProps {
  title: string;
  infoDescription?: string;
  infoCallout?: InfoPopoverDetail;
  infoDetails?: InfoPopoverDetail[];
  hourlySeries: RecapHourlyPoint[];
  dailyResets: RecapDailyReset[];
  series: TimelineSeriesDef[];
  mode?: 'line' | 'stacked-area';
  goalLine?: { value: number; label: string; color?: string };
  showResetMarkers?: boolean;
  allowSeriesToggle?: boolean;
  heartRibbon?: boolean;
  trimLeadingZeros?: boolean;
  valueSuffix?: string;
  headerRight?: React.ReactNode;
  heightClass?: string;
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
  if (val >= 10_000) {
    const k = val / 1000;
    return `${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  if (val >= 1_000) {
    const k = val / 1000;
    return `${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return String(Math.round(val));
}

function formatHourStamp(tsSec: number): string {
  const d = new Date(tsSec * 1000);
  const mon = d.toLocaleString('en-US', { month: 'short' });
  const day = d.getDate();
  const hr = String(d.getHours()).padStart(2, '0');
  return `${mon} ${day} · ${hr}:00`;
}

export const SeasonTimelineChart: React.FC<SeasonTimelineChartProps> = ({
  title,
  infoDescription,
  infoCallout,
  infoDetails,
  hourlySeries,
  dailyResets,
  series,
  mode = 'line',
  goalLine,
  showResetMarkers = false,
  allowSeriesToggle = true,
  heartRibbon = false,
  trimLeadingZeros = false,
  valueSuffix = '',
  headerRight,
  heightClass = 'h-56 sm:h-64',
}) => {
  const [hiddenKeys, setHiddenKeys] = useState<Record<string, boolean>>({});
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 760, h: 232 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoxSize({
          w: Math.max(320, Math.round(rect.width)),
          h: Math.max(180, Math.round(rect.height)),
        });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { slicedHourly, slicedSeries } = useMemo(() => {
    if (!trimLeadingZeros || hourlySeries.length === 0) {
      return {
        slicedHourly: hourlySeries,
        slicedSeries: series,
      };
    }
    let firstNonZero = -1;
    for (let i = 0; i < hourlySeries.length; i++) {
      if (series.some((s) => (s.values[i] ?? 0) > 0)) {
        firstNonZero = i;
        break;
      }
    }
    if (firstNonZero <= 2) {
      return {
        slicedHourly: hourlySeries,
        slicedSeries: series,
      };
    }
    const startIdx = firstNonZero - 2;
    return {
      slicedHourly: hourlySeries.slice(startIdx),
      slicedSeries: series.map((s) => ({ ...s, values: s.values.slice(startIdx) })),
    };
  }, [trimLeadingZeros, hourlySeries, series]);

  const visibleSeries = useMemo(() => {
    const active = slicedSeries.filter((s) => !hiddenKeys[s.key]);
    return active.length > 0 ? active : slicedSeries.slice(0, 1);
  }, [slicedSeries, hiddenKeys]);

  const toggleSeries = (key: string) => {
    if (!allowSeriesToggle || slicedSeries.length <= 1) return;
    setHiddenKeys((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const remaining = slicedSeries.filter((s) => !next[s.key]).length;
      if (remaining === 0) return prev;
      return next;
    });
  };

  const SVG_W = boxSize.w;
  const PAD_L = 48;
  const PAD_R = 14;
  const PAD_T = 14;
  const RIBBON_H = heartRibbon ? 14 : 0;
  const PAD_B = 26 + RIBBON_H;
  const SVG_H = boxSize.h;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = Math.max(80, SVG_H - PAD_T - PAD_B);
  const BASE_Y = PAD_T + PLOT_H;

  const n = slicedHourly.length;
  const minT = n > 0 ? slicedHourly[0].t : 0;
  const maxT = n > 1 ? slicedHourly[n - 1].t : minT + 3600;
  const spanT = Math.max(3600, maxT - minT);

  const yMax = useMemo(() => {
    let rawMax = goalLine ? goalLine.value : 0;
    if (mode === 'stacked-area') {
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (const s of visibleSeries) {
          sum += s.values[i] ?? 0;
        }
        if (sum > rawMax) rawMax = sum;
      }
    } else {
      for (const s of visibleSeries) {
        for (let i = 0; i < n; i++) {
          const v = s.values[i] ?? 0;
          if (v > rawMax) rawMax = v;
        }
      }
    }
    return computeNiceMax(rawMax);
  }, [visibleSeries, mode, n, goalLine]);

  const xForIndex = (idx: number) =>
    n <= 1 ? PAD_L : PAD_L + (idx / (n - 1)) * PLOT_W;

  const yForValue = (val: number) =>
    BASE_Y - Math.min(1, Math.max(0, val / Math.max(1, yMax))) * PLOT_H;

  const yTicks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
      val: Math.round(yMax * frac),
      y: BASE_Y - frac * PLOT_H,
    }));
  }, [yMax, BASE_Y, PLOT_H]);

  // Daily reset markers with anti-overlap label thinning
  const resetMarkers = useMemo(() => {
    if (n === 0 || dailyResets.length === 0) return [];
    const raw: Array<{
      day: number;
      x: number;
      isExpansion: boolean;
      deepSize: number;
      worldBaneKind: number;
      showLabel: boolean;
    }> = [];

    let prevSize = dailyResets[0]?.deepSize ?? 1;
    let lastLabelX = -100;

    for (const dr of dailyResets) {
      const t = dr.resetAt;
      if (t < minT - 1800 || t > maxT + 1800) {
        prevSize = dr.deepSize;
        continue;
      }
      const x = PAD_L + Math.min(1, Math.max(0, (t - minT) / spanT)) * PLOT_W;
      const isExpansion = dr.deepSize > prevSize;
      prevSize = dr.deepSize;

      const showLabel = x - lastLabelX >= 34;
      if (showLabel) lastLabelX = x;

      raw.push({
        day: dr.day + 1,
        x,
        isExpansion,
        deepSize: dr.deepSize,
        worldBaneKind: dr.worldBaneKind,
        showLabel,
      });
    }
    return raw;
  }, [dailyResets, n, minT, maxT, spanT, PAD_L, PLOT_W]);

  // Precompute SVG paths
  const linePaths = useMemo(() => {
    if (mode !== 'line' || n === 0) return [];
    const safeYMax = Math.max(1, yMax);
    return visibleSeries.map((s) => {
      const coords = slicedHourly.map((_, i) => ({
        x: n <= 1 ? PAD_L : PAD_L + (i / (n - 1)) * PLOT_W,
        y: BASE_Y - Math.min(1, Math.max(0, (s.values[i] ?? 0) / safeYMax)) * PLOT_H,
      }));
      const d = coords
        .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
        .join(' ');
      return { series: s, d, coords };
    });
  }, [mode, visibleSeries, slicedHourly, n, yMax, PAD_L, PLOT_W, BASE_Y, PLOT_H]);

  const stackedAreas = useMemo(() => {
    if (mode !== 'stacked-area' || n === 0) return [];
    const safeYMax = Math.max(1, yMax);
    const cumBottom = new Array<number>(n).fill(0);
    return visibleSeries.map((s) => {
      const topPts: Array<{ x: number; y: number }> = [];
      const botPts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < n; i++) {
        const val = Math.max(0, s.values[i] ?? 0);
        const bot = cumBottom[i];
        const top = bot + val;
        cumBottom[i] = top;
        const x = n <= 1 ? PAD_L : PAD_L + (i / (n - 1)) * PLOT_W;
        topPts.push({
          x,
          y: BASE_Y - Math.min(1, Math.max(0, top / safeYMax)) * PLOT_H,
        });
        botPts.push({
          x,
          y: BASE_Y - Math.min(1, Math.max(0, bot / safeYMax)) * PLOT_H,
        });
      }
      const topLine = topPts
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      const botLine = [...botPts]
        .reverse()
        .map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      return {
        series: s,
        areaD: `${topLine} ${botLine} Z`,
        lineD: topLine,
        topPts,
      };
    });
  }, [mode, visibleSeries, n, yMax, PAD_L, PLOT_W, BASE_Y, PLOT_H]);

  const activeIdx = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n ? hoverIdx : n - 1;
  const activePoint = n > 0 ? slicedHourly[activeIdx] : null;
  const isHovering = hoverIdx !== null && activePoint !== null;

  const handlePointerMove = (clientX: number) => {
    if (!svgRef.current || n === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * SVG_W;
    const frac = Math.min(1, Math.max(0, (svgX - PAD_L) / PLOT_W));
    const idx = Math.round(frac * Math.max(0, n - 1));
    setHoverIdx(idx);
  };

  const readoutRows = useMemo(() => {
    if (n === 0) return [];
    const rows = slicedSeries.map((s) => ({
      key: s.key,
      label: s.label,
      color: s.color,
      value: s.values[activeIdx] ?? 0,
      isHidden: Boolean(hiddenKeys[s.key]),
    }));
    if (mode === 'line') {
      rows.sort((a, b) => {
        if (a.isHidden !== b.isHidden) return a.isHidden ? 1 : -1;
        return b.value - a.value;
      });
    }
    return rows;
  }, [slicedSeries, hiddenKeys, activeIdx, mode, n]);

  return (
    <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col gap-2.5">
      {/* Title + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="font-display text-sm font-bold tracking-wide text-slate-100 truncate">
            {title}
          </h3>
          {infoDescription && (
            <InfoPopover
              title={title}
              align="left"
              callout={infoCallout}
              description={infoDescription}
              details={infoDetails}
            />
          )}
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      {/* Live Hover / Latest Readout Strip */}
      {activePoint && (
        <div className="min-h-[24px] px-2.5 py-1 rounded-lg bg-slate-950/75 border border-slate-800/80 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono">
          <span className="text-slate-300 shrink-0">
            <span className={isHovering ? 'text-[#F3D08A] font-semibold' : 'text-slate-400'}>
              {isHovering ? 'Inspect:' : 'Final:'}
            </span>{' '}
            {formatHourStamp(activePoint.t)}{' '}
            <span className="text-slate-500">(D{activePoint.day + 1})</span>
          </span>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            {readoutRows.map((r) => {
              const interactive = allowSeriesToggle && slicedSeries.length > 1;
              return (
                <button
                  key={r.key}
                  type="button"
                  disabled={!interactive}
                  onClick={() => toggleSeries(r.key)}
                  title={interactive ? 'Click to toggle series visibility' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded px-1 -mx-1 py-0.5 transition ${
                    interactive ? 'cursor-pointer hover:bg-slate-800/70' : 'cursor-default'
                  } ${r.isHidden ? 'opacity-40 line-through' : ''}`}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: r.color }}
                  />
                  <span className="text-slate-400">{r.label}:</span>
                  <strong className="text-slate-100">
                    {formatNumber(Math.round(r.value))}
                    {valueSuffix}
                  </strong>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SVG Plot */}
      {n === 0 ? (
        <div className="py-16 text-center text-xs text-slate-500">
          No hourly data available for this chart.
        </div>
      ) : (
        <div ref={containerRef} className={`w-full ${heightClass}`}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-full select-none overflow-visible touch-pan-y"
            onMouseMove={(e) => handlePointerMove(e.clientX)}
            onMouseLeave={() => setHoverIdx(null)}
            onTouchMove={(e) => {
              if (e.touches[0]) handlePointerMove(e.touches[0].clientX);
            }}
            onTouchEnd={() => setHoverIdx(null)}
            role="img"
            aria-label={title}
          >
            {/* Horizontal Gridlines & Y Ticks */}
            {yTicks.map((tick, idx) => (
              <g key={`${tick.val}-${idx}`}>
                <line
                  x1={PAD_L}
                  y1={tick.y}
                  x2={SVG_W - PAD_R}
                  y2={tick.y}
                  stroke={idx === 0 ? '#334155' : '#1e293b'}
                  strokeWidth={idx === 0 ? 1.2 : 1}
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                />
                <text
                  x={PAD_L - 6}
                  y={tick.y + 3}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize={10}
                  fontFamily="monospace"
                >
                  {formatAxisCompact(tick.val)}
                </text>
              </g>
            ))}

            {/* Daily Reset Markers (Vertical Lines & X-Axis Ticks) */}
            {showResetMarkers &&
              resetMarkers.map((rm) => (
                <g key={rm.day}>
                  {rm.isExpansion && (
                    <title>
                      {`Day ${rm.day} Reset · Deep expanded to ${rm.deepSize >= 3 ? 43 : 25} sites`}
                    </title>
                  )}
                  <line
                    x1={rm.x}
                    y1={PAD_T}
                    x2={rm.x}
                    y2={BASE_Y}
                    stroke={rm.isExpansion ? '#c9a86a' : '#475569'}
                    strokeOpacity={rm.isExpansion ? 0.55 : 0.3}
                    strokeWidth={rm.isExpansion ? 1.2 : 0.9}
                    strokeDasharray="2 3"
                  />
                  {rm.isExpansion && (
                    <polygon
                      points={`${rm.x},${BASE_Y - 3.5} ${rm.x + 3.5},${BASE_Y} ${rm.x},${BASE_Y + 3.5} ${rm.x - 3.5},${BASE_Y}`}
                      fill="#c9a86a"
                    />
                  )}
                  {rm.worldBaneKind > 0 && !rm.isExpansion && (
                    <circle cx={rm.x} cy={BASE_Y} r={2.2} fill="#f59e0b" opacity={0.85} />
                  )}
                  {rm.showLabel && (
                    <text
                      x={rm.x}
                      y={BASE_Y + RIBBON_H + 14}
                      textAnchor="middle"
                      fill={rm.isExpansion ? '#e2c68f' : '#64748b'}
                      fontSize={9.5}
                      fontFamily="monospace"
                      fontWeight={rm.isExpansion ? 700 : 400}
                    >
                      {rm.isExpansion ? `D${rm.day}*` : `D${rm.day}`}
                    </text>
                  )}
                </g>
              ))}

            {/* Simple Start / End X Labels when reset markers are hidden */}
            {!showResetMarkers && n > 1 && (
              <>
                <text
                  x={PAD_L}
                  y={BASE_Y + RIBBON_H + 14}
                  textAnchor="start"
                  fill="#64748b"
                  fontSize={10}
                  fontFamily="monospace"
                >
                  Day {slicedHourly[0].day + 1}
                </text>
                <text
                  x={SVG_W - PAD_R}
                  y={BASE_Y + RIBBON_H + 14}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize={10}
                  fontFamily="monospace"
                >
                  Day {slicedHourly[n - 1].day + 1}
                </text>
              </>
            )}

            {/* Optional Goal Line */}
            {goalLine && (
              <g>
                <line
                  x1={PAD_L}
                  y1={yForValue(goalLine.value)}
                  x2={SVG_W - PAD_R}
                  y2={yForValue(goalLine.value)}
                  stroke={goalLine.color ?? '#c9a86a'}
                  strokeOpacity={0.75}
                  strokeWidth={1.2}
                  strokeDasharray="5 4"
                />
                <text
                  x={SVG_W - PAD_R - 4}
                  y={yForValue(goalLine.value) - 4}
                  textAnchor="end"
                  fill={goalLine.color ?? '#e2c68f'}
                  fontSize={9.5}
                  fontFamily="monospace"
                  fontWeight={600}
                >
                  {goalLine.label}
                </text>
              </g>
            )}

            {/* Stacked Areas */}
            {mode === 'stacked-area' &&
              stackedAreas.map((sa) => (
                <g key={sa.series.key}>
                  <path d={sa.areaD} fill={sa.series.color} fillOpacity={0.28} />
                  <path
                    d={sa.lineD}
                    fill="none"
                    stroke={sa.series.color}
                    strokeWidth={1.75}
                    strokeLinejoin="round"
                  />
                </g>
              ))}

            {/* Lines */}
            {mode === 'line' &&
              linePaths.map((lp) => (
                <path
                  key={lp.series.key}
                  d={lp.d}
                  fill="none"
                  stroke={lp.series.color}
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}

            {/* Optional Heart Ownership Ribbon */}
            {heartRibbon && n > 1 && (
              <g>
                <text
                  x={PAD_L - 6}
                  y={BASE_Y + 10}
                  textAnchor="end"
                  fill="#94a3b8"
                  fontSize={8.5}
                  fontFamily="monospace"
                >
                  Heart
                </text>
                {slicedHourly.map((pt, i) => {
                  const x0 = xForIndex(i);
                  const x1 = i < n - 1 ? xForIndex(i + 1) : SVG_W - PAD_R;
                  const w = Math.max(1, x1 - x0);
                  const asp = pt.heartAspect;
                  const fill =
                    asp >= 1 && asp <= 4 ? ASPECT_META[asp as AspectId].color : '#1e293b';
                  return (
                    <rect
                      key={pt.t}
                      x={x0}
                      y={BASE_Y + 3.5}
                      width={w + 0.4}
                      height={7}
                      fill={fill}
                      fillOpacity={asp >= 1 && asp <= 4 ? 0.85 : 0.6}
                    />
                  );
                })}
              </g>
            )}

            {/* Active Crosshair & Dots */}
            {isHovering && activePoint && (
              <g pointerEvents="none">
                <line
                  x1={xForIndex(activeIdx)}
                  y1={PAD_T}
                  x2={xForIndex(activeIdx)}
                  y2={BASE_Y}
                  stroke="#e2c68f"
                  strokeOpacity={0.75}
                  strokeWidth={1.2}
                />
                {mode === 'line' &&
                  linePaths.map((lp) => {
                    const pt = lp.coords[activeIdx];
                    if (!pt) return null;
                    return (
                      <circle
                        key={lp.series.key}
                        cx={pt.x}
                        cy={pt.y}
                        r={4}
                        fill={lp.series.color}
                        stroke="#090b10"
                        strokeWidth={1.6}
                      />
                    );
                  })}
                {mode === 'stacked-area' &&
                  stackedAreas.map((sa) => {
                    const pt = sa.topPts[activeIdx];
                    if (!pt) return null;
                    return (
                      <circle
                        key={sa.series.key}
                        cx={pt.x}
                        cy={pt.y}
                        r={3.5}
                        fill={sa.series.color}
                        stroke="#090b10"
                        strokeWidth={1.4}
                      />
                    );
                  })}
              </g>
            )}
          </svg>
        </div>
      )}

      {/* Marker Key Footer (when daily reset markers are shown) */}
      {showResetMarkers && (
        <div className="flex flex-wrap items-center justify-end gap-3 pt-0.5 text-[10px] font-mono text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rotate-45 bg-[#c9a86a] inline-block" />
            Deep Expansion
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />
            World Bane
          </span>
        </div>
      )}
    </section>
  );
};
