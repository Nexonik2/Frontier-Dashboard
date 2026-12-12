import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AspectId, AspectMeta } from '../../types/frontier';
import { ASPECT_META, formatNumber } from '../../utils/parsers';
import {
  AspectDeployedStrengthCard,
  type AspectStrengthRow,
} from '../common/AspectDeployedStrengthCard';
import { AspectEmblem } from '../common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';
import { GameIcon, type GameIconName } from '../common/GameIcon';
import { InfoPopover } from '../common/InfoPopover';

export interface AspectOverviewStrengthRow extends AspectStrengthRow {
  id: AspectId;
  meta: AspectMeta;
  tiers: Record<'Empire' | 'Kingdom' | 'City' | 'Settlement', number>;
}

export type { AspectStrengthRow };

interface AspectChartsRowProps {
  selectedAspect: AspectId | 'ALL';
  strengthRankedRows: AspectOverviewStrengthRow[];
  maxAspectTroops: number;
  unitCounts: Record<string, number>;
  dailyActivity: Array<{ day: number; byAspect: Record<AspectId, number> }>;
}

const TIER_ORDER = ['Settlement', 'City', 'Kingdom', 'Empire'] as const;
const DAILY_WINDOW_SIZE = 10;
const DAILY_CONDENSED_THRESHOLD = 12;

interface DayActivityPoint {
  day: number;
  count: number;
}

function computeNiceChartMax(rawMax: number): number {
  if (rawMax <= 0) return 10;
  if (rawMax <= 10) return Math.ceil(rawMax / 2) * 2;
  if (rawMax <= 100) return Math.ceil(rawMax / 10) * 10;
  if (rawMax <= 400) return Math.ceil(rawMax / 20) * 20;
  if (rawMax <= 1000) return Math.ceil(rawMax / 50) * 50;
  return Math.ceil(rawMax / 100) * 100;
}

function shouldShowDayTick(idx: number, total: number, dayNum: number): boolean {
  if (total <= DAILY_CONDENSED_THRESHOLD || idx === 0 || idx === total - 1) {
    return true;
  }
  const step = total <= 30 ? 5 : 10;
  const minStartGap = total <= 30 ? 2 : 3;
  const minEndGap = total <= 30 ? 2 : 4;
  return (
    dayNum % step === 0 &&
    idx >= minStartGap &&
    total - 1 - idx >= minEndGap
  );
}

interface DailyActivePlayersCardProps {
  selectedAspect: AspectId | 'ALL';
  activeMeta: AspectMeta | null;
  dayPoints: DayActivityPoint[];
}

