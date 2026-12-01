import React, { useMemo, useState } from 'react';
import type { AspectId, FrontierDashboardData, NormalizedRealm } from '../types/frontier';
import type { PlayerProfileMap } from '../utils/identity';
import { AspectFilterBar } from './common/AspectFilterBar';
import { DeepArmiesList } from './deep/DeepArmiesList';
import { DeepRingAccordion } from './deep/DeepRingAccordion';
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

  return (
    <div className="space-y-5 sm:space-y-6 text-left">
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

      <DeepRingAccordion
        deepSites={data.deepSites ?? []}
        deepRealmsCount={data.deepRealmsCount ?? 0}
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