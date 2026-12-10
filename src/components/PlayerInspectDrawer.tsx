import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import {
  fetchPlayerHistory,
  fetchPlayerState,
  fetchRealmEconomy,
  type LivePlayerState,
  type PlayerHistoryResult,
  type RealmEconomySnapshot,
} from '../api/heraldClient';
import type {
  FrontierDashboardData,
  NormalizedArmy,
  NormalizedDeepSite,
  NormalizedRealm,
} from '../types/frontier';
import { formatPlayerIdentity, type PlayerProfileMap } from '../utils/identity';
import { AspectEmblem } from './common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from './common/AspectGlow';
import { GameIcon, getUnitIconName, type GameIconName } from './common/GameIcon';
import {
  BoostPill,
  formatArmyBoostBadges,
  getGloryTextClass,
  OathPill,
} from './common/OathBadges';
import {
  ASPECT_META,
  calcDeepSurvival,
  formatDeepDrainRate,
  formatDeepSurvivalDuration,
  formatDeepSurvivalTooltip,
  formatFullTimestamp,
  formatNumber,
  formatRelativeTime,
  getDeepSurvivalColorClass,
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

function formatCompactWallet(addr: string): string {
  if (!addr || addr.length <= 22) return addr || '0x0';
  return `${addr.slice(0, 10)}…${addr.slice(-8)}`;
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

function getDeepAssignmentBadge(
  army: NormalizedArmy,
  siteByNumber: Map<number, NormalizedDeepSite>
): { icon?: GameIconName; label: string; pillClass: string } | null {
  if (!army.inDeep) return null;

  const site =
    army.guardingSiteNumber !== null
      ? siteByNumber.get(army.guardingSiteNumber)
      : undefined;

  if (!site) {
    return {
      label:
        army.guardingSiteNumber !== null
          ? `Deep · #${army.guardingSiteNumber}`
          : 'The Deep',
      pillClass: 'bg-slate-800/80 text-slate-300 border-slate-700/80',
    };
  }

  if (site.isHeart) {
    return {
      icon: 'heart',
      label: `#${site.siteNumber} Heart`,
      pillClass: 'bg-[#F5C43D]/12 text-[#F5C43D] border-[#F5C43D]/35',
    };
  }
  if (site.kindCode === 1) {
    return {
      icon: 'core',
      label: `#${site.siteNumber} Core`,
      pillClass: 'bg-[#A864F5]/12 text-[#d0a8ff] border-[#A864F5]/35',
    };
  }
  if (site.kindCode === 2) {
    return {
      icon: 'mine',
      label: `#${site.siteNumber} Mine`,
      pillClass: 'bg-orange-900/25 text-[#e69a5c] border-orange-700/45',
    };
  }
  if (site.kindCode === 3) {
    return {
      icon: 'altar',
      label: `#${site.siteNumber} Altar`,
      pillClass: 'bg-[#E53E3E]/12 text-[#f29999] border-[#E53E3E]/35',
    };
  }
  return {
    icon: 'archive',
    label: `#${site.siteNumber} Archive`,
    pillClass: 'bg-[#F3D08A]/10 text-[#F3D08A] border-[#F3D08A]/30',
  };
}

export const PlayerInspectDrawer: React.FC<PlayerInspectDrawerProps> = ({
  realm,
  data,
  profiles,
  onClose,
}) => {
  const [playerState, setPlayerState] = useState<LivePlayerState | null>(null);
  const [historyResult, setHistoryResult] = useState<PlayerHistoryResult | null>(null);
  const [economy, setEconomy] = useState<RealmEconomySnapshot | null>(null);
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
    const deepSiteByNumber = new Map<number, NormalizedDeepSite>();
    for (const s of data.deepSites) {
      deepSiteLookup.set(s.entityId, s);
      deepSiteByNumber.set(s.siteNumber, s);
    }

    const armyLookup = new Map<string, { tier: string; category: string }>();
    for (const a of data.armies) {
      armyLookup.set(a.explorerId, { tier: a.tier, category: a.category });
    }

    return { realmLookup, deepSiteLookup, deepSiteByNumber, armyLookup };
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
      setEconomy(null);
      return;
    }

    let cancelled = false;
    setLoadingState(true);

    Promise.all([
      fetchPlayerState(realm.owner).catch(() => null),
      fetchPlayerHistory(data.game.game_id, realm.owner, lookupsRef.current).catch(() => null),
      fetchRealmEconomy(data.game.game_id, realm.entityId).catch(() => null),
    ])
      .then(([stateRes, histRes, econRes]) => {
        if (!cancelled) {
          setPlayerState(stateRes);
          setHistoryResult(histRes);
          setEconomy(econRes);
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
  const armies = [...data.armies]
    .filter((a) => a.realmEntityId === realm.entityId)
    .sort((a, b) => b.troops - a.troops);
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

  const resourceRows = economy
    ? [
      { label: 'Labor', icon: 'labor' as GameIconName, metric: economy.labor, hasProduction: true },
      { label: 'Wheat', icon: 'wheat' as GameIconName, metric: economy.wheat, hasProduction: true },
      { label: 'Essence', icon: 'essence' as GameIconName, metric: economy.essence, hasProduction: false },
    ]
    : [];

  const unitEconomyRows = economy
    ? [
      { label: 'Knights', icon: 'knight' as GameIconName, metric: economy.knights },
      { label: 'Archers', icon: 'archer' as GameIconName, metric: economy.archers },
      { label: 'Scouts', icon: 'scout' as GameIconName, metric: economy.scouts },
    ].filter((row) => row.metric.stored > 0 || row.metric.ratePerHour > 0)
    : [];

  const research = economy?.research ?? null;
  const researchTechRows = research
    ? [
        {
          label: 'Farm',
          rank: research.farm,
          max: 5,
          detail: `${100 + research.farm * 50}% Wheat output`,
        },
        {
          label: 'Supply Yard',
          rank: research.supplyYard,
          max: 5,
          detail: `${180 + research.supplyYard * 30} max stamina`,
        },
        {
          label: 'Workshop',
          rank: research.workshop,
          max: 5,
          detail: `${100 + research.workshop * 50}% Labor output`,
        },
        {
          label: 'Barracks',
          rank: research.barracks,
          max: 3,
          detail: `${2 + research.barracks} Knight Oath slots`,
        },
        {
          label: 'Conscription',
          rank: research.conscription,
          max: 5,
          detail: `${120 + research.conscription * 60} troops/hr per building`,
        },
        {
          label: 'Range',
          rank: research.range,
          max: 3,
          detail: `${2 + research.range} Archer Oath slots`,
        },
        {
          label: 'Rations',
          rank: research.rations,
          max: 5,
          detail: `${(2 - research.rations * 0.2).toFixed(1)} wheat per troop`,
        },
        {
          label: "Scouts' Lodge",
          rank: research.scoutsLodge,
          max: 3,
          detail: `${2 + research.scoutsLodge} Scout Oath slots`,
        },
      ]
    : [];

  const totalResearchRanks = research
    ? research.farm +
      research.workshop +
      research.conscription +
      research.rations +
      research.supplyYard +
      research.barracks +
      research.scoutsLodge +
      research.range +
      research.deepPath
    : 0;
  const MAX_TOTAL_RESEARCH = 37;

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

      <aside
        style={getAspectTopBorderStyle(realm.aspectId)}
        className="relative z-10 w-full max-w-lg bg-slate-900 border-l border-t border-slate-800 h-full overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4 text-left shadow-2xl"
      >
        <AspectTopGlow aspectId={realm.aspectId} heightClass="h-20" />

        {/* Top Header */}
        <div className="relative flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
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
              {hasAncientSeal && (
                <span
                  title="Season 1 Pass unlock granting +50% Daily Quest Labor & Essence, +20 Fragments per daily quest, and the S1 Realm skin"
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium border bg-[#c9a86a]/15 text-[#F3D08A] border-[#c9a86a]/40 cursor-help"
                >
                  Ancient Seal
                </span>
              )}
              {hasWelcomePack && (
                <span
                  title="5-day Welcome Pack boost active (+50% Daily Quest Labor & Essence and +20 Fragments per daily quest)"
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium border bg-[#5d8aa8]/15 text-[#86b1cf] border-[#5d8aa8]/40 cursor-help"
                >
                  Welcome Pack
                </span>
              )}
            </div>

            <h2 className="font-display text-xl font-bold tracking-wide text-slate-100 mt-2 truncate">
              {identity.primaryName}
            </h2>

            <div className="text-xs text-slate-400 mt-1">
              Last active: <span className="text-slate-300">{formatFullTimestamp(newestTs)}</span>
            </div>

            {/* Compact Single-Line Wallet + Copy Button */}
            <div className="mt-1.5 inline-flex items-center gap-1.5 max-w-full">
              <span
                title={realm.owner}
                className="text-[11px] font-mono text-slate-500 truncate"
              >
                {formatCompactWallet(realm.owner)}
              </span>
              <button
                type="button"
                onClick={handleCopyAddress}
                title={copiedWallet ? 'Copied!' : 'Copy full wallet address'}
                aria-label="Copy wallet address"
                className="p-1 rounded-md bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 shrink-0 transition cursor-pointer"
              >
                {copiedWallet ? (
                  <Check className="h-3 w-3 text-[#90bd98]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 cursor-pointer shrink-0 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Core Stats Grid (Top-Aligned Baseline, Glory Emphasized) */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          <div
            className={`p-2.5 sm:p-3 rounded-xl border min-w-0 ${
              realm.glory >= 100
                ? 'bg-[#6e9e77]/[0.07] border-[#6e9e77]/45'
                : 'bg-slate-950/80 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`text-[10px] font-semibold uppercase tracking-wider truncate ${
                  realm.glory >= 100 ? 'text-[#90bd98]' : 'text-slate-400'
                }`}
              >
                Glory
              </span>
              {realm.glory >= 100 && (
                <span className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#6e9e77]/15 text-[#90bd98] shrink-0">
                  Eligible
                </span>
              )}
            </div>
            <div
              className={`text-base sm:text-lg font-mono mt-1 truncate ${getGloryTextClass(realm.glory)}`}
            >
              {formatNumber(realm.glory, 1)}
            </div>
            {realm.glory < 100 && (
              <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
                Needs {formatNumber(Math.max(0, 100 - realm.glory), 0)} more
              </div>
            )}
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-950/80 border border-slate-800 min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate">
              Armies
            </div>
            <div className="text-base sm:text-lg font-bold font-mono text-slate-100 mt-1 truncate">
              {armies.length}{' '}
              <span className="text-xs font-normal text-slate-500">/ {realm.maxArmies}</span>
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-950/80 border border-slate-800 min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate">
              Deployed
            </div>
            <div className="text-base sm:text-lg font-bold font-mono text-slate-100 mt-1 truncate">
              {formatNumber(totalDeployedTroops)}
            </div>
          </div>
        </div>

        {/* Today's Quest Card */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-slate-100 flex flex-wrap items-center gap-2">
                <span>{isBaneQuest ? 'Today’s Bane Quest' : 'Today’s Daily Quest'}</span>
                {isQuestComplete && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#6e9e77]/15 text-[#90bd98] border border-[#6e9e77]/35 font-medium">
                    Completed
                  </span>
                )}
                {loadingState && (
                  <span className="text-[11px] font-normal text-slate-400">Syncing…</span>
                )}
              </div>

              <span
                className={`font-mono font-bold shrink-0 ${isQuestComplete ? 'text-[#90bd98]' : 'text-[#86b1cf]'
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
                className={`h-full transition-all duration-500 ${isQuestComplete
                    ? 'bg-[#6e9e77]'
                    : questProgress > 0
                      ? 'bg-[#5d8aa8]'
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
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1 font-mono text-slate-200">
                <GameIcon name="essence" size="xs" />
                {formatNumber(questEssenceReward)} Essence
              </span>
              {hasFragmentBoost && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1 font-mono text-slate-200">
                    <GameIcon name="fragment" size="xs" />
                    +20 Fragments
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Realm Storage & Hourly Production */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-800/80 pb-2">
            <span>Realm Economy</span>
            <span className="text-right w-16">Storage</span>
            <span className="text-right w-24">Production</span>
          </div>

          {!economy ? (
            <div className="text-xs text-slate-500 py-2">
              {loadingState ? 'Loading Realm storage & production…' : 'Economy telemetry unavailable.'}
            </div>
          ) : (
            <div className="space-y-1">
              {resourceRows.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 py-1 text-xs"
                >
                  <span className="inline-flex items-center gap-2 text-slate-200 font-medium min-w-0">
                    <GameIcon name={row.icon} size="xs" />
                    <span className="truncate">{row.label}</span>
                  </span>
                  <span className="font-mono text-slate-100 text-right w-16">
                    {formatNumber(Math.round(row.metric.stored))}
                  </span>
                  <span className="font-mono text-right w-24">
                    {row.hasProduction && row.metric.ratePerHour > 0 ? (
                      <>
                        <span className="text-[#F3D08A]">
                          +{formatNumber(row.metric.ratePerHour)}/h
                        </span>
                        {row.metric.buildingCount > 0 && (
                          <span className="text-[10px] text-slate-500 ml-1">
                            ×{row.metric.buildingCount}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </span>
                </div>
              ))}

              {unitEconomyRows.length > 0 && (
                <div className="pt-1.5 mt-1.5 border-t border-slate-800/80 space-y-1">
                  {unitEconomyRows.map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 py-1 text-xs"
                    >
                      <span className="inline-flex items-center gap-2 text-slate-200 font-medium min-w-0">
                        <GameIcon name={row.icon} size="xs" />
                        <span className="truncate">{row.label}</span>
                      </span>
                      <span className="font-mono text-slate-100 text-right w-16">
                        {formatNumber(Math.round(row.metric.stored))}
                      </span>
                      <span className="font-mono text-right w-24">
                        {row.metric.ratePerHour > 0 ? (
                          <>
                            <span className="text-[#86b1cf]">
                              +{formatNumber(row.metric.ratePerHour)}/h
                            </span>
                            {row.metric.buildingCount > 0 && (
                              <span className="text-[10px] text-slate-500 ml-1">
                                ×{row.metric.buildingCount}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Realm Research */}
        {research && (
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Research
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                <strong className="text-slate-200">{totalResearchRanks}</strong> /{' '}
                {MAX_TOTAL_RESEARCH}
              </span>
            </div>

            {/* Castle: The Deep Path (Well -> Shrine -> Spire) */}
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              {[
                { step: 1, label: 'Well Lore', desc: '+40% max stamina at Wells' },
                { step: 2, label: 'Shrine Lore', desc: 'Unlocks Oaths on map' },
                { step: 3, label: 'Spire Lore', desc: 'Opens The Deep via map Spires' },
              ].map((lore) => {
                const unlocked = research.deepPath >= lore.step;
                return (
                  <div
                    key={lore.label}
                    title={`${lore.label}: ${lore.desc}`}
                    className={`px-2 py-1 rounded-lg border text-center font-medium truncate cursor-help inline-flex items-center justify-center gap-1.5 ${
                      unlocked
                        ? 'bg-slate-900/90 border-slate-700/80 text-slate-200'
                        : 'bg-slate-950/60 border-slate-800/70 text-slate-600'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                        unlocked ? 'bg-[#6e9e77]' : 'bg-slate-800'
                      }`}
                    />
                    <span className="truncate">{lore.label}</span>
                  </div>
                );
              })}
            </div>

            {/* Economy & Army Techs (2-Column Muted Pip Grid) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-0.5">
              {researchTechRows.map((tech) => (
                <div
                  key={tech.label}
                  title={`${tech.label} (${tech.rank}/${tech.max}): ${tech.detail}`}
                  className="flex items-center justify-between gap-2 py-0.5 text-[11px] cursor-help"
                >
                  <span
                    className={`truncate ${
                      tech.rank > 0 ? 'text-slate-300 font-medium' : 'text-slate-500'
                    }`}
                  >
                    {tech.label}
                  </span>
                  <div className="inline-flex items-center gap-1.5 shrink-0">
                    <div className="inline-flex items-center gap-0.5">
                      {Array.from({ length: tech.max }, (_, idx) => (
                        <span
                          key={idx}
                          className={`h-1.5 w-2 rounded-xs ${
                            idx < tech.rank
                              ? tech.rank === tech.max
                                ? 'bg-[#6e9e77]'
                                : 'bg-[#5d8aa8]/85'
                              : 'bg-slate-800/90'
                          }`}
                        />
                      ))}
                    </div>
                    <span
                      className={`font-mono text-[10px] w-6 text-right ${
                        tech.rank === tech.max
                          ? 'text-[#90bd98] font-semibold'
                          : tech.rank > 0
                            ? 'text-slate-300'
                            : 'text-slate-600'
                      }`}
                    >
                      {tech.rank}/{tech.max}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Field Armies */}
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Active Field Armies ({armies.length})
          </h3>
          {armies.length === 0 ? (
            <p className="text-xs text-slate-500 p-3 rounded-lg bg-slate-950/50 border border-slate-800/70">
              No armies currently deployed on the map.
            </p>
          ) : (
            <div className="space-y-1.5">
              {armies.map((army) => {
                const deepBadge = getDeepAssignmentBadge(army, lookups.deepSiteByNumber);
                const boosts = formatArmyBoostBadges(army);
                const hasTags = army.oaths.length > 0 || boosts.length > 0;
                const survival = army.inDeep ? calcDeepSurvival(army) : null;
                return (
                  <div
                    key={army.explorerId}
                    className="px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-800 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100 inline-flex items-center gap-1.5 min-w-0">
                        <GameIcon name={getUnitIconName(army.category)} size="xs" />
                        <span>{formatPluralUnit(army.category)}</span>
                      </span>

                      <div className="inline-flex items-center gap-2 shrink-0">
                        {deepBadge && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border font-medium ${deepBadge.pillClass}`}
                          >
                            {deepBadge.icon && <GameIcon name={deepBadge.icon} size="xs" />}
                            <span>{deepBadge.label}</span>
                          </span>
                        )}
                        <span className="font-mono font-bold text-slate-100">
                          {formatNumber(army.troops)}
                        </span>
                      </div>
                    </div>

                    {hasTags && (
                      <div className="flex flex-wrap items-center gap-1">
                        {army.oaths.map((oath) => (
                          <OathPill key={oath.bit} oath={oath} />
                        ))}
                        {boosts.map((b) => (
                          <BoostPill key={b} label={b} />
                        ))}
                      </div>
                    )}

                    {survival && (
                      <div
                        title={formatDeepSurvivalTooltip(survival)}
                        className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800/60 cursor-help"
                      >
                        <span>
                          Deep survival:{' '}
                          <strong
                            className={`font-mono ${getDeepSurvivalColorClass(survival)}`}
                          >
                            ~{formatDeepSurvivalDuration(survival.totalSeconds)}
                          </strong>
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          -{formatDeepDrainRate(survival)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Onchain Actions with Multi-Select Togglable Filters & Time Window */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Recent Onchain Actions
            </h3>
            {oldestTs && newestTs && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                Window: {formatRelativeTime(oldestTs)} – {formatRelativeTime(newestTs)}
                {historyResult && historyResult.exploredTileCount > 0 && (
                  <> · ~{formatNumber(historyResult.exploredTileCount)} tiles explored</>
                )}
              </p>
            )}
          </div>

          {/* Multi-Select Filter Pills with Live Counts */}
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSelectedCategories(new Set())}
              className={`px-2.5 py-1 rounded-lg font-medium border transition cursor-pointer ${selectedCategories.size === 0
                  ? 'bg-white/[0.08] text-slate-100 border-white/25'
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
                  className={`px-2.5 py-1 rounded-lg font-medium border transition cursor-pointer ${active
                      ? 'bg-white/[0.08] text-slate-100 border-white/25'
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
