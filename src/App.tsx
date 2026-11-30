import { useCallback, useEffect, useState } from 'react';
import { fetchLiveFrontierData, subscribeToHeraldUpdates } from './api/heraldClient';
import { AspectOverviewView } from './components/AspectOverviewView';
import { DeepRadarView } from './components/DeepRadarView';
import { HeaderBar } from './components/HeaderBar';
import { PlayerInspectDrawer } from './components/PlayerInspectDrawer';
import { SeasonStatusBar } from './components/SeasonStatusBar';
import { WarRoomView } from './components/WarRoomView';
import type { FrontierDashboardData, NormalizedRealm, TabKey } from './types/frontier';
import {
  fetchPlayerProfiles,
  loadCachedProfiles,
  type PlayerProfileMap,
} from './utils/identity';

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('season-overview');
  const [liveData, setLiveData] = useState<FrontierDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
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
      setErrorMsg(err instanceof Error ? err.message : 'Failed to fetch Herald shard data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    setSseConnected(true);
    const unsubscribe = subscribeToHeraldUpdates(() => {
      loadData(false);
    });
    return () => {
      setSseConnected(false);
      unsubscribe();
    };
  }, [loadData]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {liveData && (
        <HeaderBar
          activeTab={activeTab}
          lastFetchedAt={liveData.fetchedAt}
          isLoading={isLoading}
          sseConnected={sseConnected}
          onSelectTab={setActiveTab}
        />
      )}

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1">
        {errorMsg && (
          <div className="mb-4 p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between">
            <span>{errorMsg}</span>
            <button
              onClick={() => loadData(true)}
              className="px-3 py-1.5 rounded-lg bg-rose-500/30 text-white font-medium cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {!liveData ? (
          <div className="py-24 text-center text-sm text-slate-400">
            Loading Realms: Frontier shard telemetry…
          </div>
        ) : (
          <>
            <SeasonStatusBar
              game={liveData.game}
              worldBaneKind={liveData.worldBaneKind}
            />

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
          </>
        )}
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