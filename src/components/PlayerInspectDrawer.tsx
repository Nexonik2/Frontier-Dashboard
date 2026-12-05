import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Shield,
  Swords,
  X,
} from 'lucide-react';
import {
  fetchPlayerHistory,
  fetchPlayerState,
  type LivePlayerState,
  type PlayerHistoryResult,
} from '../api/heraldClient';
import type {
  FrontierDashboardData,
  NormalizedArmy,
  NormalizedDeepSite,
  NormalizedRealm,
} from '../types/frontier';
import { formatPlayerIdentity, type PlayerProfileMap } from '../utils/identity';
import { AspectEmblem } from './common/AspectEmblem';
import { GameIcon, getUnitIconName } from './common/GameIcon';
import {
  ASPECT_META,
  formatFullTimestamp,
  formatNumber,
  formatRelativeTime,
  normalizeTroopCategory,
} from '../utils/parsers';

interface PlayerInspectDrawerProps {
  realm: NormalizedRealm | null;
  data: FrontierDashboardData;
  profiles: PlayerProfileMap;
  onClose: () => void;
}

type ActionCategory = 'BATTLE' | 'EXPLORE' | 'TROOPS' | 'REALM';

const ALL_CATEGORIES: ActionCategory[] = ['BATTLE', 'EXPLORE', 'TROOPS', 'REALM'];

function formatPluralUnit(category: string): string {
  const norm = normalizeTroopCategory(category);
  if (norm === 'Knight') return 'Knights';
  if (norm === 'Archer') return 'Archers';
  if (norm === 'Scout') return 'Scouts';
  return `${norm}s`;
}

function classifyAction(type: string): ActionCategory {
  if (type === 'BattleEvent') return 'BATTLE';
  if (type === 'SitePayout' || type === 'SiteUsed') {
    return 'EXPLORE';
  }
  if (
    type === 'ExplorerCreateStory' ||
    type === 'ExplorerAddStory' ||
    type === 'TroopsTransferred' ||
    type === 'GuardAddStory' ||
    type === 'StructureCapturedStory'
  ) {
    return 'TROOPS';
  }
  return 'REALM';
}

function getDeepBadgeLabel(army: NormalizedArmy): string | null {
  if (!army.inDeep) return null;
  return army.guardingSiteNumber !== null
    ? `Deep · Site #${army.guardingSiteNumber}`
    : 'The Deep (-3)';
}

