import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Shield, Swords, Zap } from 'lucide-react';
import type {
  AspectId,
  NormalizedDeepSite,
  NormalizedRealm,
} from '../../types/frontier';
import {
  ASPECT_META,
  calcDeepSurvival,
  formatDeepDrainRate,
  formatDeepSurvivalDuration,
  formatDeepSurvivalTooltip,
  formatNumber,
  getDeepSurvivalColorClass,
  normalizeTroopCategory,
} from '../../utils/parsers';
import { formatPlayerIdentity, type PlayerProfileMap } from '../../utils/identity';
import { ASPECT_SPRITE_SRC, AspectEmblem } from '../common/AspectEmblem';
import { GAME_ICON_SRC, GameIcon, type GameIconName } from '../common/GameIcon';
import { BoostPill, formatArmyBoostBadges, OathPill } from '../common/OathBadges';

interface DeepHexRadarMapProps {
  deepSites: NormalizedDeepSite[];
  gatePoints?: number[];
  selectedAspect: AspectId | 'ALL';
  realmByEntityId: Map<string, NormalizedRealm>;
  profiles: PlayerProfileMap;
  onSelectPlayer: (realm: NormalizedRealm) => void;
}

interface PositionedDeepSite {
  site: NormalizedDeepSite;
  x: number;
  y: number;
  radius: number;
}

interface SiteTypeVisual {
  shortLabel: string;
  color: string;
  badgeClass: string;
  icon: GameIconName;
  payoutIcon?: GameIconName;
}

const SITE_TYPE_VISUALS: Record<'heart' | 0 | 1 | 2 | 3, SiteTypeVisual> = {
  heart: {
    shortLabel: 'Heart',
    color: '#F5C43D',
    badgeClass: 'bg-[#F5C43D]/12 border-[#F5C43D]/35',
    icon: 'heart',
  },
  0: {
    shortLabel: 'Archive',
    color: '#F3D08A',
    badgeClass: 'bg-[#F3D08A]/10 border-[#F3D08A]/30',
    icon: 'archive',
  },
  1: {
    shortLabel: 'Core',
    color: '#A864F5',
    badgeClass: 'bg-[#A864F5]/12 border-[#A864F5]/35',
    icon: 'core',
    payoutIcon: 'essence',
  },
  2: {
    shortLabel: 'Mine',
    color: '#d9823b',
    badgeClass: 'bg-orange-900/25 border-orange-700/45',
    icon: 'mine',
    payoutIcon: 'labor',
  },
  3: {
    shortLabel: 'Altar',
    color: '#E53E3E',
    badgeClass: 'bg-[#E53E3E]/12 border-[#E53E3E]/35',
    icon: 'altar',
  },
};

const SITE_LEGEND_ITEMS: Array<{ key: 'heart' | 0 | 2 | 1 | 3; label: string }> = [
  { key: 'heart', label: 'Heart' },
  { key: 0, label: 'Archive' },
  { key: 2, label: 'Labor Mine' },
  { key: 1, label: 'Essence Core' },
  { key: 3, label: 'Bane Altar' },
];

interface MapLayout {
  viewBox: string;
  svgMaxWidth: number;
  glowRadius: number;
  spokeRadius: number;
  outerPerimeterRadius: number;
  gateX: number;
  gateY: number;
}

const DEFAULT_MAP_LAYOUT: MapLayout = {
  viewBox: '-305 -245 610 490',
  svgMaxWidth: 680,
  glowRadius: 214,
  spokeRadius: 196,
  outerPerimeterRadius: 206,
  gateX: 214,
  gateY: 190,
};

// Canonical clockwise diagonal gate corners matching DeepDay.points[aspectId - 1]
// (0 = NW, 1 = NE, 2 = SE, 3 = SW)
const CORNER_SLOTS: ReadonlyArray<{
  dir: 'NW' | 'NE' | 'SE' | 'SW';
  sx: -1 | 1;
  sy: -1 | 1;
}> = [
  { dir: 'NW', sx: -1, sy: -1 },
  { dir: 'NE', sx: 1, sy: -1 },
  { dir: 'SE', sx: 1, sy: 1 },
  { dir: 'SW', sx: -1, sy: 1 },
];

const DEFAULT_GATE_POINTS = [0, 1, 2, 3];

