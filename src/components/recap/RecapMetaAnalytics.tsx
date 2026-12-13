import React from 'react';
import type {
  RecapOathUnitStats,
  RecapResearchAdoption,
  RecapResearchTrack,
} from '../../types/recap';
import { ASPECT_META, formatNumber, OATH_CATALOG } from '../../utils/parsers';
import { GameIcon, type GameIconName } from '../common/GameIcon';
import { InfoPopover } from '../common/InfoPopover';

interface RecapMetaAnalyticsProps {
  oathMeta?: Record<'Knight' | 'Archer' | 'Scout', RecapOathUnitStats>;
  researchAdoption?: RecapResearchAdoption;
}

const UNIT_META: ReadonlyArray<{
  key: 'Knight' | 'Archer' | 'Scout';
  label: string;
  icon: GameIconName;
  border: string;
  text: string;
  bar: string;
}> = [
  {
    key: 'Knight',
    label: 'Knights',
    icon: 'knight',
    border: 'border-[#c8964e]',
    text: 'text-[#deb26f]',
    bar: 'bg-[#c8964e]',
  },
  {
    key: 'Archer',
    label: 'Archers',
    icon: 'archer',
    border: 'border-[#5d8aa8]',
    text: 'text-[#86b1cf]',
    bar: 'bg-[#5d8aa8]',
  },
  {
    key: 'Scout',
    label: 'Scouts',
    icon: 'scout',
    border: 'border-[#6e9e77]',
    text: 'text-[#90bd98]',
    bar: 'bg-[#6e9e77]',
  },
];

const OATH_BY_BIT = new Map(OATH_CATALOG.map((o) => [o.bit, o]));
const ASPECT_ID_BY_NAME: Record<string, 1 | 2 | 3 | 4> = {
  Prowess: 1,
  Luminary: 2,
  Havoc: 3,
  Insight: 4,
};

const OATH_ICON_BY_NAME: Record<string, GameIconName> = {
  Giants: 'oath-giants',
  Perfection: 'oath-perfection',
  Rage: 'oath-rage',
  Fox: 'oath-fox',
  Twins: 'oath-twins',
  Fury: 'oath-fury',
  Reflection: 'oath-reflection',
  Detection: 'oath-detection',
  Skill: 'oath-skill',
  Brilliance: 'oath-brilliance',
  Protection: 'oath-protection',
  Power: 'oath-power',
  Titans: 'oath-titans',
  Vitriol: 'oath-vitriol',
  Anger: 'oath-anger',
  Enlightenment: 'oath-enlightenment',
};

