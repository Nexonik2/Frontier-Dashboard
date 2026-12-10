import React from 'react';
import type {
  AspectId,
  NormalizedArmy,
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
import { AspectEmblem } from '../common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';
import { GameIcon, getUnitIconName, type GameIconName } from '../common/GameIcon';
import { BoostPill, formatArmyBoostBadges, OathPill } from '../common/OathBadges';

interface DeepArmiesListProps {
  deepArmies: NormalizedArmy[];
  deepSites: NormalizedDeepSite[];
  selectedAspect: AspectId | 'ALL';
  realmByEntityId: Map<string, NormalizedRealm>;
  profiles: PlayerProfileMap;
  onSelectPlayer: (realm: NormalizedRealm) => void;
}

function getSiteAssignmentVisual(site: NormalizedDeepSite): {
  icon: GameIconName;
  label: string;
  pillClass: string;
} {
  if (site.isHeart) {
    return {
      icon: 'heart',
      label: `#${site.siteNumber} The Heart`,
      pillClass: 'bg-[#F5C43D]/12 text-[#F5C43D] border-[#F5C43D]/35',
    };
  }
  if (site.kindCode === 1) {
    return {
      icon: 'core',
      label: `#${site.siteNumber} Essence Core`,
      pillClass: 'bg-[#A864F5]/12 text-[#d0a8ff] border-[#A864F5]/35',
    };
  }
  if (site.kindCode === 2) {
    return {
      icon: 'mine',
      label: `#${site.siteNumber} Labor Mine`,
      pillClass: 'bg-orange-900/25 text-[#e69a5c] border-orange-700/45',
    };
  }
  if (site.kindCode === 3) {
    return {
      icon: 'altar',
      label: `#${site.siteNumber} Bane Altar`,
      pillClass: 'bg-[#E53E3E]/12 text-[#f29999] border-[#E53E3E]/35',
    };
  }
  return {
    icon: 'archive',
    label: `#${site.siteNumber} Archive`,
    pillClass: 'bg-[#F3D08A]/10 text-[#F3D08A] border-[#F3D08A]/30',
  };
}

export const DeepArmiesList: React.FC<DeepArmiesListProps> = ({
  deepArmies,
  deepSites,
  selectedAspect,
  realmByEntityId,
  profiles,
  onSelectPlayer,
}) => {
  const siteByNumber = new Map<number, NormalizedDeepSite>();
  for (const s of deepSites) siteByNumber.set(s.siteNumber, s);

  const visibleArmies = [...deepArmies]
    .filter((a) => (selectedAspect === 'ALL' ? true : a.aspectId === selectedAspect))
    .sort((a, b) => b.troops - a.troops);

  return (
    <section
      style={getAspectTopBorderStyle(selectedAspect)}
      className="relative rounded-xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-sm"
    >
      <AspectTopGlow aspectId={selectedAspect} />
      <div className="relative p-3.5 sm:p-4 border-b border-slate-800 flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">
          Deployed Armies in The Deep ({visibleArmies.length})
        </h3>
      </div>

      {visibleArmies.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500">
          {selectedAspect === 'ALL'
            ? 'No armies are currently deployed in The Deep.'
            : `No ${ASPECT_META[selectedAspect].name} armies are currently in The Deep.`}
        </div>
      ) : (
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/60 whitespace-nowrap">
                <th className="py-2.5 px-3 sm:px-4 font-semibold">Player</th>
                <th className="py-2.5 px-3 sm:px-4 font-semibold">Aspect</th>
                <th className="py-2.5 px-3 sm:px-4 font-semibold">Unit Type</th>
                <th className="py-2.5 px-3 sm:px-4 font-semibold text-right">Troops</th>
                <th className="py-2.5 px-3 sm:px-4 font-semibold text-right">Survival</th>
                <th className="py-2.5 px-3 sm:px-4 font-semibold">Oaths &amp; Boosts</th>
                <th className="py-2.5 px-3 sm:px-4 font-semibold text-right">Deep Assignment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {visibleArmies.map((army) => {
                const parentRealm = realmByEntityId.get(army.realmEntityId);
                const meta = ASPECT_META[army.aspectId];
                const playerName = parentRealm
                  ? formatPlayerIdentity(parentRealm, profiles).primaryName
                  : army.guardingSiteNumber !== null
                    ? `${meta.name} Guard${army.guardSlot ? ` · Slot #${army.guardSlot}` : ''}`
                    : `Realm #${army.realmId}`;
                const boosts = formatArmyBoostBadges(army);
                const guardedSite =
                  army.guardingSiteNumber !== null
                    ? siteByNumber.get(army.guardingSiteNumber)
                    : undefined;
                const siteBadge = guardedSite
                  ? getSiteAssignmentVisual(guardedSite)
                  : null;
                const hasOaths = army.oaths.length > 0;
                const hasBoosts = boosts.length > 0;
                const survival = calcDeepSurvival(army);

                return (
                  <tr
                    key={army.explorerId}
                    onClick={() => parentRealm && onSelectPlayer(parentRealm)}
                    className={
                      parentRealm
                        ? 'hover:bg-slate-800/40 transition cursor-pointer'
                        : 'transition'
                    }
                  >
                    <td
                      title={playerName}
                      className="py-2.5 px-3 sm:px-4 font-semibold text-slate-100 whitespace-nowrap max-w-[160px] truncate"
                    >
                      {playerName}
                    </td>

                    <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${meta.badgeBg} ${meta.badgeText} ${meta.border}`}
                      >
                        <AspectEmblem aspectId={army.aspectId} size="xs" />
                        <span>{meta.name}</span>
                      </span>
                    </td>

                    <td className="py-2.5 px-3 sm:px-4 text-slate-200 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <GameIcon name={getUnitIconName(army.category)} size="xs" />
                        <span>{normalizeTroopCategory(army.category)}</span>
                      </span>
                    </td>

                    <td className="py-2.5 px-3 sm:px-4 text-right font-mono font-bold text-amber-300 whitespace-nowrap">
                      {formatNumber(army.troops)}
                    </td>

                    <td
                      title={formatDeepSurvivalTooltip(survival)}
                      className="py-2.5 px-3 sm:px-4 text-right whitespace-nowrap cursor-help"
                    >
                      <div
                        className={`font-mono font-semibold ${getDeepSurvivalColorClass(survival)}`}
                      >
                        ~{formatDeepSurvivalDuration(survival.totalSeconds)}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">
                        -{formatDeepDrainRate(survival)}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 sm:px-4 min-w-[200px]">
                      {hasOaths || hasBoosts ? (
                        <div className="flex flex-col gap-1">
                          {hasOaths && (
                            <div className="flex flex-wrap items-center gap-1">
                              {army.oaths.map((oath) => (
                                <OathPill key={oath.bit} oath={oath} />
                              ))}
                            </div>
                          )}
                          {hasBoosts && (
                            <div className="flex flex-wrap items-center gap-1">
                              {boosts.map((b) => (
                                <BoostPill key={b} label={b} />
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 sm:px-4 text-right whitespace-nowrap">
                      {siteBadge ? (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-medium text-[11px] ${siteBadge.pillClass}`}
                        >
                          <GameIcon name={siteBadge.icon} size="xs" />
                          <span>{siteBadge.label}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">Roaming</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};