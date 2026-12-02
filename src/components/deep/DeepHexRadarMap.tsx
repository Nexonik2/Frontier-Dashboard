import React, { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Flame,
  FlaskConical,
  Hammer,
  Landmark,
  Radio,
  Shield,
  Skull,
  Swords,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type {
  AspectId,
  DeepGuardSquad,
  NormalizedDeepSite,
  NormalizedRealm,
} from '../../types/frontier';
import {
  ASPECT_META,
  formatNumber,
  normalizeTroopCategory,
} from '../../utils/parsers';
import { formatPlayerIdentity, type PlayerProfileMap } from '../../utils/identity';

interface DeepHexRadarMapProps {
  deepSites: NormalizedDeepSite[];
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
  Icon: LucideIcon;
}

const SITE_TYPE_VISUALS: Record<'heart' | 0 | 1 | 2 | 3, SiteTypeVisual> = {
  heart: {
    shortLabel: 'Heart',
    color: '#fbbf24',
    badgeClass: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
    Icon: Crown,
  },
  0: {
    shortLabel: 'Archive',
    color: '#eab308',
    badgeClass: 'text-yellow-300 bg-yellow-500/15 border-yellow-500/35',
    Icon: Landmark,
  },
  1: {
    shortLabel: 'Core',
    color: '#c084fc',
    badgeClass: 'text-purple-300 bg-purple-500/15 border-purple-500/35',
    Icon: FlaskConical,
  },
  2: {
    shortLabel: 'Mine',
    color: '#d9823b',
    badgeClass: 'text-orange-300 bg-orange-900/30 border-orange-700/50',
    Icon: Hammer,
  },
  3: {
    shortLabel: 'Altar',
    color: '#fb7185',
    badgeClass: 'text-rose-300 bg-rose-500/15 border-rose-500/35',
    Icon: Flame,
  },
};

const SITE_LEGEND_ITEMS: Array<{ key: 'heart' | 0 | 2 | 1 | 3; label: string }> = [
  { key: 'heart', label: 'Heart' },
  { key: 0, label: 'Archive' },
  { key: 2, label: 'Labor Mine' },
  { key: 1, label: 'Essence Core' },
  { key: 3, label: 'Bane Altar' },
];

const CARDINAL_GATES: Array<{
  aspectId: AspectId;
  dir: 'N' | 'E' | 'S' | 'W';
  x: number;
  y: number;
}> = [
    { aspectId: 1, dir: 'N', x: 0, y: -242 },
    { aspectId: 2, dir: 'E', x: 248, y: 0 },
    { aspectId: 3, dir: 'S', x: 0, y: 242 },
    { aspectId: 4, dir: 'W', x: -248, y: 0 },
  ];

function getSiteTypeVisual(site: NormalizedDeepSite): SiteTypeVisual {
  if (site.isHeart) return SITE_TYPE_VISUALS.heart;
  if (site.kindCode === 1 || site.kindCode === 2 || site.kindCode === 3) {
    return SITE_TYPE_VISUALS[site.kindCode];
  }
  return SITE_TYPE_VISUALS[0];
}

function getSiteMaxSlots(site: NormalizedDeepSite): number {
  if (typeof site.maxGuardSlots === 'number') return site.maxGuardSlots;
  return site.kindCode === 1 || site.kindCode === 2 ? 1 : 4;
}

function getSiteDisplayName(site: NormalizedDeepSite): string {
  return site.isHeart ? 'The Heart' : site.kindName;
}

function getSitePayoutText(site: NormalizedDeepSite): string {
  if (site.isHeart) return '+2 Height & +2 Glory / tick';
  if (site.kindCode === 0) return '+1 Height & +1 Glory / tick';
  if (site.kindCode === 1) return '300 Essence / tick';
  if (site.kindCode === 2) return '300 Labor / tick';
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

function formatBoostBadges(squad: DeepGuardSquad): string[] {
  const list: string[] = [];
  if (squad.damageBoostPct > 0) list.push(`+${squad.damageBoostPct}% DMG`);
  if (squad.defenseBoostPct > 0) list.push(`-${squad.defenseBoostPct}% DMG Taken`);
  if (squad.staminaBoostPct > 0) list.push(`+${squad.staminaBoostPct}% Stamina`);
  if (squad.exploreBoostPct > 0) list.push(`+${squad.exploreBoostPct}% Loot`);
  if ((squad.antidoteTier ?? 0) > 0) list.push(`Antidote T${squad.antidoteTier}`);
  return list;
}

function getOathPillClass(oathName: string): string {
  if (oathName === 'Vitriol') {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
  }
  if (oathName === 'Protection' || oathName === 'Giants') {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
  }
  return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35';
}

export const DeepHexRadarMap: React.FC<DeepHexRadarMapProps> = ({
  deepSites,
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

  const { positionedSites, ringGuides } = useMemo(() => {
    if (deepSites.length === 0) {
      return {
        positionedSites: [] as PositionedDeepSite[],
        ringGuides: [] as Array<{ ring: number; radius: number }>,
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

    const minRadius = ringCount <= 1 ? 128 : ringCount === 2 ? 92 : 76;
    const maxRadius = ringCount <= 1 ? 128 : 162;

    const nodes: PositionedDeepSite[] = [];
    const guides: Array<{ ring: number; radius: number }> = [];

    if (heartSite) {
      nodes.push({
        site: heartSite,
        x: 0,
        y: 0,
        radius: ringCount >= 3 ? 28 : 34,
      });
    }

    outerRings.forEach((ringNum, ringIdx) => {
      const ringSites = [...(groupedByRing.get(ringNum) ?? [])].sort(
        (a, b) => a.siteNumber - b.siteNumber
      );
      const radius =
        ringCount <= 1
          ? minRadius
          : minRadius + (ringIdx / (ringCount - 1)) * (maxRadius - minRadius);

      guides.push({ ring: ringNum, radius });

      const count = ringSites.length;
      const maxArcNodeRadius =
        count > 1 ? Math.floor(((2 * Math.PI * radius) / count) * 0.4) : 30;
      const baseNodeRadius = ringCount <= 2 ? 28 : ringCount === 3 ? 24 : 20;
      const nodeRadius = Math.max(16, Math.min(baseNodeRadius, maxArcNodeRadius));

      const angleOffset =
        count > 0 && count % 2 === 0 && ringIdx % 2 === 1
          ? Math.PI / count
          : 0;

      ringSites.forEach((site, idx) => {
        const angle = -Math.PI / 2 + angleOffset + (idx / count) * Math.PI * 2;
        nodes.push({
          site,
          x: radius * Math.cos(angle),
          y: radius * Math.sin(angle),
          radius: nodeRadius,
        });
      });
    });

    return { positionedSites: nodes, ringGuides: guides };
  }, [deepSites]);

  const activeSite = useMemo(() => {
    const targetNum = hoveredSiteNumber ?? selectedSiteNumber;
    if (targetNum === null) return deepSites[0] ?? null;
    return deepSites.find((s) => s.siteNumber === targetNum) ?? deepSites[0] ?? null;
  }, [deepSites, hoveredSiteNumber, selectedSiteNumber]);

  if (deepSites.length === 0) {
    return (
      <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-6 text-center text-xs text-slate-500">
        No active Deep sites found to render on the Deep Structures Map.
      </section>
    );
  }

  const activeSiteVisual = activeSite ? getSiteTypeVisual(activeSite) : null;
  const ActiveSiteIcon = activeSiteVisual?.Icon;

  return (
    <section className="rounded-xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-3.5 sm:px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-amber-400 shrink-0" />
          <h3 className="text-sm font-bold text-slate-100">Deep Structures Map</h3>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border-2 border-sky-400 bg-sky-400/20" />
            Aspect Controlled
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
            Unoccupied
          </span>
          <span className="inline-flex items-center gap-1">
            <Skull className="h-3.5 w-3.5 text-slate-300" />
            Beast Guarded
          </span>
        </div>
      </div>

      {/* Top: Full-Width Concentric Hex-Ring Map + Legend */}
      <div className="p-3 sm:p-5 flex flex-col items-center gap-3.5 bg-slate-950/50 border-b border-slate-800">
        <div className="relative w-full flex items-center justify-center">
          <svg
            viewBox="-305 -270 610 540"
            className="w-full max-w-[680px] h-auto select-none"
            role="img"
            aria-label="Deep Structures Map"
          >
            <defs>
              <radialGradient id="deepRadarGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.14" />
                <stop offset="45%" stopColor="#1e293b" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#020617" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Subtle Radar Background Glow */}
            <circle cx={0} cy={0} r={214} fill="url(#deepRadarGlow)" />

            {/* Crosshair Spokes toward Cardinal Gates */}
            <line
              x1={0}
              y1={-206}
              x2={0}
              y2={206}
              stroke="#1e293b"
              strokeWidth={1}
              strokeDasharray="3 4"
            />
            <line
              x1={-196}
              y1={0}
              x2={196}
              y2={0}
              stroke="#1e293b"
              strokeWidth={1}
              strokeDasharray="3 4"
            />

            {/* Concentric Ring & Hex Guides */}
            {ringGuides.map((g) => (
              <g key={g.ring}>
                <circle
                  cx={0}
                  cy={0}
                  r={g.radius}
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth={1.25}
                  strokeDasharray="4 4"
                />
                <polygon
                  points={getHexPoints(0, 0, g.radius + 9)}
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth={1}
                />
              </g>
            ))}

            {/* Outer Tactical Perimeter Ring */}
            <circle
              cx={0}
              cy={0}
              r={194}
              fill="none"
              stroke="#1e293b"
              strokeWidth={1}
            />

            {/* Unified Cardinal Aspect Gates */}
            {CARDINAL_GATES.map((gate) => {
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
                    x={-52}
                    y={-13}
                    width={104}
                    height={26}
                    rx={13}
                    fill="#0f172a"
                    stroke={meta.color}
                    strokeOpacity={0.75}
                    strokeWidth={1.4}
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill={meta.color}
                    fontSize={10.5}
                    fontWeight={700}
                    letterSpacing="0.04em"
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
              const isDimmed =
                selectedAspect !== 'ALL' && site.controllingAspect !== selectedAspect;
              const aspectMeta = site.controllingAspect
                ? ASPECT_META[site.controllingAspect]
                : null;
              const siteVisual = getSiteTypeVisual(site);
              const SiteIcon = siteVisual.Icon;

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

              const bottomLabel = aspectMeta
                ? `${site.guardSlotsUsed}/${maxSlots}`
                : site.isBeastGuarded
                  ? formatCompactTroops(site.guardTroops)
                  : 'Open';

              const iconSize = radius < 21 ? 13 : radius < 29 ? 16 : 19;
              const numberFontSize = radius < 22 ? 8 : 9.2;
              const bottomFontSize = radius < 22 ? 8 : 9.5;
              const badgeRadius = radius < 22 ? 6.8 : 8.4;
              const skullSize = radius < 22 ? 8.5 : 11;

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

                  {/* Outer Selection Ring */}
                  {isSelected && (
                    <polygon
                      points={getHexPoints(0, 0, radius + 4.5)}
                      fill="none"
                      stroke="#f8fafc"
                      strokeOpacity={0.92}
                      strokeWidth={1.9}
                    />
                  )}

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
                    <g transform={`translate(0, ${-radius - 12})`}>
                      <rect
                        x={-22}
                        y={-7.5}
                        width={44}
                        height={14}
                        rx={7}
                        fill="#451a03"
                        stroke="#f59e0b"
                        strokeOpacity={0.9}
                        strokeWidth={1.1}
                      />
                      <text
                        x={0}
                        y={3}
                        textAnchor="middle"
                        fill="#fcd34d"
                        fontSize={8.5}
                        fontWeight={700}
                      >
                        +2/tick
                      </text>
                    </g>
                  )}

                  {/* Top Line: #SiteNumber */}
                  <text
                    x={0}
                    y={-radius * 0.42}
                    textAnchor="middle"
                    fill={aspectMeta ? '#f8fafc' : '#cbd5e1'}
                    fontSize={numberFontSize}
                    fontFamily="monospace"
                    fontWeight={700}
                  >
                    #{site.siteNumber}
                  </text>

                  {/* Center Icon: Site Type */}
                  <SiteIcon
                    x={-iconSize / 2}
                    y={-iconSize / 2 + 0.5}
                    width={iconSize}
                    height={iconSize}
                    color={siteVisual.color}
                    strokeWidth={2.2}
                  />

                  {/* Bottom Line: Slot Fill or Beast Troop Count */}
                  <text
                    x={0}
                    y={radius * 0.69}
                    textAnchor="middle"
                    fill={
                      aspectMeta
                        ? aspectMeta.color
                        : site.isBeastGuarded
                          ? '#f1f5f9'
                          : '#94a3b8'
                    }
                    fontSize={bottomFontSize}
                    fontFamily="monospace"
                    fontWeight={700}
                  >
                    {bottomLabel}
                  </text>

                  {/* Corner Beast Skull Badge when Beast Guarded */}
                  {site.isBeastGuarded && (
                    <g
                      transform={`translate(${(radius * 0.66).toFixed(2)}, ${(-radius * 0.56).toFixed(2)})`}
                    >
                      <circle
                        cx={0}
                        cy={0}
                        r={badgeRadius}
                        fill="#020617"
                        stroke="#64748b"
                        strokeWidth={1.25}
                      />
                      <Skull
                        x={-skullSize / 2}
                        y={-skullSize / 2}
                        width={skullSize}
                        height={skullSize}
                        color="#e2e8f0"
                        strokeWidth={2.2}
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Site-Type Icon Legend (compact centered pill) */}
        <div className="w-fit max-w-full mx-auto rounded-full bg-slate-900/90 border border-slate-800 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-slate-300">
          {SITE_LEGEND_ITEMS.map(({ key, label }) => {
            const item = SITE_TYPE_VISUALS[key];
            const LegendIcon = item.Icon;
            return (
              <span key={label} className="inline-flex items-center gap-1.5 font-medium">
                <LegendIcon
                  className="h-4 w-4 shrink-0"
                  style={{ color: item.color }}
                />
                <span>{label}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Bottom: Horizontally Centered Selected Structure Preview */}
      <div className="p-4 sm:p-5 bg-slate-900/60">
        {activeSite && activeSiteVisual && ActiveSiteIcon ? (
          <div className="space-y-4">
            {/* Structure Header: Icon · Site Name · Production/Output · Defender Slots */}
            <div className="flex flex-wrap items-center justify-center text-center gap-x-3.5 gap-y-2 pb-3.5 border-b border-slate-800">
              <div className="inline-flex items-center gap-2.5">
                <span
                  className={`inline-flex items-center justify-center h-9 w-9 rounded-xl border shrink-0 ${activeSiteVisual.badgeClass}`}
                >
                  <ActiveSiteIcon className="h-4.5 w-4.5" />
                </span>
                <h4 className="text-base sm:text-lg font-bold text-slate-100">
                  {getSiteDisplayName(activeSite)}
                </h4>
              </div>

              <span className="hidden sm:inline text-slate-700" aria-hidden="true">
                ·
              </span>

              <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-amber-300 font-medium">
                <Zap className="h-4 w-4 shrink-0" />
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
                  <Shield className="h-3.5 w-3.5 shrink-0" />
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
                    <Skull className="h-4 w-4 text-slate-300" />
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
                      className="w-full sm:w-auto sm:min-w-[300px] flex items-center justify-between gap-6 text-sm px-4 py-2.5 rounded-xl bg-slate-950/85 border border-slate-800"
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
            {activeSite.guards.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm">
                  <span className="font-semibold text-slate-300 inline-flex items-center gap-2">
                    <Shield className="h-4 w-4 text-slate-400" />
                    Active Guard Squads ({activeSite.guardSlotsUsed}/
                    {getSiteMaxSlots(activeSite)})
                  </span>
                  {activeSite.guards.length > 1 && (
                    <strong className="font-mono text-sm sm:text-base text-amber-300">
                      Total Garrison: {formatNumber(activeSite.guardTroops)} troops
                    </strong>
                  )}
                </div>

                <div className="flex flex-wrap justify-center gap-2.5">
                  {activeSite.guards.map((squad) => {
                    const parentRealm =
                      squad.realmEntityId !== '0x0'
                        ? realmByEntityId.get(squad.realmEntityId)
                        : undefined;
                    const aspectLabel = ASPECT_META[squad.aspectId].name;
                    const guardTitle = parentRealm
                      ? formatPlayerIdentity(parentRealm, profiles).primaryName
                      : `${aspectLabel} Guard · Slot #${squad.slot}`;
                    const unitLabel = normalizeTroopCategory(squad.category);
                    const boosts = formatBoostBadges(squad);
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

                        {(squad.oaths.length > 0 || boosts.length > 0) && (
                          <div className="flex flex-wrap gap-1.5">
                            {squad.oaths.map((oath) => (
                              <span
                                key={oath.bit}
                                title={`${oath.name} (${oath.aspectName}): ${oath.effect}`}
                                className={`text-[11px] px-2 py-0.5 rounded border font-medium ${getOathPillClass(
                                  oath.name
                                )}`}
                              >
                                {oath.name}
                              </span>
                            ))}
                            {boosts.map((b) => (
                              <span
                                key={b}
                                className="text-[11px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-medium"
                              >
                                {b}
                              </span>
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
            )}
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
