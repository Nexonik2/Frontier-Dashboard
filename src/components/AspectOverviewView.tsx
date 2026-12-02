import React, { useMemo, useState } from 'react';
import type { AspectId, FrontierDashboardData, NormalizedRealm } from '../types/frontier';
import { ASPECT_META, normalizeTroopCategory } from '../utils/parsers';
import type { PlayerProfileMap } from '../utils/identity';
import { AspectChartsRow } from './aspect/AspectChartsRow';
import { AspectComparisonTable } from './aspect/AspectComparisonTable';
import { AspectKpiCards, type AspectBaneSummary } from './aspect/AspectKpiCards';
import { AspectTacticalLists } from './aspect/AspectTacticalLists';
import { BaneQuestTracker } from './aspect/BaneQuestTracker';
import { AspectFilterBar } from './common/AspectFilterBar';

interface AspectOverviewViewProps {
  data: FrontierDashboardData;
  profiles: PlayerProfileMap;
  onSelectPlayer: (realm: NormalizedRealm) => void;
}

export const AspectOverviewView: React.FC<AspectOverviewViewProps> = ({
  data,
  profiles,
  onSelectPlayer,
}) => {
  const [selectedAspect, setSelectedAspect] = useState<AspectId | 'ALL'>('ALL');

  const realms = data.realms ?? [];
  const armies = data.armies ?? [];
  const priorDayActivity = data.priorDayActivity ?? { 1: 0, 2: 0, 3: 0, 4: 0 };
  const dailyActivity = data.dailyActivity ?? [];
  const teamBaneAspects = data.teamBaneAspects ?? [];
  const altarBars = data.altarBars ?? { 1: 0, 2: 0, 3: 0, 4: 0 };

  const activeMeta = selectedAspect === 'ALL' ? null : ASPECT_META[selectedAspect];
  const hasWorldBane = (data.worldBaneKind ?? 0) > 0;
  const hasTeamBane =
    selectedAspect !== 'ALL' && teamBaneAspects.includes(selectedAspect);
  const isBaneActiveToday =
    selectedAspect === 'ALL' ? hasWorldBane : hasWorldBane || hasTeamBane;

  const isSimulated = data.game.name.includes('Simulated');

  // Resolve bulk QuestProgress + LaborGrant status per Realm without per-player API calls
  const questStatusByRealmHex = useMemo(() => {
    const map = new Map<
      string,
      { progress: number; target: number; isComplete: boolean; isLoaded: boolean }
    >();

    realms.forEach((m, idx) => {
      if (isSimulated) {
        const target = m.level + 1;
        const progress = idx % 3 === 0 ? target : idx % 3 === 1 ? Math.max(1, target - 1) : 0;
        map.set(m.entityId, {
          progress,
          target,
          isComplete: progress >= target,
          isLoaded: true,
        });
        return;
      }

      const target = m.level + 1;
      const isComplete =
        m.questCompletedLevel > 0 ||
        m.questLaborGranted > 0 ||
        m.questEssenceGranted > 0 ||
        m.questProgress >= target;
      const progress = isComplete ? Math.max(m.questProgress, target) : m.questProgress;

      map.set(m.entityId, {
        progress,
        target,
        isComplete,
        isLoaded: true,
      });
    });

    return map;
  }, [realms, isSimulated]);

  const aspectBaneBreakdown: AspectBaneSummary[] = useMemo(() => {
    return ([1, 2, 3, 4] as AspectId[]).map((id) => {
      const members = realms.filter((r) => r.aspectId === id);
      const priorActive = priorDayActivity[id] ?? 0;
      const target = Math.max(1, Math.ceil(priorActive * 0.25));

      let completedCount = 0;
      for (const m of members) {
        if (questStatusByRealmHex.get(m.entityId)?.isComplete) {
          completedCount += 1;
        }
      }

      return {
        id,
        meta: ASPECT_META[id],
        completed: completedCount,
        target,
        priorActive,
        loaded: members.length > 0,
      };
    });
  }, [realms, priorDayActivity, questStatusByRealmHex]);

  const comparisonRows = useMemo(() => {
    return ([1, 2, 3, 4] as AspectId[]).map((id) => {
      const m = ASPECT_META[id];
      const members = realms.filter((r) => r.aspectId === id);
      const aspectArmies = armies.filter((a) => a.aspectId === id);
      const playersFielded = new Set(aspectArmies.map((a) => a.realmEntityId)).size;

      let knights = 0;
      let crossbows = 0;
      let scouts = 0;
      for (const a of aspectArmies) {
        const cat = normalizeTroopCategory(a.category);
        if (cat === 'Knight') knights += a.troops;
        else if (cat === 'Archer') crossbows += a.troops;
        else scouts += a.troops;
      }

      const totalTroops = knights + crossbows + scouts;
      const tiers = {
        Empire: members.filter((r) => r.level === 3).length,
        Kingdom: members.filter((r) => r.level === 2).length,
        City: members.filter((r) => r.level === 1).length,
        Settlement: members.filter((r) => r.level === 0).length,
      };

      return {
        id,
        meta: m,
        memberCount: members.length,
        playersFielded,
        altarBar: altarBars[id] ?? 0,
        knights,
        crossbows,
        scouts,
        totalTroops,
        avgTroopsPerPlayer: members.length > 0 ? totalTroops / members.length : 0,
        tiers,
      };
    });
  }, [realms, armies, altarBars]);

  const strengthRankedRows = useMemo(
    () => [...comparisonRows].sort((a, b) => b.totalTroops - a.totalTroops),
    [comparisonRows]
  );
  const maxAspectTroops = strengthRankedRows[0]?.totalTroops ?? 0;

  const metrics = useMemo(() => {
    const scopedRealms =
      selectedAspect === 'ALL'
        ? realms
        : realms.filter((r) => r.aspectId === selectedAspect);
    const scopedArmies =
      selectedAspect === 'ALL'
        ? armies
        : armies.filter((a) => a.aspectId === selectedAspect);

    const priorActive =
      selectedAspect === 'ALL'
        ? ([1, 2, 3, 4] as AspectId[]).reduce(
            (sum, id) => sum + (priorDayActivity[id] ?? 0),
            0
          )
        : (priorDayActivity[selectedAspect] ?? 0);

    const unitCounts: Record<string, number> = { Knight: 0, Archer: 0, Scout: 0 };
    for (const army of scopedArmies) {
      const cat = normalizeTroopCategory(army.category);
      unitCounts[cat] = (unitCounts[cat] ?? 0) + army.troops;
    }

    const questRows = scopedRealms
      .map((realm) => {
        const q = questStatusByRealmHex.get(realm.entityId) ?? {
          progress: 0,
          target: realm.level + 1,
          isComplete: false,
          isLoaded: true,
        };
        const pct = q.target > 0 ? Math.min(100, Math.round((q.progress / q.target) * 100)) : 0;
        return {
          realm,
          progress: q.progress,
          target: q.target,
          pct,
          isComplete: q.isComplete,
          isLoaded: q.isLoaded,
        };
      })
      .sort((a, b) => {
        if (a.isComplete !== b.isComplete) return a.isComplete ? -1 : 1;
        if (b.pct !== a.pct) return b.pct - a.pct;
        if (b.progress !== a.progress) return b.progress - a.progress;
        return (b.realm.lastActiveAt ?? 0) - (a.realm.lastActiveAt ?? 0);
      });

    return {
      scopedRealms,
      scopedArmies,
      priorActive,
      baneLiftTarget: Math.max(1, Math.ceil(priorActive * 0.25)),
      fieldedPlayerCount: new Set(scopedArmies.map((a) => a.realmEntityId)).size,
      unitCounts,
      totalTroops: scopedArmies.reduce((sum, a) => sum + a.troops, 0),
      tierBreakdown: {
        Empire: scopedRealms.filter((r) => r.level === 3).length,
        Kingdom: scopedRealms.filter((r) => r.level === 2).length,
        City: scopedRealms.filter((r) => r.level === 1).length,
        Settlement: scopedRealms.filter((r) => r.level === 0).length,
      },
      rosterByActivity: [...scopedRealms].sort(
        (a, b) => (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0) || b.glory - a.glory
      ),
      topArmies: [...scopedArmies].sort((a, b) => b.troops - a.troops).slice(0, 10),
      questRows,
      loadedCount: questRows.filter((r) => r.isLoaded).length,
      completedCount: questRows.filter((r) => r.isComplete).length,
    };
  }, [realms, armies, priorDayActivity, selectedAspect, questStatusByRealmHex]);

  return (
    <div className="space-y-5 sm:space-y-6 text-left">
      {/* Aspect Filter Bar */}
      <AspectFilterBar
        selectedAspect={selectedAspect}
        onSelectAspect={setSelectedAspect}
      />

      <AspectKpiCards
        selectedAspect={selectedAspect}
        isBaneActiveToday={isBaneActiveToday}
        hasTeamBane={hasTeamBane}
        baneLiftTarget={metrics.baneLiftTarget}
        priorActive={metrics.priorActive}
        fieldedPlayerCount={metrics.fieldedPlayerCount}
        totalMembers={metrics.scopedRealms.length}
        loadedQuestCount={metrics.loadedCount}
        completedQuestCount={metrics.completedCount}
        aspectBaneBreakdown={aspectBaneBreakdown}
        totalTroops={metrics.totalTroops}
        armyCount={metrics.scopedArmies.length}
        tierBreakdown={metrics.tierBreakdown}
      />

      {selectedAspect !== 'ALL' && activeMeta && (
        <BaneQuestTracker
          activeMeta={activeMeta}
          isBaneActiveToday={isBaneActiveToday}
          hasTeamBane={hasTeamBane}
          baneLiftTarget={metrics.baneLiftTarget}
          priorActive={metrics.priorActive}
          totalMembers={metrics.scopedRealms.length}
          loadedCount={metrics.loadedCount}
          completedCount={metrics.completedCount}
          questRows={metrics.questRows}
          profiles={profiles}
          onSelectPlayer={onSelectPlayer}
        />
      )}

      <AspectChartsRow
        selectedAspect={selectedAspect}
        strengthRankedRows={strengthRankedRows}
        maxAspectTroops={maxAspectTroops}
        unitCounts={metrics.unitCounts}
        dailyActivity={dailyActivity}
      />

      <AspectComparisonTable rows={comparisonRows} selectedAspect={selectedAspect} />

      <AspectTacticalLists
        selectedAspect={selectedAspect}
        allRealms={realms}
        topArmies={metrics.topArmies}
        rosterByActivity={metrics.rosterByActivity}
        profiles={profiles}
        onSelectPlayer={onSelectPlayer}
      />
    </div>
  );
};