export const PlayerInspectDrawer: React.FC<PlayerInspectDrawerProps> = ({
  realm,
  data,
  profiles,
  onClose,
}) => {
  const [playerState, setPlayerState] = useState<LivePlayerState | null>(null);
  const [historyResult, setHistoryResult] = useState<PlayerHistoryResult | null>(null);
  const [loadingState, setLoadingState] = useState(false);
  const [copiedWallet, setCopiedWallet] = useState(false);
  // Empty set = "All" categories active
  const [selectedCategories, setSelectedCategories] = useState<Set<ActionCategory>>(
    () => new Set()
  );

  const lookups = useMemo(() => {
    const realmLookup = new Map<string, NormalizedRealm>();
    for (const r of data.realms) realmLookup.set(r.entityId, r);

    const deepSiteLookup = new Map<string, NormalizedDeepSite>();
    for (const s of data.deepSites) deepSiteLookup.set(s.entityId, s);

    const armyLookup = new Map<string, { tier: string; category: string }>();
    for (const a of data.armies) {
      armyLookup.set(a.explorerId, { tier: a.tier, category: a.category });
    }

    return { realmLookup, deepSiteLookup, armyLookup };
  }, [data.realms, data.deepSites, data.armies]);

  const lookupsRef = useRef(lookups);
  lookupsRef.current = lookups;

  useEffect(() => {
    setCopiedWallet(false);
    setSelectedCategories(new Set());
  }, [realm?.entityId]);

  useEffect(() => {
    if (!realm) {
      setPlayerState(null);
      setHistoryResult(null);
      return;
    }

    let cancelled = false;
    setLoadingState(true);

    Promise.all([
      fetchPlayerState(realm.owner).catch(() => null),
      fetchPlayerHistory(data.game.game_id, realm.owner, lookupsRef.current).catch(() => null),
    ])
      .then(([stateRes, histRes]) => {
        if (!cancelled) {
          setPlayerState(stateRes);
          setHistoryResult(histRes);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingState(false);
      });

    return () => {
      cancelled = true;
    };
  }, [realm?.entityId, realm?.owner, data.game.game_id]);

  const fallbackEvents = useMemo(() => {
    if (!realm) return [];
    return data.recentEvents.filter(
      (e) => e.ownerWallet === realm.owner || e.realmEntityId === realm.entityId
    );
  }, [realm, data.recentEvents]);

  const allEvents = historyResult ? historyResult.events : fallbackEvents;

  const categoryCounts = useMemo(() => {
    const counts: Record<ActionCategory, number> = {
      BATTLE: 0,
      EXPLORE: 0,
      TROOPS: 0,
      REALM: 0,
    };
    for (const ev of allEvents) {
      counts[classifyAction(ev.type)] += 1;
    }
    return counts;
  }, [allEvents]);

  const filteredEvents = useMemo(() => {
    if (selectedCategories.size === 0) return allEvents;
    return allEvents.filter((ev) => selectedCategories.has(classifyAction(ev.type)));
  }, [allEvents, selectedCategories]);

  if (!realm) return null;

  const meta = ASPECT_META[realm.aspectId];
  const identity = formatPlayerIdentity(realm, profiles);
  const armies = data.armies.filter((a) => a.realmEntityId === realm.entityId);
  const totalDeployedTroops = armies.reduce((sum, a) => sum + a.troops, 0);

  const newestTs =
    historyResult?.newestTimestamp ?? allEvents[0]?.timestamp ?? realm.lastActiveAt;
  const oldestTs =
    historyResult?.oldestTimestamp ??
    allEvents[allEvents.length - 1]?.timestamp ??
    newestTs;

  // Release 38 Pass & Boost status (bulk Seal / QuestBoost merged with live playerState)
  const hasAncientSeal = realm.hasAncientSeal || Boolean(playerState?.ancient_seal);
  const hasWelcomePack = realm.hasQuestBoost;
  const hasFragmentBoost = hasAncientSeal || hasWelcomePack;

  // Release 38 Daily/Bane Quest rewards:
  // Base = 1,000 * 2^level (1,000 / 2,000 / 4,000 / 8,000) for both Labor & Essence.
  // Non-stacking highest bonus applies: Realm NFT = +25%; Wonder / Ancient Seal / Welcome Pack = +50%.
  const baseQuestReward = 1000 * Math.pow(2, realm.level);
  const hasFiftyPctBonus =
    realm.hasWonder || hasAncientSeal || hasWelcomePack;
  const hasRealmNftBonus =
    realm.realmId > 0 || (playerState?.held_realm_id ?? 0) > 0;
  const questMultiplier = hasFiftyPctBonus
    ? 1.5
    : hasRealmNftBonus
      ? 1.25
      : 1.0;

  const hasWorldBane = (data.worldBaneKind ?? 0) > 0;
  const hasTeamBane = (data.teamBaneAspects ?? []).includes(realm.aspectId);
  const isBaneQuest = hasWorldBane || hasTeamBane;

  const todayQuest = playerState?.today_quest ?? null;
  const questTarget =
    todayQuest && todayQuest.target > 0 ? todayQuest.target : null;
  const isQuestComplete =
    realm.questCompletedLevel > 0 ||
    realm.questLaborGranted > 0 ||
    realm.questEssenceGranted > 0 ||
    (questTarget !== null && todayQuest !== null && todayQuest.progress >= questTarget);

  const rawProgress = Math.max(realm.questProgress, todayQuest?.progress ?? 0);
  const questProgress =
    isQuestComplete && questTarget !== null
      ? Math.max(rawProgress, questTarget)
      : rawProgress;

  const computedReward = Math.round(baseQuestReward * questMultiplier);
  const questLaborReward =
    realm.questLaborGranted > 0
      ? realm.questLaborGranted
      : todayQuest
        ? Math.max(computedReward, todayQuest.labor)
        : computedReward;
  const questEssenceReward =
    realm.questEssenceGranted > 0
      ? realm.questEssenceGranted
      : questLaborReward;

  const questPct = isQuestComplete
    ? 100
    : questTarget !== null
      ? Math.min(99, Math.round((questProgress / questTarget) * 100))
      : questProgress > 0
        ? 35
        : 0;

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(realm.owner);
      setCopiedWallet(true);
      window.setTimeout(() => setCopiedWallet(false), 2000);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  const toggleCategory = (cat: ActionCategory) => {
    setSelectedCategories((prev) => {
      if (prev.size === 0) {
        return new Set([cat]);
      }
      const next = new Set(prev);
      if (next.has(cat)) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      if (next.size === 0 || next.size === ALL_CATEGORIES.length) {
        return new Set();
      }
      return next;
    });
  };

  const filterButtons: Array<{ key: ActionCategory; label: string }> = [
    { key: 'BATTLE', label: 'Battles' },
    { key: 'EXPLORE', label: 'Sites' },
    { key: 'TROOPS', label: 'Troops' },
    { key: 'REALM', label: 'Realm' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-xs">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-label="Close player inspector"
      />

      <aside className="relative z-10 w-full max-w-lg bg-slate-900 border-l border-slate-800 h-full overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-5 text-left shadow-2xl">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badgeBg} ${meta.badgeText} ${meta.border}`}
              >
                <AspectEmblem aspectId={realm.aspectId} size="xs" />
                <span>{meta.name}</span>
              </span>
              <span className="text-xs text-slate-300 font-medium">
                Realm #{realm.realmId} · {realm.tierName}
              </span>
              <span
                title="Season 1 Pass unlock granting +50% Daily Quest Labor & Essence, +20 Fragments per daily quest, and the S1 Realm skin"
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-help ${
                  hasAncientSeal
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-slate-950 text-slate-400 border-slate-800'
                }`}
              >
                {hasAncientSeal ? 'Ancient Seal' : 'No Ancient Seal'}
              </span>
              {hasWelcomePack && (
                <span
                  title="5-day Welcome Pack boost active (+50% Daily Quest Labor & Essence and +20 Fragments per daily quest)"
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium border bg-sky-500/15 text-sky-300 border-sky-500/40 cursor-help"
                >
                  Welcome Pack (+50%)
                </span>
              )}
            </div>

            <h2 className="font-display text-xl font-bold tracking-wide text-slate-100 mt-2">
              {identity.primaryName}
            </h2>

            <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
              <Clock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <span>Last active: {formatFullTimestamp(newestTs)}</span>
            </div>

            {/* Full Untruncated Wallet Address + Icon-Only Copy Button */}
            <div className="mt-2 flex items-start gap-2">
              <p className="text-[11px] font-mono text-slate-500 break-all leading-relaxed">
                {realm.owner}
              </p>
              <button
                type="button"
                onClick={handleCopyAddress}
                title={copiedWallet ? 'Copied!' : 'Copy wallet address'}
                aria-label="Copy wallet address"
                className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 shrink-0 transition cursor-pointer"
              >
                {copiedWallet ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Core Stats Grid */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-950/80 border border-slate-800 min-w-0">
            <div className="text-[10px] sm:text-[11px] text-slate-400 flex items-center gap-1 truncate">
              <Award className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-emerald-400 shrink-0" /> Glory
            </div>
            <div className="text-sm sm:text-base font-bold font-mono text-slate-100 mt-1 truncate">
              {formatNumber(realm.glory, 1)}
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-950/80 border border-slate-800 min-w-0">
            <div className="text-[10px] sm:text-[11px] text-slate-400 flex items-center gap-1 truncate">
              <Swords className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-sky-400 shrink-0" /> Armies
            </div>
            <div className="text-sm sm:text-base font-bold font-mono text-slate-100 mt-1 truncate">
              {armies.length} / {realm.maxArmies}
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-950/80 border border-slate-800 min-w-0">
            <div className="text-[10px] sm:text-[11px] text-slate-400 flex items-center gap-1 truncate">
              <Shield className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-400 shrink-0" /> Troops
            </div>
            <div className="text-sm sm:text-base font-bold font-mono text-slate-100 mt-1 truncate">
              {formatNumber(totalDeployedTroops)}
            </div>
          </div>
        </div>

        {/* Today's Quest Card (Bulk QuestProgress + LaborGrant + Live playerState) */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-slate-100 flex flex-wrap items-center gap-1.5">
                <span>{isBaneQuest ? 'Today’s Bane Quest' : 'Today’s Daily Quest'}</span>
                {isQuestComplete && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1 font-medium">
                    <CheckCircle2 className="h-3 w-3" /> Completed
                  </span>
                )}
                {loadingState && (
                  <span className="text-[11px] font-normal text-sky-400">Syncing…</span>
                )}
              </div>

              <span
                className={`font-mono font-bold shrink-0 ${
                  isQuestComplete ? 'text-emerald-300' : 'text-sky-300'
                }`}
              >
                {questTarget !== null
                  ? `${formatNumber(questProgress)} / ${formatNumber(questTarget)}`
                  : formatNumber(questProgress)}
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
              <div
                style={{ width: `${questPct}%` }}
                className={`h-full transition-all duration-500 ${
                  isQuestComplete
                    ? 'bg-emerald-400'
                    : questProgress > 0
                      ? 'bg-sky-400'
                      : 'bg-slate-700'
                }`}
              />
            </div>

            <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Reward:</span>
              <span className="inline-flex items-center gap-1 font-mono text-slate-200">
                <GameIcon name="labor" size="xs" />
                {formatNumber(questLaborReward)} Labor
              </span>
              <span className="text-slate-600">•</span>
              <span className="inline-flex items-center gap-1 font-mono text-slate-200">
                <GameIcon name="essence" size="xs" />
                {formatNumber(questEssenceReward)} Essence
              </span>
              {hasFragmentBoost && (
                <>
                  <span className="text-slate-600">•</span>
                  <span className="inline-flex items-center gap-1 font-mono text-slate-200">
                    <GameIcon name="fragment" size="xs" />
                    +20 Fragments
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Deployed Armies */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            Active Field Armies ({armies.length})
          </h3>
          {armies.length === 0 ? (
            <p className="text-xs text-slate-500 p-3 rounded-lg bg-slate-950/50 border border-slate-800/70">
              No armies currently deployed on the map.
            </p>
          ) : (
            <div className="space-y-2">
              {armies.map((army) => {
                const deepBadge = getDeepBadgeLabel(army);
                return (
                  <div
                    key={army.explorerId}
                    className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="font-semibold text-slate-100 inline-flex items-center gap-2">
                      <GameIcon name={getUnitIconName(army.category)} size="xs" />
                      <span>{formatPluralUnit(army.category)}</span>
                      <span className="font-mono font-normal text-slate-300">
                        ({formatNumber(army.troops)} troops)
                      </span>
                    </div>

                    {deepBadge && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded border bg-purple-500/15 text-purple-300 border-purple-500/30 shrink-0">
                        {deepBadge}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Onchain Actions with Multi-Select Togglable Filters & Time Window */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Recent Onchain Actions
              </h3>
              {oldestTs && newestTs && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Window: {formatRelativeTime(oldestTs)} – {formatRelativeTime(newestTs)}
                  {historyResult && historyResult.exploredTileCount > 0 && (
                    <> • ~{formatNumber(historyResult.exploredTileCount)} tiles explored</>
                  )}
                </p>
              )}
            </div>
          </div>

          {/* Multi-Select Filter Pills with Live Counts */}
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSelectedCategories(new Set())}
              className={`px-2.5 py-1 rounded-lg font-medium border transition cursor-pointer ${
                selectedCategories.size === 0
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              All ({allEvents.length})
            </button>

            {filterButtons.map((btn) => {
              const active = selectedCategories.has(btn.key);
              const count = categoryCounts[btn.key];
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => toggleCategory(btn.key)}
                  className={`px-2.5 py-1 rounded-lg font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {btn.label} ({count})
                </button>
              );
            })}
          </div>

          {filteredEvents.length === 0 ? (
            <p className="text-xs text-slate-500 p-3 rounded-lg bg-slate-950/50 border border-slate-800/70">
              No matching actions in the inspected window.
            </p>
          ) : (
            <div className="max-h-80 overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
              {filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-2.5 rounded-lg bg-slate-950/50 border border-slate-800/80 flex items-start justify-between gap-2 text-xs"
                >
                  <span className="text-slate-200 leading-snug">{ev.summary}</span>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0">
                    {formatRelativeTime(ev.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};