function resolveDiagonalGates(
  gatePoints: number[] | undefined,
  gateX: number,
  gateY: number
): Array<{
  aspectId: AspectId;
  dir: 'NW' | 'NE' | 'SE' | 'SW';
  x: number;
  y: number;
}> {
  const isValidPermutation =
    Array.isArray(gatePoints) &&
    gatePoints.length === 4 &&
    new Set(gatePoints).size === 4 &&
    gatePoints.every((idx) => Number.isInteger(idx) && idx >= 0 && idx <= 3);

  const points = isValidPermutation ? gatePoints : DEFAULT_GATE_POINTS;

  return ([1, 2, 3, 4] as AspectId[]).map((aspectId) => {
    const slot = CORNER_SLOTS[points[aspectId - 1]];
    return {
      aspectId,
      dir: slot.dir,
      x: slot.sx * gateX,
      y: slot.sy * gateY,
    };
  });
}

function getSiteTypeVisual(site: NormalizedDeepSite): SiteTypeVisual {
  if (site.isHeart) return SITE_TYPE_VISUALS.heart;
  if (site.kindCode === 1 || site.kindCode === 2 || site.kindCode === 3) {
    return SITE_TYPE_VISUALS[site.kindCode];
  }
  return SITE_TYPE_VISUALS[0];
}

function getSiteMaxSlots(site: NormalizedDeepSite): number {
  if (typeof site.maxGuardSlots === 'number' && site.maxGuardSlots > 0) {
    return site.maxGuardSlots;
  }
  return 4;
}

function getSiteDisplayName(site: NormalizedDeepSite): string {
  return site.isHeart ? 'The Heart' : site.kindName;
}

function getSitePayoutText(site: NormalizedDeepSite): string {
  if (site.isHeart) return '+2 Height & +2 Glory / tick';
  if (site.kindCode === 0) return '+1 Height & +1 Glory / tick';
  if (site.kindCode === 1) return '960 Essence / min';
  if (site.kindCode === 2) return '960 Labor / min';
  return '+1 Bane & +1 Glory / tick';
}

function formatCompactTroops(troops: number): string {
  if (troops >= 1000) {
    return `${(troops / 1000).toFixed(troops >= 10_000 ? 0 : 1)}k`;
  }
  return formatNumber(Math.round(troops));
}

function getHexPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    const px = cx + radius * Math.cos(angle);
    const py = cy + radius * Math.sin(angle);
    pts.push(`${px.toFixed(2)},${py.toFixed(2)}`);
  }
  return pts.join(' ');
}

function getFlatTopHexPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i;
    const px = cx + radius * Math.cos(angle);
    const py = cy + radius * Math.sin(angle);
    pts.push(`${px.toFixed(2)},${py.toFixed(2)}`);
  }
  return pts.join(' ');
}

