import React, { useState } from 'react';
import type { AspectId } from '../../types/frontier';
import type {
  RecapAwardEntry,
  RecapAwardKey,
  RecapBiggestBattle,
} from '../../types/recap';
import { canonicalAddress, type PlayerProfileMap } from '../../utils/identity';
import { ASPECT_META, formatNumber } from '../../utils/parsers';
import { AspectEmblem } from '../common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';
import { GAME_ICON_SRC, GameIcon, type GameIconName } from '../common/GameIcon';

interface RecapHallOfFameProps {
  awards: Record<RecapAwardKey, RecapAwardEntry[]>;
  biggestBattles: RecapBiggestBattle[];
  seasonStartAt: number;
  profiles: PlayerProfileMap;
  advancedMode: boolean;
  onSelectWallet?: (wallet: string) => void;
}

type AwardCategoryKey = 'combat' | 'exploration' | 'empire';

interface AwardMeta {
  key: RecapAwardKey;
  category: AwardCategoryKey;
  title: string;
  subtitle: string;
  icon: GameIconName;
  hideSecondary?: boolean;
  formatValue: (val: number, seasonStartAt: number) => string;
}

function formatElapsedDuration(ts: number, startAt: number): string {
  const diff = Math.max(0, ts - startAt);
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  if (days > 0) return `${days}d ${hours}h`;
  const mins = Math.floor((diff % 3600) / 60);
  return `${hours}h ${mins}m`;
}

function formatDateTime(ts: number): string {
  const d = new Date(ts * 1000);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

const CATEGORY_SECTIONS: ReadonlyArray<{
  key: AwardCategoryKey;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    key: 'combat',
    label: 'Warfare & Deep Combat',
    shortLabel: 'Warfare & Deep',
    description: 'PvP combat, PvE beast clearing, Deep garrisoning, and frontline casualties.',
  },
  {
    key: 'exploration',
    label: 'Exploration, Relics & Glory',
    shortLabel: 'Exploration',
    description: 'Tile reveals, Relic recovery, Wells & Shrines, and total Glory.',
  },
  {
    key: 'empire',
    label: 'Empire & Progression',
    shortLabel: 'Empire',
    description: 'Buildings standing, Research speed, Fragments earned, and reaching Empire tier.',
  },
];

const AWARD_META: readonly AwardMeta[] = [
  {
    key: 'deepWarlord',
    category: 'combat',
    title: 'Deep Warlord',
    subtitle: 'Highest PvP enemy casualties',
    icon: 'melee',
    formatValue: (v) => `${formatNumber(v)} PvP kills`,
  },
  {
    key: 'beastSlayer',
    category: 'combat',
    title: 'Beast Slayer',
    subtitle: 'Most PvE beasts defeated',
    icon: 'beast',
    formatValue: (v) => `${formatNumber(v)} slain`,
  },
  {
    key: 'deepSentinel',
    category: 'combat',
    title: 'Deep Sentinel',
    subtitle: 'Most troops garrisoned in Deep',
    icon: 'oath-protection',
    formatValue: (v) => `${formatNumber(v)} troops`,
  },
  {
    key: 'bloodiestCommander',
    category: 'combat',
    title: 'Bloodiest Commander',
    subtitle: 'Most troops lost in battle',
    icon: 'skull',
    formatValue: (v) => `${formatNumber(v)} lost`,
  },
  {
    key: 'grandExplorer',
    category: 'exploration',
    title: 'Grand Explorer',
    subtitle: 'Most reward tiles revealed',
    icon: 'oath-fox',
    hideSecondary: true,
    formatValue: (v) => `${formatNumber(v)} reveals`,
  },
  {
    key: 'relicHunter',
    category: 'exploration',
    title: 'Relic Hunter',
    subtitle: 'Most Relics recovered',
    icon: 'blade',
    formatValue: (v) => `${formatNumber(v)} Relics`,
  },
  {
    key: 'shrineSeeker',
    category: 'exploration',
    title: 'Well & Shrine Seeker',
    subtitle: 'Most Wells & Shrines activated',
    icon: 'essence',
    hideSecondary: true,
    formatValue: (v) => `${formatNumber(v)} uses`,
  },
  {
    key: 'gloryLegend',
    category: 'exploration',
    title: 'Glory Legend',
    subtitle: 'Highest Season 1 Glory',
    icon: 'heart',
    formatValue: (v) => `${formatNumber(v)} Glory`,
  },
  {
    key: 'masterArchitect',
    category: 'empire',
    title: 'Master Architect',
    subtitle: 'Most buildings standing',
    icon: 'mine',
    formatValue: (v) => `${formatNumber(v)} buildings`,
  },
  {
    key: 'grandScholar',
    category: 'empire',
    title: 'First to Max Research',
    subtitle: 'Earliest to unlock all 37 ranks',
    icon: 'oath-enlightenment',
    hideSecondary: true,
    formatValue: (v, startAt) =>
      v > 1_000_000_000 ? `${formatElapsedDuration(v, startAt)} in` : `${formatNumber(v)} ranks`,
  },
  {
    key: 'fragmentTycoon',
    category: 'empire',
    title: 'Fragment Tycoon',
    subtitle: 'Most Fragments earned',
    icon: 'fragment',
    formatValue: (v) => `${formatNumber(v)} Fragments`,
  },
  {
    key: 'speedrunner',
    category: 'empire',
    title: 'First to Empire',
    subtitle: 'Earliest to reach max Realm tier',
    icon: 'archive',
    hideSecondary: true,
    formatValue: (v, startAt) => `${formatElapsedDuration(v, startAt)} in`,
  },
];

