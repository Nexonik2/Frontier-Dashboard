import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchLiveFrontierData, subscribeToHeraldUpdates } from './api/heraldClient';
import { AspectOverviewView } from './components/AspectOverviewView';
import { BattleSimulatorView } from './components/BattleSimulatorView';
import { DeepRadarView } from './components/DeepRadarView';
import { HeaderBar } from './components/HeaderBar';
import { PlayerInspectDrawer } from './components/PlayerInspectDrawer';
import { SeasonRecapView } from './components/SeasonRecapView';
import { SeasonStatusBar } from './components/SeasonStatusBar';
import { WarRoomView } from './components/WarRoomView';
import type { FrontierDashboardData, NormalizedRealm, TabKey } from './types/frontier';
import { getTeamBaneStatusByAspect } from './utils/parsers';
import {
  fetchPlayerProfiles,
  loadCachedProfiles,
  loadStaticSeasonProfiles,
  type PlayerProfileMap,
} from './utils/identity';

// Toggle to false (and re-point default tab to 'season-overview') when Season 2 launches.
const SEASON_ARCHIVE_MODE = true;

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>(
    SEASON_ARCHIVE_MODE ? 'season-recap' : 'season-overview'
  );
  const [liveData, setLiveData] = useState<FrontierDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(!SEASON_ARCHIVE_MODE);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [inspectedRealm, setInspectedRealm] = useState<NormalizedRealm | null>(null);
  const [profiles, setProfiles] = useState<PlayerProfileMap>(() => loadCachedProfiles());

  const loadData = useCallback(async (force = false) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await fetchLiveFrontierData(force);
      setLiveData(result);
      const wallets = result.realms.map((r) => r.owner);
      fetchPlayerProfiles(wallets).then((resolved) => {
        setProfiles(resolved);
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No Season 1 game is currently live on the shard.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaticSeasonProfiles().then((staticProfs) => {
      if (Object.keys(staticProfs).length > 0) {
        setProfiles((prev) => ({ ...staticProfs, ...prev }));
      }
    });
  }, []);

  useEffect(() => {
    if (SEASON_ARCHIVE_MODE) return;
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (SEASON_ARCHIVE_MODE) return;
    setSseConnected(true);
    const unsubscribe = subscribeToHeraldUpdates(() => {
      loadData(false);
    });
    return () => {
      setSseConnected(false);
      unsubscribe();
    };
  }, [loadData]);

  const isPreSeason = liveData !== null && liveData.game.status !== 'Live';
  const teamBaneStatus = useMemo(
    () =>
      liveData
        ? getTeamBaneStatusByAspect(
            liveData.realms,
            liveData.priorDayActivity,
            liveData.teamBaneAspects
          )
        : undefined,
    [liveData]
  );

  const handleSelectTab = useCallback((tab: TabKey) => {
    if (SEASON_ARCHIVE_MODE && tab !== 'season-recap') return;
    setActiveTab(tab);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <HeaderBar
        activeTab={activeTab}
        lastFetchedAt={liveData?.fetchedAt ?? Date.now()}
        isLoading={isLoading}
        sseConnected={sseConnected}
        archiveMode={SEASON_ARCHIVE_MODE}
        onSelectTab={handleSelectTab}
      />

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex-1 min-w-0">
        {!SEASON_ARCHIVE_MODE && errorMsg && (
          <div className="mb-4 p-3.5 sm:p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span>{errorMsg}</span>
            <button
              onClick={() => loadData(true)}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium cursor-pointer self-start sm:self-auto shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {!SEASON_ARCHIVE_MODE && isPreSeason && (
          <div className="mb-4 p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-200">
            Season 1 (Release 38) is currently in pre-season standby ({liveData.game.name} ·{' '}
            {liveData.game.status}). Live shard telemetry will populate automatically once the season starts.
          </div>
        )}

        {activeTab === 'season-recap' ? (
          <SeasonRecapView profiles={profiles} />
        ) : !liveData && !errorMsg ? (
          <div className="py-24 text-center text-sm text-slate-400">
            Loading Realms: Frontier shard telemetry…
          </div>
        ) : liveData ? (
          <>
            {activeTab !== 'battle-simulator' && (
              <SeasonStatusBar
                game={liveData.game}
                worldBaneKind={liveData.worldBaneKind}
                teamBaneStatus={teamBaneStatus}
              />
            )}

            {activeTab === 'season-overview' && (
              <WarRoomView
                data={liveData}
                profiles={profiles}
                onInspectPlayer={(realm) => setInspectedRealm(realm)}
              />
            )}

            {activeTab === 'aspect-overview' && (
              <AspectOverviewView
                data={liveData}
                profiles={profiles}
                onSelectPlayer={(realm) => setInspectedRealm(realm)}
              />
            )}

            {activeTab === 'deep-radar' && (
              <DeepRadarView
                data={liveData}
                profiles={profiles}
                onSelectPlayer={(realm) => setInspectedRealm(realm)}
              />
            )}

            {activeTab === 'battle-simulator' && (
              <BattleSimulatorView
                data={liveData}
                profiles={profiles}
              />
            )}
          </>
        ) : null}
      </main>

      {/* Slide-Over Player & Realm Inspector */}
      {liveData && (
        <PlayerInspectDrawer
          realm={inspectedRealm}
          data={liveData}
          profiles={profiles}
          onClose={() => setInspectedRealm(null)}
        />
      )}
    </div>
  );
}

export default App;