export const RecapMetaAnalytics: React.FC<RecapMetaAnalyticsProps> = ({
  oathMeta,
  researchAdoption,
}) => {
  if (!oathMeta && !researchAdoption) return null;

  const econTracks: RecapResearchTrack[] = (researchAdoption?.tracks ?? []).filter(
    (t) => t.group === 'economy'
  );
  const milTracks: RecapResearchTrack[] = (researchAdoption?.tracks ?? []).filter(
    (t) => t.group === 'military'
  );

  const renderTrackRow = (t: RecapResearchTrack, totalRealms: number) => {
    const safeTotal = Math.max(1, totalRealms);
    const unlockedPct = Math.round((t.unlockedCount / safeTotal) * 100);
    const maxedPct = Math.round((t.maxedCount / safeTotal) * 100);

    return (
      <div key={t.key} className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-100 truncate">{t.label}</span>
          <span className="font-mono text-xs shrink-0">
            <strong className="text-[#F3D08A]">{unlockedPct}%</strong>{' '}
            <span className="text-[11px] text-slate-400">
              {formatNumber(t.unlockedCount)} Realms
            </span>
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden flex">
          {/* Unlocked but not maxed */}
          {unlockedPct > maxedPct && (
            <div
              style={{ width: `${unlockedPct - maxedPct}%` }}
              className="h-full bg-sky-500/75"
              title={`Researched Rank 1–${t.maxRank - 1}: ${t.unlockedCount - t.maxedCount} Realms`}
            />
          )}
          {/* Maxed out */}
          {maxedPct > 0 && (
            <div
              style={{ width: `${maxedPct}%` }}
              className="h-full bg-[#c9a86a]"
              title={`Maxed (Rank ${t.maxRank}): ${t.maxedCount} Realms`}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#c9a86a]" />
            <span>
              Maxed: <span className="text-slate-200">{maxedPct}%</span> ({formatNumber(t.maxedCount)})
            </span>
          </span>
          <span>
            Avg rank <span className="text-slate-300">{t.avgRank.toFixed(1)}</span>/{t.maxRank}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Popular Oaths by Unit Type */}
      {oathMeta && (
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
                Most Popular Oaths by Unit Type
              </h3>
              <InfoPopover
                title="Season 1 Oath Meta"
                align="left"
                callout={{
                  label: 'How % is calculated:',
                  text: 'Only armies and active Deep guards of that unit class with at least 1 Oath equipped are counted in the denominator. Because a single squad can equip multiple Oaths at once, percentages sum to over 100%.',
                }}
                description="Ranks the Top 5 Oaths equipped across armies & active Deep guards for Knights, Archers, and Scouts in Season 1."
              />
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Top 5 Oaths per unit class
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {UNIT_META.map((um) => {
              const stats = oathMeta[um.key];
              const totalArmies = Math.max(1, stats?.totalArmies ?? 0);
              const rankedOaths = Object.entries(stats?.byBit ?? {})
                .map(([bitStr, count]) => {
                  const bit = Number(bitStr);
                  const info = OATH_BY_BIT.get(bit);
                  return {
                    bit,
                    count,
                    pct: (count / totalArmies) * 100,
                    info,
                  };
                })
                .filter((x) => x.count > 0 && x.info)
                .sort((a, b) => b.count - a.count)
                .slice(0, 5);

              return (
                <div
                  key={um.key}
                  className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                    <span className={`inline-flex items-center gap-2 font-display text-sm font-bold ${um.text}`}>
                      <span
                        className={`inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-950 border-[2px] ${um.border} shrink-0 overflow-hidden`}
                      >
                        <GameIcon name={um.icon} size="xs" />
                      </span>
                      <span>{um.label}</span>
                    </span>
                    <span
                      title="Total squads of this unit type with at least 1 Oath equipped (denominator for %)"
                      className="text-[10px] font-mono text-slate-400"
                    >
                      {formatNumber(stats?.totalArmies ?? 0)} armies w/ Oaths
                    </span>
                  </div>

                  {rankedOaths.length === 0 ? (
                    <div className="text-xs text-slate-500 py-4 text-center">
                      No Oath data recorded.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {rankedOaths.map((item, idx) => {
                        const info = item.info!;
                        const aspId = ASPECT_ID_BY_NAME[info.aspectName] ?? 1;
                        const aspMeta = ASPECT_META[aspId];
                        const iconName = OATH_ICON_BY_NAME[info.name];

                        return (
                          <div key={item.bit} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <span className="font-mono text-[10px] text-slate-500 w-3.5 shrink-0">
                                  {idx + 1}.
                                </span>
                                {iconName && <GameIcon name={iconName} size="xs" />}
                                <span className={`font-semibold truncate ${aspMeta.badgeText}`}>
                                  {info.name}
                                </span>
                              </span>
                              <span className="font-mono text-[11px] text-slate-200 shrink-0">
                                {Math.round(item.pct)}%{' '}
                                <span className="text-slate-500">({formatNumber(item.count)})</span>
                              </span>
                            </div>

                            <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                              <div
                                style={{ width: `${Math.min(100, item.pct)}%` }}
                                className={`h-full rounded-full ${um.bar}`}
                              />
                            </div>

                            <div className="text-[10px] text-slate-500 truncate pl-5">
                              {info.effect}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Research Upgrade Priorities */}
      {researchAdoption && (
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
                Research Upgrade Adoption
              </h3>
              <InfoPopover
                title="RealmKnowledge Adoption"
                align="left"
                description="Share of all settled Realms that unlocked at least Rank 1 (blue + gold) and reached Max Rank (gold) across each Season 1 research track."
              />
            </div>

            <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-sky-500/75" />
                Unlocked (Rank 1+)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-[#c9a86a]" />
                Maxed Out
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 pb-1.5 border-b border-slate-800/80">
                Economy & Logistics (Max 5)
              </div>
              {econTracks.map((t) => renderTrackRow(t, researchAdoption.totalRealms))}
            </div>

            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 pb-1.5 border-b border-slate-800/80">
                Army Oaths & Castle Deep Path (Max 3)
              </div>
              {milTracks.map((t) => renderTrackRow(t, researchAdoption.totalRealms))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
