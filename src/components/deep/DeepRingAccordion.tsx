import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Shield, Skull } from 'lucide-react';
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

interface DeepRingAccordionProps {
  deepSites: NormalizedDeepSite[];
  deepRealmsCount: number;
  selectedAspect: AspectId | 'ALL';
  realmByEntityId: Map<string, NormalizedRealm>;
  profiles: PlayerProfileMap;
  onSelectPlayer: (realm: NormalizedRealm) => void;
}

const SHORT_KIND_LABEL: Record<NormalizedDeepSite['kindName'], string> = {
  'Hyperstructure Archive': 'Archive',
  'Bane Altar': 'Altar',
  'Essence Core': 'Core',
  'Ethereal Mine': 'Mine',
};

function getSiteMaxSlots(site: NormalizedDeepSite): number {
  if (typeof site.maxGuardSlots === 'number') return site.maxGuardSlots;
  return site.kindCode === 1 || site.kindCode === 2 ? 1 : 4;
}

function getSiteDisplayName(site: NormalizedDeepSite): string {
  return site.isHeart ? 'The Heart' : site.kindName;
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

function getSiteHeaderPillStyle(
  site: NormalizedDeepSite,
  selectedAspect: AspectId | 'ALL'
): { className: string; title: string } {
  const displayName = getSiteDisplayName(site);
  const maxSlots = getSiteMaxSlots(site);

  if (site.controllingAspect) {
    const meta = ASPECT_META[site.controllingAspect];
    const dimmed =
      selectedAspect !== 'ALL' && site.controllingAspect !== selectedAspect
        ? 'opacity-35'
        : 'opacity-100';

    return {
      className: `${meta.badgeBg} ${meta.badgeText} ${meta.border} ${dimmed}`,
      title: `#${site.siteNumber} ${displayName} — ${meta.name} (${site.guardSlotsUsed}/${maxSlots})`,
    };
  }

  if (site.isUnoccupied) {
    return {
      className: 'bg-slate-600/35 text-slate-200 border-slate-500/60',
      title: `#${site.siteNumber} ${displayName} — Unoccupied`,
    };
  }

  const beastSummary = site.beastGuards
    .map((b) => `${formatNumber(b.troops)} ${b.combatMark}`)
    .join(', ');

  return {
    className: 'bg-slate-900/90 text-slate-500 border-slate-800',
    title: `#${site.siteNumber} ${displayName} — Beast Guarded (${beastSummary || `${formatNumber(site.guardTroops)} troops`})`,
  };
}

export const DeepRingAccordion: React.FC<DeepRingAccordionProps> = ({
  deepSites,
  selectedAspect,
  realmByEntityId,
  profiles,
  onSelectPlayer,
}) => {
  const ringNumbers = useMemo(() => {
    const unique = Array.from(new Set(deepSites.map((s) => s.ring))).sort((a, b) => a - b);
    return unique.length > 0 ? unique : [1, 2];
  }, [deepSites]);

  const [openRings, setOpenRings] = useState<Record<number, boolean>>(() => ({
    1: true,
    2: true,
    3: true,
    4: true,
    5: true,
  }));

  useEffect(() => {
    setOpenRings((prev) => {
      const next = { ...prev };
      for (const r of ringNumbers) {
        if (next[r] === undefined) next[r] = true;
      }
      return next;
    });
  }, [ringNumbers]);

  const toggleRing = (ring: number) => {
    setOpenRings((prev) => ({ ...prev, [ring]: !(prev[ring] ?? true) }));
  };

  if (deepSites.length === 0) {
    return (
      <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-6 text-center text-xs text-slate-500">
        No sites are currently active in The Deep.
      </section>
    );
  }

  return (
    <div className="space-y-3">
      {ringNumbers.map((ring) => {
        const isOpen = openRings[ring] ?? true;

        const ringSites = deepSites
          .filter((s) => s.ring === ring)
          .sort((a, b) => a.siteNumber - b.siteNumber);

        const visibleSites = [...ringSites]
          .filter((s) =>
            selectedAspect === 'ALL' ? true : s.controllingAspect === selectedAspect
          )
          .sort((a, b) => {
            if (a.isBeastGuarded !== b.isBeastGuarded) {
              return a.isBeastGuarded ? 1 : -1;
            }
            if (!a.isBeastGuarded && !b.isBeastGuarded && b.guardTroops !== a.guardTroops) {
              return b.guardTroops - a.guardTroops;
            }
            return a.siteNumber - b.siteNumber;
          });

        const hasHeartOnly = ringSites.length === 1 && ringSites[0].isHeart;

        return (
          <section
            key={ring}
            className="rounded-xl border overflow-hidden transition bg-slate-900/90 border-slate-800"
          >
            {/* Collapsible Ring Drawer Header */}
            <button
              type="button"
              onClick={() => toggleRing(ring)}
              className="w-full px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 text-left hover:bg-slate-800/30 transition cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
                <span className="text-sm font-bold text-slate-100 shrink-0">
                  {hasHeartOnly ? 'Center · The Heart' : `Ring ${ring}`}
                </span>

                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-950 text-slate-400 border border-slate-800 font-medium">
                  {ringSites.length} {ringSites.length === 1 ? 'site' : 'sites'}
                </span>
              </div>

              {/* Site Ownership Summary Pills */}
              <div className="flex flex-wrap items-center gap-1.5 pl-6 sm:pl-0 sm:justify-end">
                {ringSites.map((site) => {
                  const pill = getSiteHeaderPillStyle(site, selectedAspect);
                  const pillText = site.isHeart ? 'Heart' : SHORT_KIND_LABEL[site.kindName];
                  return (
                    <span
                      key={site.entityId}
                      title={pill.title}
                      className={`text-[10px] sm:text-[11px] px-2 py-0.5 rounded-md border font-semibold tracking-tight transition ${pill.className}`}
                    >
                      {pillText}
                    </span>
                  );
                })}
              </div>
            </button>

            {/* Drawer Body */}
            {isOpen && (
              <div className="p-3 sm:p-4 pt-1 border-t border-slate-800/70">
                {visibleSites.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    {selectedAspect === 'ALL'
                      ? 'No structures found in this ring.'
                      : `No structures in Ring ${ring} are currently held by ${ASPECT_META[selectedAspect].name}.`}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                    {visibleSites.map((site) => {
                      const ctrlMeta = site.controllingAspect
                        ? ASPECT_META[site.controllingAspect]
                        : null;
                      const maxSlots = getSiteMaxSlots(site);
                      const displayName = getSiteDisplayName(site);

                      return (
                        <div
                          key={site.entityId}
                          className={`rounded-xl p-3 sm:p-3.5 border flex flex-col justify-start gap-2.5 ${
                            ctrlMeta
                              ? `bg-slate-950/80 ${ctrlMeta.border}`
                              : site.isUnoccupied
                                ? 'bg-slate-950/80 border-slate-600/60'
                                : 'bg-slate-950/70 border-slate-800'
                          }`}
                        >
                          {/* Site Header */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-mono text-slate-500 shrink-0">
                                #{site.siteNumber}
                              </span>
                              <span className="text-xs font-bold text-slate-100 truncate">
                                {displayName}
                              </span>
                              {site.isHeart && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/35 font-semibold shrink-0">
                                  +2/tick
                                </span>
                              )}
                            </div>

                            {ctrlMeta ? (
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded-full font-semibold border shrink-0 ${ctrlMeta.badgeBg} ${ctrlMeta.badgeText} ${ctrlMeta.border}`}
                              >
                                {ctrlMeta.name} ({site.guardSlotsUsed}/{maxSlots})
                              </span>
                            ) : site.isUnoccupied ? (
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-600/35 text-slate-200 border border-slate-500/60 font-medium shrink-0">
                                Unoccupied
                              </span>
                            ) : (
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-900 text-slate-300 border border-slate-700 inline-flex items-center gap-1 shrink-0">
                                <Skull className="h-3 w-3 text-slate-400" />
                                Beast Guarded
                              </span>
                            )}
                          </div>

                          {/* PvE Beast Guard */}
                          {site.isBeastGuarded && site.beastGuards.length > 0 && (
                            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                              {site.beastGuards.map((beast) => (
                                <div
                                  key={beast.slot}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <span className="text-slate-400 inline-flex items-center gap-1.5">
                                    <Skull className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                    <span>Beast Guard · {beast.combatMark}</span>
                                  </span>
                                  <strong className="font-mono text-slate-100">
                                    {formatNumber(beast.troops)} troops
                                  </strong>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Player Aspect Garrison (Total shown only when 2+ squads defend) */}
                          {site.guards.length > 0 && (
                            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                              {site.guards.length > 1 && (
                                <div className="flex items-center justify-between gap-2 text-xs pb-1">
                                  <span className="text-slate-400 inline-flex items-center gap-1">
                                    <Shield className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                    Total Garrison
                                  </span>
                                  <strong className="font-mono text-slate-100">
                                    {formatNumber(site.guardTroops)} troops
                                  </strong>
                                </div>
                              )}

                              {site.guards.map((squad) => {
                                const parentRealm =
                                  squad.realmEntityId !== '0x0'
                                    ? realmByEntityId.get(squad.realmEntityId)
                                    : undefined;
                                const aspectLabel = ASPECT_META[squad.aspectId].name;
                                const guardTitle = parentRealm
                                  ? formatPlayerIdentity(parentRealm, profiles).primaryName
                                  : squad.realmId > 0
                                    ? `Realm #${squad.realmId}`
                                    : `${aspectLabel} Guard · Slot #${squad.slot}`;
                                const boosts = formatBoostBadges(squad);
                                const unitLabel = normalizeTroopCategory(squad.category);
                                const isInteractive = Boolean(parentRealm);

                                return (
                                  <div
                                    key={squad.explorerId}
                                    role={isInteractive ? 'button' : undefined}
                                    tabIndex={isInteractive ? 0 : undefined}
                                    onClick={() => parentRealm && onSelectPlayer(parentRealm)}
                                    onKeyDown={(e) => {
                                      if (
                                        parentRealm &&
                                        (e.key === 'Enter' || e.key === ' ')
                                      ) {
                                        e.preventDefault();
                                        onSelectPlayer(parentRealm);
                                      }
                                    }}
                                    className={`w-full px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-lg bg-slate-900/90 border border-slate-800 text-left text-[11px] transition space-y-1.5 ${
                                      isInteractive
                                        ? 'hover:border-slate-700 cursor-pointer'
                                        : ''
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="font-semibold text-slate-100 truncate">
                                          {guardTitle}
                                        </span>
                                        <span className="text-slate-400 shrink-0">
                                          · {unitLabel}
                                        </span>
                                      </div>

                                      <span className="font-mono font-bold text-amber-300 shrink-0">
                                        {formatNumber(squad.troops)}
                                      </span>
                                    </div>

                                    {(squad.oaths.length > 0 || boosts.length > 0) && (
                                      <div className="flex flex-wrap gap-1">
                                        {squad.oaths.map((oath) => (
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
                                        {boosts.map((b) => (
                                          <span
                                            key={b}
                                            className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-medium"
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
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};