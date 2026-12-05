import React, { useMemo, useState } from 'react';
import type { AspectId, FrontierDashboardData, NormalizedRealm } from '../types/frontier';
import type { PlayerProfileMap } from '../utils/identity';
import { AspectFilterBar } from './common/AspectFilterBar';
import { DeepArmiesList } from './deep/DeepArmiesList';
import { DeepHexRadarMap } from './deep/DeepHexRadarMap';
import { DeepSummaryBar } from './deep/DeepSummaryBar';

interface DeepRadarViewProps {
  data: FrontierDashboardData;
  profiles: PlayerProfileMap;
  onSelectPlayer: (realm: NormalizedRealm) => void;
}

export const DeepRadarView: React.FC<DeepRadarViewProps> = ({
  data,
  profiles,
  onSelectPlayer,
}) => {
  const [selectedAspect, setSelectedAspect] = useState<AspectId | 'ALL'>('ALL');

  const deepArmies = useMemo(
    () => (data.armies ?? []).filter((a) => a.inDeep),
    [data.armies]
  );

  const realmByEntityId = useMemo(() => {
    const map = new Map<string, NormalizedRealm>();
    for (const r of data.realms ?? []) {
      map.set(r.entityId, r);
    }
    return map;
  }, [data.realms]);

  const activeDayIndex = Math.max(0, data.game.day_index ?? 0);
  const currentDeepGatePoints = useMemo(() => {
    const expansions = data.deepSiteExpansions ?? [];
    const todayEntry =
      expansions.find((e) => e.day === activeDayIndex) ??
      expansions[expansions.length - 1];
    return todayEntry?.points;
  }, [data.deepSiteExpansions, activeDayIndex]);

  return (
    <div className="space-y-3.5 sm:space-y-4 text-left">
      <AspectFilterBar
        selectedAspect={selectedAspect}
        onSelectAspect={setSelectedAspect}
      />

      <DeepSummaryBar
        selectedAspect={selectedAspect}
        onSelectAspect={setSelectedAspect}
        deepSites={data.deepSites ?? []}
        deepArmies={deepArmies}
        deepRealmsCount={data.deepRealmsCount ?? 0}
      />

      <DeepHexRadarMap
        deepSites={data.deepSites ?? []}
        gatePoints={currentDeepGatePoints}
        selectedAspect={selectedAspect}
        realmByEntityId={realmByEntityId}
        profiles={profiles}
        onSelectPlayer={onSelectPlayer}
      />

      <DeepArmiesList
        deepArmies={deepArmies}
        deepSites={data.deepSites ?? []}
        selectedAspect={selectedAspect}
        realmByEntityId={realmByEntityId}
        profiles={profiles}
        onSelectPlayer={onSelectPlayer}
      />
    </div>
  );
};