export const RecapHallOfFame: React.FC<RecapHallOfFameProps> = ({
  awards,
  biggestBattles,
  seasonStartAt,
  profiles,
  advancedMode,
  onSelectWallet,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | AwardCategoryKey>('all');

  const resolveName = (wallet: string, realmId: number) => {
    const prof = profiles[canonicalAddress(wallet)];
    if (prof?.name) {
      return { primary: prof.name, sub: realmId ? `#${realmId}` : null };
    }
    return { primary: realmId ? `Realm #${realmId}` : 'Unknown', sub: null };
  };

  const renderAwardCard = (meta: AwardMeta) => {
    const list = awards[meta.key] ?? [];
    const top = list[0];
    const shownList = advancedMode ? list.slice(0, 5) : list.slice(0, 1);
    const topAspect: AspectId | 'ALL' = top?.aspectId ?? 'ALL';

    return (
      <section
        key={meta.key}
        style={getAspectTopBorderStyle(topAspect)}
        className={`relative overflow-hidden rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 shadow-sm flex flex-col gap-2.5 ${
          advancedMode ? 'justify-start' : 'justify-between'
        }`}
      >
        <AspectTopGlow aspectId={topAspect} heightClass="h-12" />

        {/* Subtle integrated background emblem watermark */}
        <img
          src={GAME_ICON_SRC[meta.icon]}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="pointer-events-none select-none absolute -right-2 -top-2 h-24 w-24 object-contain opacity-[0.12] saturate-75 [mask-image:radial-gradient(circle_at_center,black_25%,transparent_75%)]"
        />

        <div className="relative z-10 flex items-center gap-2 min-w-0 pr-8">
          <GameIcon name={meta.icon} size="sm" className="shrink-0 drop-shadow" />
          <div className="min-w-0">
            <h4 className="font-display text-xs sm:text-sm font-bold tracking-wide text-slate-100 truncate">
              {meta.title}
            </h4>
            <p className="text-[10px] text-slate-400 truncate">{meta.subtitle}</p>
          </div>
        </div>

        {shownList.length === 0 ? (
          <div className="relative z-10 text-xs text-slate-500 py-3">No recorded entries.</div>
        ) : !advancedMode ? (
          (() => {
            const winner = shownList[0];
            const name = resolveName(winner.wallet, winner.realmId);
            const aspectMeta = ASPECT_META[winner.aspectId];
            return (
              <button
                type="button"
                onClick={() => onSelectWallet?.(winner.wallet)}
                className="relative z-10 w-full text-left rounded-lg bg-slate-950/75 hover:bg-slate-950 border border-slate-800/90 hover:border-slate-700 px-3 py-2.5 space-y-2 transition cursor-pointer"
              >
                {/* Full-width Player Identity Row (prevents nickname truncation) */}
                <div className="flex items-center gap-2 min-w-0">
                  <AspectEmblem aspectId={winner.aspectId} size="sm" showTitle />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                      {name.primary}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      <span className={aspectMeta.badgeText}>{aspectMeta.name}</span>
                      {name.sub ? ` · ${name.sub}` : ''}
                    </div>
                  </div>
                </div>

                {/* Metric Footer Row */}
                <div className="flex items-baseline justify-between gap-2 pt-1.5 border-t border-slate-800/70">
                  <span className="font-mono text-xs sm:text-sm font-bold text-[#F3D08A]">
                    {meta.formatValue(winner.value, seasonStartAt)}
                  </span>
                  {!meta.hideSecondary && winner.secondary && (
                    <span className="text-[10px] font-mono text-slate-400 truncate">
                      {winner.secondary}
                    </span>
                  )}
                </div>
              </button>
            );
          })()
        ) : (
          <div className="relative z-10 space-y-1">
            {shownList.map((entry, idx) => {
              const name = resolveName(entry.wallet, entry.realmId);
              const aspectMeta = ASPECT_META[entry.aspectId];
              return (
                <button
                  key={`${entry.wallet}-${entry.realmId}-${idx}`}
                  type="button"
                  onClick={() => onSelectWallet?.(entry.wallet)}
                  className={`w-full min-h-[44px] text-left rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs transition cursor-pointer ${
                    idx === 0
                      ? 'bg-slate-950/90 border border-[#c9a86a]/30 hover:border-[#c9a86a]/60'
                      : 'bg-slate-950/45 hover:bg-slate-950/85 border border-transparent hover:border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-4 text-[10px] font-mono font-bold shrink-0 ${
                        idx === 0 ? 'text-[#F5C43D]' : 'text-slate-500'
                      }`}
                    >
                      {idx + 1}.
                    </span>
                    <AspectEmblem aspectId={entry.aspectId} size="xs" showTitle />
                    <span className="font-medium text-slate-200 truncate">
                      {name.primary}
                    </span>
                    {name.sub && (
                      <span className="text-[10px] font-mono text-slate-500 shrink-0 hidden sm:inline">
                        {name.sub}
                      </span>
                    )}
                  </div>

                  <div className="text-right shrink-0 font-mono">
                    <span
                      className={`text-[11px] font-semibold ${
                        idx === 0 ? 'text-[#F3D08A]' : aspectMeta.badgeText
                      }`}
                    >
                      {meta.formatValue(entry.value, seasonStartAt)}
                    </span>
                    {!meta.hideSecondary && entry.secondary ? (
                      <span className="block text-[9.5px] text-slate-500">
                        {entry.secondary}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="block text-[9.5px] select-none invisible"
                      >
                        &nbsp;
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const activeSections =
    !advancedMode || categoryFilter === 'all'
      ? CATEGORY_SECTIONS
      : CATEGORY_SECTIONS.filter((s) => s.key === categoryFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div>
          <h3 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
            Playstyle Hall of Fame
          </h3>
          <p className="text-[11px] text-slate-400">
            {advancedMode
              ? 'Grouped by playstyle — click any contender to inspect their Realm.'
              : '#1 champion in each playstyle category.'}
          </p>
        </div>

        {advancedMode && (
          <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                categoryFilter === 'all'
                  ? 'bg-slate-800 text-slate-100 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All (12)
            </button>
            {CATEGORY_SECTIONS.map((sec) => (
              <button
                key={sec.key}
                type="button"
                onClick={() => setCategoryFilter(sec.key)}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                  categoryFilter === sec.key
                    ? 'bg-slate-800 text-slate-100 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sec.shortLabel}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Categorized Sections */}
      <div className="space-y-4">
        {activeSections.map((sec) => {
          const cards = AWARD_META.filter((m) => m.category === sec.key);
          return (
            <div key={sec.key} className="space-y-2">
              <div className="flex items-baseline justify-between gap-2 px-0.5 border-b border-slate-800/70 pb-1">
                <h4 className="text-xs font-mono uppercase tracking-wider text-[#e2c68f] font-semibold">
                  {sec.label}
                </h4>
                <span className="text-[10px] text-slate-500 hidden sm:inline">
                  {sec.description}
                </span>
              </div>

              <div
                className={`grid grid-cols-1 gap-3 ${
                  advancedMode
                    ? 'md:grid-cols-2'
                    : 'sm:grid-cols-2 lg:grid-cols-4'
                }`}
              >
                {cards.map(renderAwardCard)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Largest Battles of Season 1 (Advanced View) */}
      {advancedMode && biggestBattles.length > 0 && (
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">
                Bloodiest Clashes
              </h3>
              <p className="text-[11px] text-slate-400">
                Top {biggestBattles.length} single combat attacks ranked by combined troop casualties.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {biggestBattles.map((b, idx) => {
              const att = resolveName(b.attWallet, b.attRealmId);
              const dfn = b.isPvp
                ? resolveName(b.dfnWallet, b.dfnRealmId)
                : { primary: 'Beast Garrison', sub: null };
              const attMeta = b.attAspect ? ASPECT_META[b.attAspect] : null;
              const dfnMeta = b.dfnAspect ? ASPECT_META[b.dfnAspect] : null;

              return (
                <div
                  key={`${b.block}-${idx}`}
                  className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 flex flex-col gap-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold text-[#F3D08A]">
                        #{idx + 1}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                          b.isPvp
                            ? 'bg-rose-500/12 text-rose-300 border-rose-500/30'
                            : 'bg-amber-500/12 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {b.isPvp ? 'PvP' : 'PvE'}
                      </span>
                      {b.isDeep && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-purple-500/12 text-purple-300 border border-purple-500/30">
                          The Deep
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-slate-500">
                        {formatDateTime(b.ts)}
                      </span>
                    </div>

                    <span className="font-mono text-xs font-bold text-rose-300">
                      {formatNumber(b.casualties)} casualties
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectWallet?.(b.attWallet)}
                      className="text-left rounded-lg bg-slate-900/70 hover:bg-slate-900 border border-slate-800/80 px-2.5 py-1.5 min-w-0 cursor-pointer transition"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {b.attAspect ? (
                          <AspectEmblem aspectId={b.attAspect} size="xs" />
                        ) : null}
                        <span className="font-semibold text-slate-100 truncate">
                          {att.primary}
                        </span>
                        {b.winner === 'attacker' && (
                          <span className="text-[9px] font-mono text-emerald-400 shrink-0">
                            WIN
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {attMeta ? attMeta.name : 'Attacker'} · {b.attCat}{' '}
                        {formatNumber(b.attBefore)} → {formatNumber(b.attAfter)}
                      </div>
                    </button>

                    <span className="text-[10px] font-mono text-slate-500 text-center">
                      vs
                    </span>

                    <div
                      onClick={() =>
                        b.isPvp && b.dfnWallet !== '0x0'
                          ? onSelectWallet?.(b.dfnWallet)
                          : undefined
                      }
                      className={`text-left rounded-lg bg-slate-900/70 border border-slate-800/80 px-2.5 py-1.5 min-w-0 ${
                        b.isPvp && b.dfnWallet !== '0x0'
                          ? 'hover:bg-slate-900 cursor-pointer transition'
                          : ''
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {b.dfnAspect ? (
                          <AspectEmblem aspectId={b.dfnAspect} size="xs" />
                        ) : (
                          <GameIcon name="beast" size="xs" />
                        )}
                        <span className="font-semibold text-slate-100 truncate">
                          {dfn.primary}
                        </span>
                        {b.winner === 'defender' && (
                          <span className="text-[9px] font-mono text-emerald-400 shrink-0">
                            WIN
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {dfnMeta ? dfnMeta.name : 'Defender'} · {b.dfnCat}{' '}
                        {formatNumber(b.dfnBefore)} → {formatNumber(b.dfnAfter)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