const DailyActivePlayersCard: React.FC<DailyActivePlayersCardProps> = ({
  selectedAspect,
  activeMeta,
  dayPoints,
}) => {
  const [viewMode, setViewMode] = useState<'all' | '10d'>('all');
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isTrackDragging, setIsTrackDragging] = useState(false);
  const [scrollMetrics, setScrollMetrics] = useState<{
    progress: number;
    startIdx: number;
    endIdx: number;
  }>(() => ({
    progress: 1,
    startIdx: Math.max(0, dayPoints.length - DAILY_WINDOW_SIZE),
    endIdx: Math.max(0, dayPoints.length - 1),
  }));

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });
  const trackDragRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    travelWidth: number;
    maxScroll: number;
  }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    travelWidth: 1,
    maxScroll: 0,
  });

  const canZoom10d = dayPoints.length > DAILY_WINDOW_SIZE;
  const effectiveMode: 'all' | '10d' =
    viewMode === '10d' && canZoom10d ? '10d' : 'all';
  const is10dMode = effectiveMode === '10d';
  const isCondensed = !is10dMode && dayPoints.length > DAILY_CONDENSED_THRESHOLD;
  const showStaticCounts = is10dMode || !isCondensed;

  const { yMax, yMid, latestPoint, peakPoint, avgCount } = useMemo(() => {
    if (dayPoints.length === 0) {
      return {
        yMax: 10,
        yMid: 5,
        latestPoint: null as DayActivityPoint | null,
        peakPoint: null as DayActivityPoint | null,
        avgCount: 0,
      };
    }

    let rawMax = 0;
    let total = 0;
    let peak = dayPoints[0];
    for (const pt of dayPoints) {
      if (pt.count > rawMax) rawMax = pt.count;
      if (pt.count > peak.count) peak = pt;
      total += pt.count;
    }

    const niceMax = computeNiceChartMax(rawMax);
    return {
      yMax: niceMax,
      yMid: Math.round(niceMax / 2),
      latestPoint: dayPoints[dayPoints.length - 1],
      peakPoint: peak,
      avgCount: Math.round(total / dayPoints.length),
    };
  }, [dayPoints]);

  const hoveredPoint = useMemo(() => {
    if (hoveredDay === null) return null;
    return dayPoints.find((p) => p.day === hoveredDay) ?? null;
  }, [dayPoints, hoveredDay]);

  const updateScrollMetrics = useCallback(() => {
    const el = scrollRef.current;
    if (!el || dayPoints.length <= DAILY_WINDOW_SIZE) {
      setScrollMetrics({
        progress: 1,
        startIdx: 0,
        endIdx: Math.max(0, dayPoints.length - 1),
      });
      return;
    }
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const progress =
      maxScroll > 0 ? Math.min(1, Math.max(0, el.scrollLeft / maxScroll)) : 1;
    const maxStartIdx = Math.max(0, dayPoints.length - DAILY_WINDOW_SIZE);
    const startIdx = Math.round(progress * maxStartIdx);
    const endIdx = Math.min(dayPoints.length - 1, startIdx + DAILY_WINDOW_SIZE - 1);
    setScrollMetrics({ progress, startIdx, endIdx });
  }, [dayPoints.length]);

  useEffect(() => {
    if (!is10dMode) return;
    const raf = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      el.scrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
      updateScrollMetrics();
    });
    return () => cancelAnimationFrame(raf);
  }, [is10dMode, dayPoints.length, updateScrollMetrics]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!is10dMode || e.pointerType !== 'mouse' || e.button !== 0) return;
    const el = scrollRef.current;
    if (!el) return;
    e.preventDefault();
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
    setIsDragging(true);
    setHoveredDay(null);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 3) {
      drag.moved = true;
    }
    el.scrollLeft = drag.startScrollLeft - dx;
    updateScrollMetrics();
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    drag.active = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    requestAnimationFrame(() => {
      drag.moved = false;
    });
  };

  const step10dWindow = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const colWidth = el.scrollWidth / Math.max(1, dayPoints.length);
    el.scrollBy({
      left: direction * colWidth * 5,
      behavior: 'smooth',
    });
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = scrollRef.current;
    if (!el || dayPoints.length <= DAILY_WINDOW_SIZE) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (rect.width <= 0 || maxScroll <= 0) return;

    const thumbWidthPx = rect.width * (DAILY_WINDOW_SIZE / dayPoints.length);
    const travelWidth = Math.max(1, rect.width - thumbWidthPx);
    const currentThumbLeft = (el.scrollLeft / maxScroll) * travelWidth;
    const localX = e.clientX - rect.left;

    if (localX < currentThumbLeft || localX > currentThumbLeft + thumbWidthPx) {
      const ratio = Math.min(1, Math.max(0, (localX - thumbWidthPx / 2) / travelWidth));
      el.scrollLeft = ratio * maxScroll;
      updateScrollMetrics();
    }

    trackDragRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      travelWidth,
      maxScroll,
    };
    setIsTrackDragging(true);
    setHoveredDay(null);
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = trackDragRef.current;
    if (!drag.active) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - drag.startX;
    const nextScroll = drag.startScrollLeft + (dx / drag.travelWidth) * drag.maxScroll;
    el.scrollLeft = Math.min(drag.maxScroll, Math.max(0, nextScroll));
    updateScrollMetrics();
  };

  const handleTrackPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!trackDragRef.current.active) return;
    trackDragRef.current.active = false;
    setIsTrackDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const colPadClass = showStaticCounts
    ? 'px-1'
    : dayPoints.length <= 20
      ? 'px-0.5'
      : dayPoints.length <= 32
        ? 'px-[1.5px]'
        : 'px-[1px]';

  const barRadiusClass = showStaticCounts
    ? 'rounded-t-md'
    : dayPoints.length <= 30
      ? 'rounded-t-sm'
      : 'rounded-t-[2px]';

  const windowStartDay = dayPoints[scrollMetrics.startIdx]?.day ?? 1;
  const windowEndDay =
    dayPoints[scrollMetrics.endIdx]?.day ??
    dayPoints[dayPoints.length - 1]?.day ??
    1;
  const thumbWidthPct =
    dayPoints.length > 0
      ? Math.min(100, (DAILY_WINDOW_SIZE / dayPoints.length) * 100)
      : 100;
  const thumbLeftPct = scrollMetrics.progress * Math.max(0, 100 - thumbWidthPct);

  return (
    <section
      style={getAspectTopBorderStyle(selectedAspect)}
      className="relative rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5"
    >
      <AspectTopGlow aspectId={selectedAspect} />
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="font-display text-sm font-bold tracking-wide text-slate-100 truncate">
            Daily Active Players ({activeMeta ? activeMeta.name : 'All'})
          </h3>
          <InfoPopover
            title="Daily Active Players"
            description="Counts all unique players who deployed at least 1 army on each specific Game Day. Use All for the full-season trend or 10D to drag through 10-day windows with exact counts."
          />
        </div>

        {canZoom10d && (
          <div
            role="group"
            aria-label="Daily chart range"
            className="inline-flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode('10d')}
              aria-pressed={is10dMode}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                is10dMode
                  ? 'bg-slate-800 text-slate-100 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              10D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all')}
              aria-pressed={!is10dMode}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                !is10dMode
                  ? 'bg-slate-800 text-slate-100 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All
            </button>
          </div>
        )}
      </div>

      {dayPoints.length === 0 ? (
        <div className="text-xs text-slate-500 py-10 text-center">
          No daily activity history recorded yet.
        </div>
      ) : (
        <div className="space-y-1.5">
          {/* Fixed-height Live Readout & Window Strip */}
          <div className="min-h-[20px] flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
            {hoveredPoint && !isDragging ? (
              <>
                <span className="truncate">
                  <span className="text-slate-100 font-semibold">
                    Day {hoveredPoint.day}:
                  </span>{' '}
                  <span
                    className={
                      activeMeta ? activeMeta.badgeText : 'text-sky-300 font-semibold'
                    }
                  >
                    {formatNumber(hoveredPoint.count)}
                  </span>{' '}
                  <span className="text-slate-400">
                    {hoveredPoint.count === 1 ? 'player' : 'players'}
                  </span>
                </span>
                <span className="text-slate-500 shrink-0">
                  Avg {formatNumber(avgCount)}
                </span>
              </>
            ) : (
              <>
                <span className="truncate">
                  {latestPoint && (
                    <>
                      D{latestPoint.day}:{' '}
                      <strong className="text-slate-200">
                        {formatNumber(latestPoint.count)}
                      </strong>
                    </>
                  )}
                  {peakPoint && (
                    <>
                      {' · '}Peak{' '}
                      <strong className="text-slate-200">
                        {formatNumber(peakPoint.count)}
                      </strong>{' '}
                      <span className="text-slate-500">(D{peakPoint.day})</span>
                    </>
                  )}
                  {' · '}
                  Avg <strong className="text-slate-200">{formatNumber(avgCount)}</strong>
                </span>

                {is10dMode && (
                  <div className="inline-flex items-center gap-0.5 shrink-0 text-[10px] text-slate-400">
                    <button
                      type="button"
                      onClick={() => step10dWindow(-1)}
                      disabled={scrollMetrics.startIdx <= 0}
                      aria-label="Scroll earlier 5 days"
                      className="p-0.5 rounded hover:bg-slate-800 hover:text-slate-200 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-0.5 text-slate-300">
                      D{windowStartDay}–D{windowEndDay}
                    </span>
                    <button
                      type="button"
                      onClick={() => step10dWindow(1)}
                      disabled={scrollMetrics.endIdx >= dayPoints.length - 1}
                      aria-label="Scroll later 5 days"
                      className="p-0.5 rounded hover:bg-slate-800 hover:text-slate-200 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Pinned Y-Axis + Unified Columns */}
          <div className="flex items-stretch gap-1.5 min-w-0">
            {/* Pinned Left Y-Axis */}
            <div className="w-7 shrink-0 flex flex-col select-none" aria-hidden="true">
              <div className="h-4" />
              <div className="relative h-32 text-[9px] font-mono text-slate-500 text-right pr-1">
                <span className="absolute right-1 top-0 -translate-y-1/2 leading-none">
                  {yMax}
                </span>
                <span className="absolute right-1 top-1/2 -translate-y-1/2 leading-none">
                  {yMid}
                </span>
                <span className="absolute right-1 bottom-0 translate-y-1/2 leading-none">
                  0
                </span>
              </div>
              <div className="h-5" />
            </div>

            {/* Chart Viewport */}
            <div
              ref={scrollRef}
              onScroll={is10dMode ? updateScrollMetrics : undefined}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onDragStart={(e) => e.preventDefault()}
              onMouseLeave={() => setHoveredDay(null)}
              title={is10dMode ? 'Drag horizontally to pan across days' : undefined}
              className={`flex-1 min-w-0 ${
                is10dMode
                  ? `overflow-x-auto no-scrollbar select-none ${
                      isDragging ? 'cursor-grabbing' : 'cursor-grab'
                    }`
                  : 'overflow-hidden'
              }`}
            >
              <div
                style={
                  is10dMode
                    ? { width: `${(dayPoints.length / DAILY_WINDOW_SIZE) * 100}%` }
                    : undefined
                }
                className={`relative flex items-stretch ${is10dMode ? '' : 'w-full'}`}
              >
                {/* Horizontal Reference Gridlines */}
                <div
                  className="pointer-events-none absolute inset-x-0 top-4 h-32"
                  aria-hidden="true"
                >
                  <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-800/70" />
                  <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-800/70" />
                  <div className="absolute inset-x-0 bottom-0 border-b border-slate-800" />
                </div>

                {/* Unified Bar + Count + Day Label Columns */}
                {dayPoints.map((pt, idx) => {
                  const heightPct =
                    pt.count > 0 ? Math.min(100, (pt.count / yMax) * 100) : 0;
                  const isHovered = hoveredDay === pt.day && !isDragging;
                  const showTick =
                    is10dMode || shouldShowDayTick(idx, dayPoints.length, pt.day);
                  const isEdgeFirst = !is10dMode && idx === 0;
                  const isEdgeLast = !is10dMode && idx === dayPoints.length - 1;

                  return (
                    <div
                      key={pt.day}
                      onMouseEnter={() => {
                        if (!dragStateRef.current.active) {
                          setHoveredDay(pt.day);
                        }
                      }}
                      onClick={() => {
                        if (!dragStateRef.current.moved) {
                          setHoveredDay((prev) => (prev === pt.day ? null : pt.day));
                        }
                      }}
                      className={`relative flex-1 min-w-0 flex flex-col items-center ${colPadClass}`}
                      title={`Day ${pt.day}: ${pt.count} active players`}
                    >
                      {/* Bar Cell */}
                      <div className="relative w-full mt-4 h-32 flex items-end justify-center">
                        {showStaticCounts && (
                          <span
                            style={{ bottom: `calc(${heightPct}% + 3px)` }}
                            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 text-[10px] font-mono leading-none whitespace-nowrap transition-opacity duration-150 ${
                              hoveredDay !== null && !isDragging
                                ? isHovered
                                  ? 'text-slate-100 font-semibold opacity-100'
                                  : 'text-slate-400 opacity-50'
                                : 'text-slate-300 opacity-100'
                            }`}
                          >
                            {pt.count}
                          </span>
                        )}

                        <div
                          style={{
                            height: `${heightPct}%`,
                            minHeight: pt.count > 0 ? '2px' : '0px',
                          }}
                          className={`w-full ${showStaticCounts ? 'max-w-[26px]' : ''} ${barRadiusClass} transition-all duration-300 ${
                            activeMeta ? activeMeta.barFill : 'bg-sky-400'
                          } ${
                            hoveredDay !== null && !isDragging
                              ? isHovered
                                ? 'opacity-100 brightness-110'
                                : 'opacity-40'
                              : 'opacity-90'
                          }`}
                        />
                      </div>

                      {/* X-Axis Day Tick */}
                      <div className="relative w-full h-5 flex items-center justify-center">
                        {showTick && (
                          <span
                            className={`text-[10px] font-mono leading-none whitespace-nowrap ${
                              isHovered ? 'text-slate-200 font-semibold' : 'text-slate-400'
                            } ${
                              isEdgeFirst
                                ? 'absolute left-0'
                                : isEdgeLast
                                  ? 'absolute right-0'
                                  : ''
                            }`}
                          >
                            {pt.day}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 10D Draggable Timeline Position Indicator */}
          {is10dMode && (
            <div
              onPointerDown={handleTrackPointerDown}
              onPointerMove={handleTrackPointerMove}
              onPointerUp={handleTrackPointerEnd}
              onPointerCancel={handleTrackPointerEnd}
              onDragStart={(e) => e.preventDefault()}
              role="slider"
              aria-label="Pan 10-day timeline"
              aria-valuemin={1}
              aria-valuemax={Math.max(1, dayPoints.length - DAILY_WINDOW_SIZE + 1)}
              aria-valuenow={scrollMetrics.startIdx + 1}
              title="Drag left or right to pan across days"
              className={`ml-8 py-1.5 select-none touch-none ${
                isTrackDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <div className="h-2 rounded-full bg-slate-950 border border-slate-800/80 relative overflow-hidden">
                <div
                  style={{
                    width: `${thumbWidthPct}%`,
                    left: `${thumbLeftPct}%`,
                  }}
                  className={`absolute top-0 bottom-0 rounded-full transition-opacity ${
                    activeMeta ? activeMeta.barFill : 'bg-sky-400'
                  } ${isTrackDragging ? 'opacity-95' : 'opacity-70 hover:opacity-90'}`}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export const AspectChartsRow: React.FC<AspectChartsRowProps> = ({
  selectedAspect,
  strengthRankedRows,
  maxAspectTroops,
  unitCounts,
  dailyActivity,
}) => {
  const activeMeta = selectedAspect === 'ALL' ? null : ASPECT_META[selectedAspect];

  const archerCount = (unitCounts.Archer ?? 0) + (unitCounts.Crossbowman ?? 0);
  const scopedTotalTroops =
    (unitCounts.Knight ?? 0) + archerCount + (unitCounts.Scout ?? 0);

  const unitRows: Array<{
    label: string;
    icon: GameIconName;
    count: number;
    bar: string;
    border: string;
    text: string;
  }> = [
    {
      label: 'Knights',
      icon: 'knight',
      count: unitCounts.Knight ?? 0,
      bar: 'bg-[#c8964e]',
      border: 'border-[#c8964e]',
      text: 'text-[#deb26f]',
    },
    {
      label: 'Archers',
      icon: 'archer',
      count: archerCount,
      bar: 'bg-[#5d8aa8]',
      border: 'border-[#5d8aa8]',
      text: 'text-[#86b1cf]',
    },
    {
      label: 'Scouts',
      icon: 'scout',
      count: unitCounts.Scout ?? 0,
      bar: 'bg-[#6e9e77]',
      border: 'border-[#6e9e77]',
      text: 'text-[#90bd98]',
    },
  ];

  const orderedAspects = [...strengthRankedRows].sort((a, b) => a.id - b.id);

  const dayPoints: DayActivityPoint[] = dailyActivity.map((entry) => {
    const count =
      selectedAspect === 'ALL'
        ? ([1, 2, 3, 4] as AspectId[]).reduce(
            (s, id) => s + (entry.byAspect[id] ?? 0),
            0
          )
        : (entry.byAspect[selectedAspect] ?? 0);
    return { day: entry.day + 1, count };
  });

  return (
    <div className="space-y-4">
      {/* Row 1: Aspect Deployed Strength + Daily Active Players */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <AspectDeployedStrengthCard
          className="lg:col-span-2"
          selectedAspect={selectedAspect}
          rows={strengthRankedRows}
          maxAspectTroops={maxAspectTroops}
        />

        <DailyActivePlayersCard
          selectedAspect={selectedAspect}
          activeMeta={activeMeta}
          dayPoints={dayPoints}
        />
      </div>

      {/* Row 2: Scoped Troop Composition + Realm Tiers by Aspect (Settlement -> Empire) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section
          style={getAspectTopBorderStyle(selectedAspect)}
          className="relative rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-4"
        >
          <AspectTopGlow aspectId={selectedAspect} />
          <div className="relative flex items-center gap-1.5">
            <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">
              Troop Composition ({activeMeta ? activeMeta.name : 'All'})
            </h3>
            <InfoPopover
              title="Troop Composition"
              align="left"
              description="Counts all currently deployed armies and unit types across the selected scope and all map floors."
            />
          </div>

          <div className="space-y-3 my-auto">
            {unitRows.map((u) => {
              const pct =
                scopedTotalTroops > 0 ? (u.count / scopedTotalTroops) * 100 : 0;
              return (
                <div key={u.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`inline-flex items-center gap-2 font-medium ${u.text}`}>
                      <span
                        className={`inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-950 border-[2.5px] ${u.border} shrink-0 overflow-hidden`}
                      >
                        <GameIcon name={u.icon} size="xs" />
                      </span>
                      <span>{u.label}</span>
                    </span>
                    <span className="font-mono text-slate-200">
                      {formatNumber(u.count)}{' '}
                      <span className="text-slate-500">({Math.round(pct)}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full ${u.bar} transition-all duration-500`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Common Vertical Grouped Bar Chart (Settlement -> City -> Kingdom -> Empire) */}
        <section className="lg:col-span-2 rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">Realm Tiers by Aspect</h3>
              <InfoPopover
                title="Realm Tiers by Aspect"
                description="Compares the number of settled Realms in each Castle tier (Settlement, City, Kingdom, Empire) across all four Aspects. Each tier group uses its own independent vertical scale (relative to the highest Aspect in that tier) so smaller higher-tier counts remain easy to compare."
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-[11px]">
              {orderedAspects.map((r) => {
                const isHighlighted =
                  selectedAspect === 'ALL' || selectedAspect === r.id;
                return (
                  <span
                    key={r.id}
                    className={`inline-flex items-center gap-1.5 text-slate-300 transition-opacity duration-300 ${
                      isHighlighted ? 'opacity-100' : 'opacity-30'
                    }`}
                  >
                    <AspectEmblem aspectId={r.id} size="xs" />
                    <span className={r.meta.badgeText}>{r.meta.name}</span>
                  </span>
                );
              })}
            </div>
          </div>

          <div className="pt-1">
            <div className="h-40 grid grid-cols-4 gap-1.5 sm:gap-6 border-b border-slate-800 pb-1.5 px-0.5 sm:px-2">
              {TIER_ORDER.map((tier) => {
                const tierMax = Math.max(
                  1,
                  ...orderedAspects.map((r) => r.tiers[tier])
                );

                return (
                  <div
                    key={tier}
                    className="h-full flex items-end justify-center gap-1 sm:gap-2"
                  >
                    {orderedAspects.map((row) => {
                      const isHighlighted =
                        selectedAspect === 'ALL' || selectedAspect === row.id;
                      const count = row.tiers[tier];
                      const heightPct = count > 0 ? (count / tierMax) * 100 : 0;
                      return (
                        <div
                          key={row.id}
                          className={`flex-1 max-w-[22px] h-full flex flex-col items-center justify-end gap-1 group transition-opacity duration-300 ${
                            isHighlighted ? 'opacity-100' : 'opacity-25'
                          }`}
                          title={`${row.meta.name} ${tier}: ${count}`}
                        >
                          <span className="text-[10px] font-mono text-slate-300 shrink-0">
                            {count}
                          </span>
                          <div className="flex-1 w-full flex items-end">
                            <div
                              style={{
                                height: `${heightPct}%`,
                                minHeight: count > 0 ? '4px' : '2px',
                              }}
                              className={`w-full rounded-t-sm transition-all duration-500 ${
                                count > 0 ? row.meta.barFill : 'bg-slate-800/60'
                              } opacity-95 group-hover:opacity-100`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Tier X-Axis Labels + Per-Tier Totals */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-6 px-0.5 sm:px-2 pt-1.5 text-center">
              {TIER_ORDER.map((tier) => {
                const tierTotal = orderedAspects.reduce(
                  (sum, r) => sum + r.tiers[tier],
                  0
                );
                return (
                  <div key={tier} className="min-w-0">
                    <span className="text-[10px] sm:text-[11px] font-medium text-slate-300 truncate block">
                      {tier}{' '}
                      <span className="text-slate-500 font-mono">
                        ({formatNumber(tierTotal)})
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};