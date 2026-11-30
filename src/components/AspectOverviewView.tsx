import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { type LivePlayerState } from '../api/heraldClient';
import type { AspectId, FrontierDashboardData, NormalizedRealm } from '../types/frontier';
import { ASPECT_META } from '../utils/parsers';
import type { PlayerProfileMap } from '../utils/identity';
import { AspectChartsRow } from './aspect/AspectChartsRow';
import { AspectComparisonTable } from './aspect/AspectComparisonTable';
import { AspectKpiCards, type AspectBaneSummary } from './aspect/AspectKpiCards';
import { AspectTacticalLists } from './aspect/AspectTacticalLists';
import { BaneQuestTracker } from './aspect/BaneQuestTracker';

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
  const [questStates, setQuestStates] = useState<Record<string, LivePlayerState | null>>({});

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

  const loadQuestsForScope = useCallback(
    async (scope: AspectId | 'ALL', _force = false) => {
      const members =
        scope === 'ALL' ? realms : realms.filter((r) => r.aspectId === scope);
      if (members.length === 0) return;

      if (isSimulated) {
        const simMap: Record<string, LivePlayerState | null> = {};
        members.forEach((m, idx) => {
          const target = m.level + 1;
          const progress = idx % 3 === 0 ? target : idx % 3 === 1 ? Math.max(1, target - 1) : 0;
          simMap[m.owner.toLowerCase()] = {
            registered: true,
            settled: true,
            held_realm_id: m.realmId,
            has_home_source: true,
            taken_realm_ids: [m.realmId],
            today_quest: {
              quest_id: 2,
              progress,
              target,
              labor: 1000 * Math.pow(2, m.level),
            },
            fragments: null,
            ancient_seal: false,
          };
        });
        setQuestStates((prev) => ({ ...prev, ...simMap }));
        return;
      }
    },
    [realms, isSimulated]
  );

  // Automatically sync quest completion across all Aspects on World Bane days
  useEffect(() => {
    if (isBaneActiveToday) {
      loadQuestsForScope(selectedAspect, false);
    }
  }, [selectedAspect, isBaneActiveToday, loadQuestsForScope]);

  const aspectBaneBreakdown: AspectBaneSummary[] = useMemo(() => {
    return ([1, 2, 3, 4] as AspectId[]).map((id) => {
      const members = realms.filter((r) => r.aspectId === id);
      const priorActive = priorDayActivity[id] ?? 0;
      const target = Math.max(1, Math.ceil(priorActive * 0.25));

      let loadedCount = 0;
      let completedCount = 0;
      for (const m of members) {
        const key = m.owner.toLowerCase();
        if (key in questStates) {
          loadedCount += 1;
          const q = questStates[key]?.today_quest;
          if (q && q.progress >= q.target) {
            completedCount += 1;
          }
        }
      }

      return {
        id,
        meta: ASPECT_META[id],
        completed: completedCount,
        target,
        priorActive,
        loaded: loadedCount > 0,
      };
    });
  }, [realms, priorDayActivity, questStates]);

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
        if (a.category === 'Knight') knights += a.troops;
        else if (a.category === 'Crossbowman') crossbows += a.troops;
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

    const unitCounts: Record<string, number> = { Knight: 0, Crossbowman: 0, Scout: 0 };
    for (const army of scopedArmies) {
      unitCounts[army.category] = (unitCounts[army.category] ?? 0) + army.troops;
    }

    const questRows = scopedRealms
      .map((realm) => {
        const state = questStates[realm.owner.toLowerCase()];
        const q = state?.today_quest ?? null;
        const progress = q?.progress ?? 0;
        const target = q?.target ?? realm.level + 1;
        const isLoaded = realm.owner.toLowerCase() in questStates;
        const isComplete = isLoaded && q !== null && progress >= target;
        const pct = target > 0 ? Math.min(100, Math.round((progress / target) * 100)) : 0;
        return { realm, progress, target, pct, isComplete, isLoaded };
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
  }, [realms, armies, priorDayActivity, selectedAspect, questStates]);

  return (
    <div className="space-y-6 text-left">
      {/* Aspect Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setSelectedAspect('ALL')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
            selectedAspect === 'ALL'
              ? 'bg-slate-800 text-white border-slate-600'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          All
        </button>

        {([1, 2, 3, 4] as AspectId[]).map((id) => {
          const m = ASPECT_META[id];
          const active = selectedAspect === id;
          return (
            <button
              key={id}
              onClick={() => setSelectedAspect(id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
                active
                  ? `${m.badgeBg} ${m.badgeText} ${m.border}`
                  : `bg-slate-900 border-slate-800 ${m.badgeText} opacity-75 hover:opacity-100 hover:border-slate-700`
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${m.barFill}`} />
              <span>{m.name}</span>
            </button>
          );
        })}
      </div>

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