export const DeepHexRadarMap: React.FC<DeepHexRadarMapProps> = ({
  deepSites,
  gatePoints,
  selectedAspect,
  realmByEntityId,
  profiles,
  onSelectPlayer,
}) => {
  const defaultSiteNumber = useMemo(() => {
    const heart = deepSites.find((s) => s.isHeart) ?? deepSites.find((s) => s.ring === 1);
    return heart?.siteNumber ?? deepSites[0]?.siteNumber ?? null;
  }, [deepSites]);

  const [selectedSiteNumber, setSelectedSiteNumber] = useState<number | null>(
    defaultSiteNumber
  );
  const [hoveredSiteNumber, setHoveredSiteNumber] = useState<number | null>(null);

  useEffect(() => {
    if (deepSites.length === 0) {
      setSelectedSiteNumber(null);
      return;
    }
    const stillExists =
      selectedSiteNumber !== null &&
      deepSites.some((s) => s.siteNumber === selectedSiteNumber);
    if (!stillExists) {
      setSelectedSiteNumber(defaultSiteNumber);
    }
  }, [deepSites, selectedSiteNumber, defaultSiteNumber]);

  const { positionedSites, ringGuides, mapLayout } = useMemo(() => {
    if (deepSites.length === 0) {
      return {
        positionedSites: [] as PositionedDeepSite[],
        ringGuides: [] as Array<{ ring: number; radius: number }>,
        mapLayout: DEFAULT_MAP_LAYOUT,
      };
    }

    const heartSite =
      deepSites.find((s) => s.isHeart) ??
      (deepSites.filter((s) => s.ring === 1).length === 1
        ? deepSites.find((s) => s.ring === 1)
        : undefined);

    const groupedByRing = new Map<number, NormalizedDeepSite[]>();
    for (const site of deepSites) {
      if (heartSite && site.entityId === heartSite.entityId) continue;
      const list = groupedByRing.get(site.ring) ?? [];
      list.push(site);
      groupedByRing.set(site.ring, list);
    }

    const outerRings = Array.from(groupedByRing.keys()).sort((a, b) => a - b);
    const ringCount = outerRings.length;

    const HEART_RADIUS = 32;
    const OUTER_NODE_RADIUS = 26;
    const FIRST_RING_RADIUS = ringCount === 1 ? 116 : 98;
    const RING_STEP = 78;
    const MIN_CHORD_SPACING = 76;

    const nodes: PositionedDeepSite[] = [];
    const guides: Array<{ ring: number; radius: number }> = [];

    if (heartSite) {
      nodes.push({
        site: heartSite,
        x: 0,
        y: 0,
        radius: HEART_RADIUS,
      });
    }

    let prevRadius = 0;
    outerRings.forEach((ringNum, ringIdx) => {
      const ringSites = [...(groupedByRing.get(ringNum) ?? [])].sort(
        (a, b) => a.siteNumber - b.siteNumber
      );
      const count = ringSites.length;
      const isHexRing = count >= 6 && count % 6 === 0;
      const stepsPerSide = isHexRing ? count / 6 : 0;
      const minRingRadius =
        count > 1
          ? isHexRing
            ? stepsPerSide * MIN_CHORD_SPACING
            : MIN_CHORD_SPACING / (2 * Math.sin(Math.PI / count))
          : 0;
      const targetRadius =
        ringIdx === 0 ? FIRST_RING_RADIUS : prevRadius + RING_STEP;
      const radius = Math.max(targetRadius, minRingRadius);
      prevRadius = radius;

      guides.push({ ring: ringNum, radius });

      const perimeterSpacing = isHexRing
        ? (6 * radius) / count
        : (2 * Math.PI * radius) / count;
      const maxArcNodeRadius =
        count > 1 ? Math.floor(perimeterSpacing * 0.4) : 30;
      const nodeRadius = Math.max(
        18,
        Math.min(OUTER_NODE_RADIUS, maxArcNodeRadius)
      );

      // In-game Deep rings spawn the 6 corner vertices first (idx 0..5: E, SE, SW, W, NW, NE)
      // and append interior edge sites on expansion (idx 6..11: ESE, S, WSW, WNW, N, ENE on Ring 2).
      ringSites.forEach((site, idx) => {
        let x: number;
        let y: number;
        if (isHexRing) {
          const side = idx % 6;
          const step = Math.floor(idx / 6);
          const t = step / stepsPerSide;
          const a0 = (side * Math.PI) / 3;
          const a1 = (((side + 1) % 6) * Math.PI) / 3;
          x = radius * ((1 - t) * Math.cos(a0) + t * Math.cos(a1));
          y = radius * ((1 - t) * Math.sin(a0) + t * Math.sin(a1));
        } else {
          const angle = (idx / count) * Math.PI * 2;
          x = radius * Math.cos(angle);
          y = radius * Math.sin(angle);
        }
        nodes.push({
          site,
          x,
          y,
          radius: nodeRadius,
        });
      });
    });

    const maxRingRadius =
      guides.length > 0 ? guides[guides.length - 1].radius : 76;
    const spokeRadius = maxRingRadius + 32;
    const outerPerimeterRadius = maxRingRadius + 42;
    const glowRadius = maxRingRadius + 50;
    const gateX = Math.round(maxRingRadius * 0.78 + 90);
    const gateY = Math.round(maxRingRadius * 0.866 + 36);

    let maxSiteExtentX = 0;
    let maxSiteExtentY = 0;
    for (const n of nodes) {
      const extentX = Math.abs(n.x) + Math.max(n.radius + 6, 36);
      const extentY = Math.abs(n.y) + n.radius + (n.site.isHeart ? 18 : 12);
      if (extentX > maxSiteExtentX) maxSiteExtentX = extentX;
      if (extentY > maxSiteExtentY) maxSiteExtentY = extentY;
    }

    const halfW = Math.ceil(
      Math.max(gateX + 62 + 16, outerPerimeterRadius + 16, maxSiteExtentX + 12)
    );
    const halfH = Math.ceil(
      Math.max(
        gateY + 14 + 18,
        outerPerimeterRadius * 0.866 + 16,
        maxSiteExtentY + 16
      )
    );
    const viewBoxWidth = halfW * 2;
    const viewBoxHeight = halfH * 2;
    const viewBox = `${-halfW} ${-halfH} ${viewBoxWidth} ${viewBoxHeight}`;
    const svgMaxWidth = Math.round(viewBoxWidth * 1.12);

    return {
      positionedSites: nodes,
      ringGuides: guides,
      mapLayout: {
        viewBox,
        svgMaxWidth,
        glowRadius,
        spokeRadius,
        outerPerimeterRadius,
        gateX,
        gateY,
      },
    };
  }, [deepSites]);

  const diagonalGates = useMemo(
    () => resolveDiagonalGates(gatePoints, mapLayout.gateX, mapLayout.gateY),
    [gatePoints, mapLayout.gateX, mapLayout.gateY]
  );

  const activeSite = useMemo(() => {
    if (selectedSiteNumber === null) return deepSites[0] ?? null;
    return deepSites.find((s) => s.siteNumber === selectedSiteNumber) ?? deepSites[0] ?? null;
  }, [deepSites, selectedSiteNumber]);

  if (deepSites.length === 0) {
    return (
      <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-6 text-center text-xs text-slate-500">
        No active Deep sites found to render on the Deep Structures Map.
      </section>
    );
  }

  const activeSiteVisual = activeSite ? getSiteTypeVisual(activeSite) : null;

  return (
    <section className="rounded-xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-3.5 sm:px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">Deep Structures Map</h3>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border-2 border-[#F5C43D] bg-[#F5C43D]/20" />
            Aspect Controlled
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
            Unoccupied
          </span>
          <span className="inline-flex items-center gap-1.5">
            <GameIcon name="skull" size="xs" />
            Beast Guarded
          </span>
        </div>
      </div>

      {/* Top: Full-Width Concentric Hex-Ring Map + Legend */}
      <div className="p-3 sm:p-5 flex flex-col items-center gap-3.5 bg-slate-950/50 border-b border-slate-800">
        <div className="relative w-full flex items-center justify-center">
          <svg
            viewBox={mapLayout.viewBox}
            style={{ maxWidth: `${mapLayout.svgMaxWidth}px` }}
            className="w-full h-auto select-none"
            role="img"
            aria-label="Deep Structures Map"
          >
            <defs>
              <radialGradient id="deepRadarGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F5C43D" stopOpacity="0.16" />
                <stop offset="48%" stopColor="#2a221c" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#090b10" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Subtle Radar Background Glow */}
            <circle cx={0} cy={0} r={mapLayout.glowRadius} fill="url(#deepRadarGlow)" />

            {/* Subtle Radial Spokes along the 6 Flat-Top Hex Vertices */}
            {[0, 60, 120, 180, 240, 300].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1={0}
                  y1={0}
                  x2={(mapLayout.spokeRadius * Math.cos(rad)).toFixed(2)}
                  y2={(mapLayout.spokeRadius * Math.sin(rad)).toFixed(2)}
                  stroke="#2c3345"
                  strokeOpacity={0.5}
                  strokeWidth={1}
                  strokeDasharray="3 4"
                />
              );
            })}

            {/* Concentric Flat-Top Hexagon Rings (matching in-game golden Deep rings) */}
            {ringGuides.map((g) => (
              <polygon
                key={g.ring}
                points={getFlatTopHexPoints(0, 0, g.radius)}
                fill="none"
                stroke="#dfaa54"
                strokeOpacity={0.38}
                strokeWidth={1.6}
              />
            ))}

            {/* Outer Subtle Perimeter Hex */}
            <polygon
              points={getFlatTopHexPoints(0, 0, mapLayout.outerPerimeterRadius)}
              fill="none"
              stroke="#1e2330"
              strokeWidth={1}
              strokeDasharray="4 4"
            />

            {/* Dynamic Diagonal Corner Aspect Gates (from DeepDay.points[aspectId - 1]) */}
            {diagonalGates.map((gate) => {
              const meta = ASPECT_META[gate.aspectId];
              const dimmed =
                selectedAspect !== 'ALL' && selectedAspect !== gate.aspectId;

              return (
                <g
                  key={gate.dir}
                  transform={`translate(${gate.x}, ${gate.y})`}
                  style={{ opacity: dimmed ? 0.35 : 1 }}
                >
                  <rect
                    x={-62}
                    y={-14}
                    width={124}
                    height={28}
                    rx={14}
                    fill="#11141c"
                    stroke={meta.color}
                    strokeOpacity={0.7}
                    strokeWidth={1.4}
                  />
                  <image
                    href={ASPECT_SPRITE_SRC[gate.aspectId]}
                    x={-52}
                    y={-9}
                    width={18}
                    height={18}
                    preserveAspectRatio="xMidYMid meet"
                  />
                  <text
                    x={10}
                    y={4}
                    textAnchor="middle"
                    fill={meta.color}
                    fontSize={10}
                    fontWeight={700}
                    letterSpacing="0.05em"
                  >
                    {gate.dir} · {meta.name.toUpperCase()}
                  </text>
                </g>
              );
            })}

            {/* Site Hex Nodes */}
            {positionedSites.map(({ site, x, y, radius }) => {
              const maxSlots = getSiteMaxSlots(site);
              const isSelected = activeSite?.siteNumber === site.siteNumber;
              const isHovered = hoveredSiteNumber === site.siteNumber;
              const isDimmed =
                selectedAspect !== 'ALL' && site.controllingAspect !== selectedAspect;
              const aspectMeta = site.controllingAspect
                ? ASPECT_META[site.controllingAspect]
                : null;
              const siteVisual = getSiteTypeVisual(site);

              const strokeColor = aspectMeta
                ? aspectMeta.color
                : site.isUnoccupied
                  ? '#64748b'
                  : '#475569';
              const fillColor = aspectMeta
                ? aspectMeta.color
                : site.isUnoccupied
                  ? '#1e293b'
                  : '#0f172a';
              const fillOpacity = aspectMeta
                ? 0.26
                : site.isUnoccupied
                  ? 0.72
                  : 0.96;

              const hexStrokeWidth = aspectMeta
                ? isSelected
                  ? 4.4
                  : 3.5
                : isSelected
                  ? 3.0
                  : 2.1;

              const troopLabel =
                site.guardTroops > 0
                  ? formatCompactTroops(site.guardTroops)
                  : 'Open';
              const slotSuffix = aspectMeta
                ? ` (${site.guardSlotsUsed}/${maxSlots})`
                : '';
              const fullPillText = `${troopLabel}${slotSuffix}`;

              const iconSize = radius < 21 ? 15 : radius < 29 ? 19 : 23;
              const numberFontSize = radius < 22 ? 8 : 9.2;
              const pillFontSize = radius < 22 ? 7.2 : 8.2;
              const pillHeight = radius < 22 ? 12 : 14;
              const pillWidth = Math.max(
                radius < 22 ? 28 : 34,
                Math.ceil(fullPillText.length * pillFontSize * 0.62 + 10)
              );
              const badgeRadius = radius < 22 ? 7.2 : 8.8;
              const skullSize = radius < 22 ? 10 : 12.5;

              return (
                <g
                  key={site.entityId}
                  transform={`translate(${x.toFixed(2)}, ${y.toFixed(2)})`}
                  onClick={() => setSelectedSiteNumber(site.siteNumber)}
                  onMouseEnter={() => setHoveredSiteNumber(site.siteNumber)}
                  onMouseLeave={() => setHoveredSiteNumber(null)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedSiteNumber(site.siteNumber);
                    }
                  }}
                  aria-label={`#${site.siteNumber} ${getSiteDisplayName(site)}`}
                  className={`cursor-pointer transition-opacity duration-200 focus:outline-none ${isDimmed ? 'opacity-25' : 'opacity-100'
                    }`}
                >
                  {/* Distinct Gold/Amber Halo for The Heart */}
                  {site.isHeart && (
                    <polygon
                      points={getHexPoints(0, 0, radius + 7.5)}
                      fill="none"
                      stroke="#f59e0b"
                      strokeOpacity={0.75}
                      strokeWidth={1.6}
                      strokeDasharray="3 2"
                    />
                  )}

                  {/* Outer Selection / Hover Ring */}
                  {isSelected ? (
                    <polygon
                      points={getHexPoints(0, 0, radius + 4.5)}
                      fill="none"
                      stroke="#f8fafc"
                      strokeOpacity={0.92}
                      strokeWidth={1.9}
                    />
                  ) : isHovered ? (
                    <polygon
                      points={getHexPoints(0, 0, radius + 4.2)}
                      fill="none"
                      stroke="#f8fafc"
                      strokeOpacity={0.42}
                      strokeWidth={1.4}
                    />
                  ) : null}

                  {/* Main Hex Polygon (Border & Tint = Ownership) */}
                  <polygon
                    points={getHexPoints(0, 0, radius)}
                    fill={fillColor}
                    fillOpacity={fillOpacity}
                    stroke={strokeColor}
                    strokeWidth={hexStrokeWidth}
                  />

                  {/* Heart +2/tick Badge */}
                  {site.isHeart && (
                    <g transform={`translate(0, ${-radius - 10.5})`}>
                      <rect
                        x={-21}
                        y={-6.75}
                        width={42}
                        height={13.5}
                        rx={6.75}
                        fill="#451a03"
                        stroke="#f59e0b"
                        strokeOpacity={0.9}
                        strokeWidth={1.1}
                      />
                      <text
                        x={0}
                        y={2.8}
                        textAnchor="middle"
                        fill="#fcd34d"
                        fontSize={8.2}
                        fontWeight={700}
                      >
                        +2/tick
                      </text>
                    </g>
                  )}

                  {/* Top Line: #SiteNumber */}
                  <text
                    x={0}
                    y={-radius * 0.47}
                    textAnchor="middle"
                    fill={aspectMeta ? '#f8fafc' : '#cbd5e1'}
                    fontSize={numberFontSize}
                    fontFamily="monospace"
                    fontWeight={700}
                  >
                    #{site.siteNumber}
                  </text>

                  {/* Center Icon: Official Game Sprite */}
                  <image
                    href={GAME_ICON_SRC[siteVisual.icon]}
                    x={-iconSize / 2}
                    y={-iconSize / 2 - 1.5}
                    width={iconSize}
                    height={iconSize}
                    preserveAspectRatio="xMidYMid meet"
                  />

                  {/* Unified Bottom Pill: Total Defenders + Slot Ratio (e.g. "62k (4/4)") */}
                  <g transform={`translate(0, ${(radius * 0.72).toFixed(2)})`}>
                    <rect
                      x={-pillWidth / 2}
                      y={-pillHeight / 2}
                      width={pillWidth}
                      height={pillHeight}
                      rx={pillHeight / 2}
                      fill="#090b10"
                      fillOpacity={0.95}
                      stroke={aspectMeta ? aspectMeta.color : '#475569'}
                      strokeOpacity={aspectMeta ? 0.8 : 0.75}
                      strokeWidth={1.1}
                    />
                    <text
                      x={0}
                      y={pillFontSize * 0.36}
                      textAnchor="middle"
                      fontSize={pillFontSize}
                      fontFamily="monospace"
                    >
                      <tspan
                        fill={site.guardTroops > 0 ? '#f8fafc' : '#94a3b8'}
                        fontWeight={700}
                      >
                        {troopLabel}
                      </tspan>
                      {slotSuffix && (
                        <tspan fill="#a8b3c7" fontWeight={600}>
                          {slotSuffix}
                        </tspan>
                      )}
                    </text>
                  </g>

                  {/* Corner Badge: Beast Skull (only on Beast-guarded sites) */}
                  {site.isBeastGuarded && (
                    <g
                      transform={`translate(${(radius * 0.66).toFixed(2)}, ${(-radius * 0.56).toFixed(2)})`}
                    >
                      <circle
                        cx={0}
                        cy={0}
                        r={badgeRadius}
                        fill="#090b10"
                        stroke="#64748b"
                        strokeWidth={1.25}
                      />
                      <image
                        href={GAME_ICON_SRC.skull}
                        x={-skullSize / 2}
                        y={-skullSize / 2}
                        width={skullSize}
                        height={skullSize}
                        preserveAspectRatio="xMidYMid meet"
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Site-Type Icon Legend (compact centered pill) */}
        <div className="w-fit max-w-full mx-auto rounded-2xl sm:rounded-full bg-slate-900/90 border border-slate-800 px-3.5 sm:px-5 py-2 flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-5 gap-y-1.5 text-xs text-slate-300">
          {SITE_LEGEND_ITEMS.map(({ key, label }) => {
            const item = SITE_TYPE_VISUALS[key];
            return (
              <span key={label} className="inline-flex items-center gap-1.5 font-medium">
                <GameIcon name={item.icon} size="xs" />
                <span>{label}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Bottom: Horizontally Centered Selected Structure Preview */}
      <div className="p-4 sm:p-5 bg-slate-900/60">
        {activeSite && activeSiteVisual ? (
          <div className="space-y-4">
            {/* Structure Header: Icon · Site Name · Production/Output · Defender Slots */}
            <div className="flex flex-wrap items-center justify-center text-center gap-x-3.5 gap-y-2 pb-3.5 border-b border-slate-800">
              <div className="inline-flex items-center gap-2.5">
                <span
                  className={`inline-flex items-center justify-center h-9 w-9 rounded-xl border shrink-0 ${activeSiteVisual.badgeClass}`}
                >
                  <GameIcon name={activeSiteVisual.icon} size="md" />
                </span>
                <h4 className="font-display text-base sm:text-lg font-bold tracking-wide text-slate-100">
                  {getSiteDisplayName(activeSite)}
                </h4>
              </div>

              <span className="hidden sm:inline text-slate-700" aria-hidden="true">
                ·
              </span>

              <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#e2c68f] font-medium">
                {activeSiteVisual.payoutIcon ? (
                  <GameIcon name={activeSiteVisual.payoutIcon} size="xs" />
                ) : (
                  <Zap className="h-4 w-4 shrink-0 text-[#c9a86a]" />
                )}
                <span>{getSitePayoutText(activeSite)}</span>
              </div>

              <span className="hidden sm:inline text-slate-700" aria-hidden="true">
                ·
              </span>

              {activeSite.controllingAspect ? (
                <span
                  className={`inline-flex items-center gap-1.5 text-xs sm:text-sm px-3 py-0.5 rounded-full font-semibold border shrink-0 ${ASPECT_META[activeSite.controllingAspect].badgeBg
                    } ${ASPECT_META[activeSite.controllingAspect].badgeText} ${ASPECT_META[activeSite.controllingAspect].border
                    }`}
                >
                  <AspectEmblem aspectId={activeSite.controllingAspect} size="xs" />
                  {ASPECT_META[activeSite.controllingAspect].name} ·{' '}
                  {activeSite.guardSlotsUsed}/{getSiteMaxSlots(activeSite)} slots
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm px-3 py-0.5 rounded-full bg-slate-950 text-slate-300 border border-slate-800 font-medium shrink-0">
                  <Shield className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {getSiteMaxSlots(activeSite)}{' '}
                  {getSiteMaxSlots(activeSite) === 1
                    ? 'defender slot'
                    : 'defender slots'}
                </span>
              )}
            </div>

            {/* PvE Beast Garrison (compact centered layout, no redundant total for single Beast) */}
            {activeSite.isBeastGuarded && (
              <div className="flex flex-col items-center gap-2.5">
                <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs sm:text-sm">
                  <span className="font-semibold text-slate-300 inline-flex items-center gap-2">
                    <GameIcon name="beast" size="xs" />
                    PvE Beast Garrison
                  </span>
                  {activeSite.beastGuards.length > 1 && (
                    <strong className="font-mono text-sm sm:text-base text-amber-300">
                      {formatNumber(activeSite.guardTroops)} troops
                    </strong>
                  )}
                </div>

                <div className="flex flex-wrap justify-center gap-2.5 w-full">
                  {activeSite.beastGuards.map((beast) => (
                    <div
                      key={beast.slot}
                      className="w-full sm:w-auto sm:min-w-[300px] flex items-center justify-between gap-3 sm:gap-6 text-xs sm:text-sm px-3.5 sm:px-4 py-2.5 rounded-xl bg-slate-950/85 border border-slate-800"
                    >
                      <span className="text-slate-300">
                        Beast Guard ·{' '}
                        <span className="font-semibold text-slate-100">
                          {beast.combatMark}
                        </span>
                      </span>
                      <strong className="font-mono text-base text-amber-300">
                        {formatNumber(beast.troops)} troops
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Unoccupied Note */}
            {activeSite.isUnoccupied && (
              <div className="w-fit max-w-full mx-auto rounded-xl bg-slate-950/70 border border-slate-800 px-4 py-2.5 text-sm text-slate-300 flex items-center justify-center text-center gap-2.5">
                <Swords className="h-4 w-4 text-slate-400 shrink-0" />
                <span>
                  Cleared and currently unguarded. Up to{' '}
                  <strong className="text-slate-100">
                    {getSiteMaxSlots(activeSite)}
                  </strong>{' '}
                  Aspect{' '}
                  {getSiteMaxSlots(activeSite) === 1 ? 'squad' : 'squads'} can
                  claim this site.
                </span>
              </div>
            )}

            {/* Aspect Guard Squads (Total Garrison shown only when 2+ squads defend) */}
            {activeSite.guards.length > 0 && (() => {
              const guardSurvivals = activeSite.guards.map((squad) =>
                calcDeepSurvival(squad)
              );
              const longestSurvival = guardSurvivals.reduce(
                (best, cur) => (cur.totalSeconds > best.totalSeconds ? cur : best),
                guardSurvivals[0]
              );

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm">
                    <span className="font-semibold text-slate-300 inline-flex items-center gap-2">
                      <Shield className="h-4 w-4 text-slate-400" />
                      Active Guard Squads ({activeSite.guardSlotsUsed}/
                      {getSiteMaxSlots(activeSite)})
                    </span>
                    {activeSite.guards.length > 1 && (
                      <>
                        <strong className="font-mono text-sm sm:text-base text-amber-300">
                          Total Garrison: {formatNumber(activeSite.guardTroops)} troops
                        </strong>
                        <span
                          title="Estimated time until the last guard squad falls to Deep poison attrition"
                          className="inline-flex items-center gap-1.5 text-xs font-mono px-2.5 py-0.5 rounded-full bg-slate-950/85 border border-slate-800 text-slate-200 cursor-help"
                        >
                          <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                          <span>
                            Holds ~{formatDeepSurvivalDuration(longestSurvival.totalSeconds)}
                          </span>
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap justify-center gap-2.5">
                    {activeSite.guards.map((squad, idx) => {
                      const parentRealm =
                        squad.realmEntityId !== '0x0'
                          ? realmByEntityId.get(squad.realmEntityId)
                          : undefined;
                      const guardTitle = parentRealm
                        ? formatPlayerIdentity(parentRealm, profiles).primaryName
                        : `Guard · Slot #${squad.slot}`;
                      const unitLabel = normalizeTroopCategory(squad.category);
                      const boosts = formatArmyBoostBadges(squad);
                      const survival = guardSurvivals[idx];
                      const isInteractive = Boolean(parentRealm);

                      return (
                        <div
                          key={squad.explorerId}
                          role={isInteractive ? 'button' : undefined}
                          tabIndex={isInteractive ? 0 : undefined}
                          onClick={
                            isInteractive
                              ? () => parentRealm && onSelectPlayer(parentRealm)
                              : undefined
                          }
                          onKeyDown={
                            isInteractive
                              ? (e) => {
                                if (
                                  parentRealm &&
                                  (e.key === 'Enter' || e.key === ' ')
                                ) {
                                  e.preventDefault();
                                  onSelectPlayer(parentRealm);
                                }
                              }
                              : undefined
                          }
                          className={`w-full sm:w-[300px] text-left rounded-xl bg-slate-950/85 border border-slate-800 px-3.5 py-2.5 text-sm space-y-2 transition ${isInteractive
                              ? 'hover:border-slate-700 cursor-pointer'
                              : ''
                            }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-slate-100 truncate">
                                {guardTitle}
                              </span>
                              <span className="text-xs sm:text-sm text-slate-400 shrink-0">
                                · {unitLabel}
                                {squad.tier ? ` (${squad.tier})` : ''}
                              </span>
                            </div>

                            <span className="font-mono font-bold text-base text-amber-300 shrink-0">
                              {formatNumber(squad.troops)}
                            </span>
                          </div>

                          <div
                            title={formatDeepSurvivalTooltip(survival)}
                            className="border-t border-slate-800/70 pt-1.5 flex items-center justify-between gap-2 text-[11px] cursor-help"
                          >
                            <span className="inline-flex items-center gap-1.5 text-slate-400">
                              <Clock className="h-3 w-3 text-slate-500 shrink-0" />
                              <span>
                                Survives{' '}
                                <strong
                                  className={`font-mono ${getDeepSurvivalColorClass(survival)}`}
                                >
                                  ~{formatDeepSurvivalDuration(survival.totalSeconds)}
                                </strong>
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              -{formatDeepDrainRate(survival)}
                            </span>
                          </div>

                          {(squad.oaths.length > 0 || boosts.length > 0) && (
                            <div className="flex flex-wrap gap-1.5">
                              {squad.oaths.map((oath) => (
                                <OathPill key={oath.bit} oath={oath} size="sm" />
                              ))}
                              {boosts.map((b) => (
                                <BoostPill key={b} label={b} size="sm" />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {activeSite.guardSlotsUsed < getSiteMaxSlots(activeSite) && (
                    <p className="text-xs text-slate-500 text-center">
                      {getSiteMaxSlots(activeSite) - activeSite.guardSlotsUsed} open{' '}
                      {getSiteMaxSlots(activeSite) - activeSite.guardSlotsUsed === 1
                        ? 'slot'
                        : 'slots'}{' '}
                      available on this site.
                    </p>
                  )}
                </div>
              );
            })()}
          </div>
        ) : (
          <div className="text-sm text-slate-500 py-6 text-center">
            No structure selected.
          </div>
        )}
      </div>
    </section>
  );
};
