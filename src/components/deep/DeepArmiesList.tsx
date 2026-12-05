import React from 'react';
import { Shield } from 'lucide-react';
import type {
  AspectId,
  NormalizedArmy,
  NormalizedDeepSite,
  NormalizedRealm,
} from '../../types/frontier';
import {
  ASPECT_META,
  formatNumber,
  normalizeTroopCategory,
} from '../../utils/parsers';
import { formatPlayerIdentity, type PlayerProfileMap } from '../../utils/identity';
import { AspectEmblem } from '../common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';
import { GameIcon, getUnitIconName } from '../common/GameIcon';

interface DeepArmiesListProps {
  deepArmies: NormalizedArmy[];
  deepSites: NormalizedDeepSite[];
  selectedAspect: AspectId | 'ALL';
  realmByEntityId: Map<string, NormalizedRealm>;
  profiles: PlayerProfileMap;
  onSelectPlayer: (realm: NormalizedRealm) => void;
}

function getActiveBoosts(army: NormalizedArmy): string[] {
  const list: string[] = [];
  if (army.damageBoostPct > 0) list.push(`+${army.damageBoostPct}% DMG`);
  if (army.defenseBoostPct > 0) list.push(`-${army.defenseBoostPct}% DMG Taken`);
  if (army.staminaBoostPct > 0) list.push(`+${army.staminaBoostPct}% Stamina`);
  if (army.exploreBoostPct > 0) list.push(`+${army.exploreBoostPct}% Loot`);
  if ((army.antidoteTier ?? 0) > 0) list.push(`Antidote T${army.antidoteTier}`);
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
                <th className="py-2.5 px-3 sm:px-4 font-semibold">Oaths</th>
                <th className="py-2.5 px-3 sm:px-4 font-semibold">Active Boosts</th>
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
                const boosts = getActiveBoosts(army);
                const guardedSite =
                  army.guardingSiteNumber !== null
                    ? siteByNumber.get(army.guardingSiteNumber)
                    : undefined;
                const siteLabel = guardedSite
                  ? guardedSite.isHeart
                    ? 'The Heart'
                    : guardedSite.kindName
                  : '';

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
                    <td className="py-2.5 px-3 sm:px-4 font-semibold text-slate-100 whitespace-nowrap">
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

                    <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap">
                      {army.oaths.length > 0 ? (
                        <div className="inline-flex items-center gap-1">
                          {army.oaths.map((oath) => (
                            <span
                              key={oath.bit}
                              title={`${oath.name} (${oath.aspectName}): ${oath.effect}`}
                              className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${getOathPillClass(
                                oath.name
                              )}`}
                            >
                              {oath.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-500">None</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap">
                      {boosts.length > 0 ? (
                        <div className="inline-flex items-center gap-1">
                          {boosts.map((b) => (
                            <span
                              key={b}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-medium"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-500">None</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 sm:px-4 text-right whitespace-nowrap">
                      {guardedSite ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30 font-medium text-[11px]">
                          <Shield className="h-3 w-3 shrink-0" />
                          Guarding #{guardedSite.siteNumber} {siteLabel}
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