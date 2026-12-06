import React, { useMemo } from 'react';
import { Clock } from 'lucide-react';
import type { AspectId, NormalizedArmy, NormalizedRealm } from '../../types/frontier';
import {
  ASPECT_META,
  formatNumber,
  formatRelativeTime,
  formatFullTimestamp,
  normalizeTroopCategory,
} from '../../utils/parsers';
import { formatPlayerIdentity, type PlayerProfileMap } from '../../utils/identity';
import { AspectEmblem } from '../common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';
import { GameIcon } from '../common/GameIcon';
import { getGloryTextClass } from '../common/OathBadges';

interface AspectTacticalListsProps {
  selectedAspect: AspectId | 'ALL';
  allRealms: NormalizedRealm[];
  topArmies: NormalizedArmy[];
  rosterByActivity: NormalizedRealm[];
  profiles: PlayerProfileMap;
  onSelectPlayer: (realm: NormalizedRealm) => void;
}

export const AspectTacticalLists: React.FC<AspectTacticalListsProps> = ({
  selectedAspect,
  allRealms,
  topArmies,
  rosterByActivity,
  profiles,
  onSelectPlayer,
}) => {
  const activeMeta = selectedAspect === 'ALL' ? null : ASPECT_META[selectedAspect];
  const strongestArmyTroops = topArmies[0]?.troops ?? 0;

  const realmByEntityId = useMemo(() => {
    const map = new Map<string, NormalizedRealm>();
    for (const r of allRealms) {
      map.set(r.entityId, r);
    }
    return map;
  }, [allRealms]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:items-stretch">
      {/* Left Card: Top 10 Deployed Armies */}
      <div
        style={getAspectTopBorderStyle(selectedAspect)}
        className="relative rounded-xl bg-slate-900 border border-slate-800 p-3.5 sm:p-4 flex flex-col"
      >
        <AspectTopGlow aspectId={selectedAspect} />
        <h3 className="relative font-display text-sm font-bold tracking-wide text-slate-100 mb-3">
          {activeMeta ? `${activeMeta.name} Top 10 Deployed Armies` : 'Top 10 Deployed Armies'}
        </h3>

        <div className="space-y-2 flex-1">
          {topArmies.map((army, idx) => {
            const parent = realmByEntityId.get(army.realmEntityId);
            const armyAspectMeta = ASPECT_META[army.aspectId];
            const label = parent
              ? formatPlayerIdentity(parent, profiles).primaryName
              : army.guardingSiteNumber !== null
                ? `${armyAspectMeta.name} Guard${army.guardSlot ? ` · Slot #${army.guardSlot}` : ''}`
                : `Realm #${army.realmId}`;
            const unitNorm = normalizeTroopCategory(army.category);
            const unitMeta =
              unitNorm === 'Archer'
                ? { plural: 'Archers', border: 'border-[#5d8aa8]', icon: 'archer' as const }
                : unitNorm === 'Scout'
                  ? { plural: 'Scouts', border: 'border-[#6e9e77]', icon: 'scout' as const }
                  : { plural: 'Knights', border: 'border-[#c8964e]', icon: 'knight' as const };
            const strengthPct =
              strongestArmyTroops > 0
                ? Math.max(4, (army.troops / strongestArmyTroops) * 100)
                : 0;
            const relativePct =
              strongestArmyTroops > 0
                ? Math.round((army.troops / strongestArmyTroops) * 100)
                : 0;

            return (
              <button
                key={army.explorerId}
                type="button"
                disabled={!parent}
                onClick={() => parent && onSelectPlayer(parent)}
                className={`w-full p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 text-left text-xs transition space-y-2 ${
                  parent ? 'hover:border-slate-700 cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-100 flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="font-mono text-slate-500">#{idx + 1}</span>
                      <span
                        title={unitMeta.plural}
                        className={`inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-950 border-[2.5px] ${unitMeta.border} shrink-0 overflow-hidden`}
                      >
                        <GameIcon name={unitMeta.icon} size="xs" />
                      </span>
                      <span className="truncate">{label}</span>
                      {selectedAspect === 'ALL' && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${armyAspectMeta.badgeBg} ${armyAspectMeta.badgeText} ${armyAspectMeta.border}`}
                        >
                          <AspectEmblem aspectId={army.aspectId} size="xs" className="!h-3.5 !w-3.5" />
                          <span>{armyAspectMeta.name}</span>
                        </span>
                      )}
                      {army.inDeep && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded border bg-purple-500/15 text-purple-300 border-purple-500/30">
                          {army.guardingSiteNumber !== null
                            ? `Deep · Site #${army.guardingSiteNumber}`
                            : 'The Deep (-3)'}
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="font-mono text-slate-200 shrink-0">
                    {formatNumber(army.troops)}{' '}
                    <span className="text-slate-500">({relativePct}%)</span>
                  </span>
                </div>

                <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                  <div
                    style={{ width: `${strengthPct}%` }}
                    className={`h-full ${armyAspectMeta.barFill} transition-all duration-500`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Card: Full-Height Scrollable Player Activity */}
      <div
        style={getAspectTopBorderStyle(selectedAspect)}
        className="relative rounded-xl bg-slate-900 border border-slate-800 p-3.5 sm:p-4 flex flex-col"
      >
        <AspectTopGlow aspectId={selectedAspect} />
        <h3 className="relative font-display text-sm font-bold tracking-wide text-slate-100 mb-3">
          {activeMeta ? `${activeMeta.name} Player Activity & Glory` : 'Player Activity & Glory'}
        </h3>

        <div className="relative flex-1 min-h-[300px] lg:min-h-[420px]">
          <div className="max-h-[420px] lg:max-h-none lg:absolute lg:inset-0 overflow-y-auto custom-scrollbar space-y-2 pr-1.5">
            {rosterByActivity.map((realm) => {
              const identity = formatPlayerIdentity(realm, profiles);
              const realmAspectMeta = ASPECT_META[realm.aspectId];
              const eligible = realm.glory >= 100;
              return (
                <button
                  key={realm.entityId}
                  onClick={() => onSelectPlayer(realm)}
                  className="w-full flex items-start sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 hover:border-slate-700 text-left text-xs transition cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-100 flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="truncate">{identity.primaryName}</span>
                      {selectedAspect === 'ALL' && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${realmAspectMeta.badgeBg} ${realmAspectMeta.badgeText} ${realmAspectMeta.border}`}
                        >
                          <AspectEmblem aspectId={realm.aspectId} size="xs" className="!h-3.5 !w-3.5" />
                          <span>{realmAspectMeta.name}</span>
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400 font-normal">
                        ({realm.tierName})
                      </span>
                    </div>
                    <div
                      title={formatFullTimestamp(realm.lastActiveAt)}
                      className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5"
                    >
                      <Clock className="h-3 w-3 text-slate-500 shrink-0" />
                      <span>
                        Last active:{' '}
                        {realm.lastActiveAt
                          ? formatRelativeTime(realm.lastActiveAt)
                          : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="text-right font-mono shrink-0">
                    <div className={getGloryTextClass(realm.glory)}>
                      {formatNumber(realm.glory, 1)} Glory
                    </div>
                    {!eligible && (
                      <div className="text-[10px] text-slate-500">
                        Needs {formatNumber(Math.max(0, 100 - realm.glory), 0)} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};