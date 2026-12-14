import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Crown, X } from 'lucide-react';
import type {
  RecapAspectSummary,
  RecapAwardEntry,
  RecapAwardKey,
  RecapBiggestBattle,
  RecapPlayerRow,
} from '../../types/recap';
import { canonicalAddress, type PlayerProfileMap } from '../../utils/identity';
import { ASPECT_META, formatFullTimestamp, formatNumber } from '../../utils/parsers';
import { AspectEmblem } from '../common/AspectEmblem';
import { AspectTopGlow, getAspectTopBorderStyle } from '../common/AspectGlow';
import { GameIcon, type GameIconName } from '../common/GameIcon';

interface RecapPlayerDrawerProps {
  player: RecapPlayerRow | null;
  allPlayers: RecapPlayerRow[];
  aspects?: RecapAspectSummary[];
  awards: Record<RecapAwardKey, RecapAwardEntry[]>;
  biggestBattles: RecapBiggestBattle[];
  seasonStartAt: number;
  profiles: PlayerProfileMap;
  onClose: () => void;
  onSelectWallet?: (wallet: string) => void;
}

const TIER_NAMES = ['Settlement', 'City', 'Kingdom', 'Empire'] as const;

const AWARD_LABELS: Record<RecapAwardKey, { title: string; icon: GameIconName }> = {
  deepWarlord: { title: 'Deep Warlord', icon: 'melee' },
  beastSlayer: { title: 'Beast Slayer', icon: 'beast' },
  deepSentinel: { title: 'Deep Sentinel', icon: 'oath-protection' },
  bloodiestCommander: { title: 'Bloodiest Commander', icon: 'skull' },
  grandExplorer: { title: 'Grand Explorer', icon: 'oath-fox' },
  relicHunter: { title: 'Relic Hunter', icon: 'blade' },
  shrineSeeker: { title: 'Well & Shrine Seeker', icon: 'essence' },
  gloryLegend: { title: 'Glory Legend', icon: 'heart' },
  masterArchitect: { title: 'Master Architect', icon: 'mine' },
  grandScholar: { title: 'First to Max Research', icon: 'oath-enlightenment' },
  fragmentTycoon: { title: 'Fragment Tycoon', icon: 'fragment' },
  speedrunner: { title: 'First to Empire', icon: 'archive' },
};

function formatCompactWallet(addr: string): string {
  if (!addr || addr.length <= 22) return addr || '0x0';
  return `${addr.slice(0, 10)}…${addr.slice(-8)}`;
}

function formatElapsedDuration(ts: number, startAt: number): string {
  const diff = Math.max(0, ts - startAt);
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  if (days > 0) return `${days}d ${hours}h`;
  const mins = Math.floor((diff % 3600) / 60);
  return `${hours}h ${mins}m`;
}

function formatDateTime(ts: number): string {
  const d = new Date(ts * 1000);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export const RecapPlayerDrawer: React.FC<RecapPlayerDrawerProps> = ({
  player,
  allPlayers,
  aspects,
  awards,
  biggestBattles,
  seasonStartAt,
  profiles,
  onClose,
  onSelectWallet,
}) => {
  const [copiedEntityId, setCopiedEntityId] = useState<string | null>(null);
  const copiedWallet = Boolean(player && copiedEntityId === player.entityId);

  useEffect(() => {
    if (!player) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [player, onClose]);

  const { overallRank, categoryRanks, playerAccolades, playerClashes } = useMemo(() => {
    if (!player) {
      return {
        overallRank: null as number | null,
        categoryRanks: {} as Record<string, number | null>,
        playerAccolades: [] as Array<{
          key: RecapAwardKey;
          title: string;
          icon: GameIconName;
          rank: number;
          secondary: string;
        }>,
        playerClashes: [] as RecapBiggestBattle[],
      };
    }

    const canon = canonicalAddress(player.wallet);

    const rankByDesc = (
      getVal: (p: RecapPlayerRow) => number,
      isEligible: (p: RecapPlayerRow) => boolean = (p) => getVal(p) > 0
    ): number | null => {
      if (!isEligible(player)) return null;
      const myVal = getVal(player);
      let better = 0;
      for (const other of allPlayers) {
        if (!isEligible(other)) continue;
        const ov = getVal(other);
        if (ov > myVal || (ov === myVal && other.glory > player.glory)) {
          better += 1;
        }
      }
      return better + 1;
    };

    const rankByAsc = (
      getVal: (p: RecapPlayerRow) => number | null | undefined
    ): number | null => {
      const myVal = getVal(player);
      if (myVal == null) return null;
      let better = 0;
      for (const other of allPlayers) {
        const ov = getVal(other);
        if (ov == null) continue;
        if (ov < myVal || (ov === myVal && other.glory > player.glory)) {
          better += 1;
        }
      }
      return better + 1;
    };

    const sortedByGlory = [...allPlayers].sort(
      (a, b) => b.glory - a.glory || b.fragments - a.fragments || a.realmId - b.realmId
    );
    const idx = sortedByGlory.findIndex((p) => p.entityId === player.entityId);

    const ranks: Record<string, number | null> = {
      glory: idx >= 0 ? idx + 1 : null,
      heightAdded: rankByDesc((p) => p.heightAdded ?? 0),
      lordsPrize: rankByDesc((p) => p.lordsPrize ?? 0),
      fragments: rankByDesc((p) => p.fragments),
      explores: rankByDesc((p) => p.explores),
      troopsRecruited: rankByDesc((p) => p.troopsRecruited),
      pvpKilled: rankByDesc((p) => p.pvpKilled),
      pveKilled: rankByDesc((p) => p.pveKilled),
      troopsLost: rankByDesc((p) => p.troopsLost),
      deepGuardTroops: rankByDesc((p) => p.deepGuardTroops),
      sitePayouts: rankByDesc((p) => p.sitePayouts),
      relicsCollected: rankByDesc((p) => p.relicsCollected),
      sitesUsed: rankByDesc((p) => p.sitesUsed),
      buildingsCount: rankByDesc((p) => p.buildingsCount),
      questsCompleted: rankByDesc((p) => p.questsCompleted),
      research:
        player.maxResearchAt != null
          ? rankByAsc((p) => p.maxResearchAt)
          : rankByDesc((p) => p.researchRanks),
      empire: rankByAsc((p) => p.empireAt),
    };

    const accolades: Array<{
      key: RecapAwardKey;
      title: string;
      icon: GameIconName;
      rank: number;
      secondary: string;
    }> = [];
    for (const [key, entries] of Object.entries(awards) as Array<
      [RecapAwardKey, RecapAwardEntry[]]
    >) {
      const hitIdx = entries.findIndex(
        (e) => canonicalAddress(e.wallet) === canon || (e.realmId > 0 && e.realmId === player.realmId)
      );
      if (hitIdx >= 0 && hitIdx < 5) {
        const meta = AWARD_LABELS[key];
        accolades.push({
          key,
          title: meta.title,
          icon: meta.icon,
          rank: hitIdx + 1,
          secondary: entries[hitIdx].secondary,
        });
      }
    }
    accolades.sort((a, b) => a.rank - b.rank);

    const clashes = biggestBattles.filter(
      (b) =>
        canonicalAddress(b.attWallet) === canon ||
        (b.isPvp && canonicalAddress(b.dfnWallet) === canon)
    );

    return {
      overallRank: idx >= 0 ? idx + 1 : null,
      categoryRanks: ranks,
      playerAccolades: accolades,
      playerClashes: clashes,
    };
  }, [player, allPlayers, awards, biggestBattles]);

  if (!player) return null;

  const meta = ASPECT_META[player.aspectId];
  const prof = profiles[canonicalAddress(player.wallet)];
  const primaryName = prof?.name ?? `Realm #${player.realmId}`;
  const tierName = TIER_NAMES[player.level] ?? 'Settlement';

  const handleCopyAddress = () => {
    const entityId = player.entityId;
    navigator.clipboard?.writeText(player.wallet);
    setCopiedEntityId(entityId);
    window.setTimeout(() => {
      setCopiedEntityId((curr) => (curr === entityId ? null : curr));
    }, 1800);
  };

  const resolveName = (wallet: string, realmId: number) => {
    const p = profiles[canonicalAddress(wallet)];
    return p?.name ?? (realmId ? `Realm #${realmId}` : 'Unknown');
  };

  const pvpWinRate =
    player.pvpBattles > 0 ? Math.round((player.pvpWins / player.pvpBattles) * 100) : 0;
  const pveWinRate =
    player.pveBattles > 0 ? Math.round((player.pveWins / player.pveBattles) * 100) : 0;
  const totalSlain = player.pvpKilled + player.pveKilled;
  const kdRatio =
    player.troopsLost > 0 ? (totalSlain / player.troopsLost).toFixed(2) : totalSlain > 0 ? '∞' : '0.00';
  const researchPct = Math.min(100, Math.round((player.researchRanks / 37) * 100));

  const milestones: Array<{ label: string; value: string; accent?: boolean }> = [];
  if (player.createdAt > 0) {
    milestones.push({
      label: 'Settled',
      value: `${formatElapsedDuration(player.createdAt, seasonStartAt)} in`,
    });
  }
  if (player.cityAt) {
    milestones.push({
      label: 'City',
      value: `${formatElapsedDuration(player.cityAt, seasonStartAt)} in`,
    });
  }
  if (player.kingdomAt) {
    milestones.push({
      label: 'Kingdom',
      value: `${formatElapsedDuration(player.kingdomAt, seasonStartAt)} in`,
    });
  }
  if (player.empireAt) {
    milestones.push({
      label: categoryRanks.empire ? `Empire (#${categoryRanks.empire})` : 'Empire',
      value: `${formatElapsedDuration(player.empireAt, seasonStartAt)} in`,
      accent: true,
    });
  }
  if (player.maxResearchAt) {
    milestones.push({
      label: 'Max Research (37/37)',
      value: `${formatElapsedDuration(player.maxResearchAt, seasonStartAt)} in`,
      accent: true,
    });
  }

  const renderRankBadge = (rank: number | null | undefined) => {
    if (!rank) return null;
    const isTopTen = rank <= 10;
    return (
      <span
        className={`px-1.5 py-0.2 rounded text-[9.5px] font-mono border shrink-0 ${
          isTopTen
            ? 'bg-[#c9a86a]/15 border-[#c9a86a]/45 text-[#F3D08A] font-semibold'
            : 'bg-slate-900/90 border-slate-800 text-slate-400'
        }`}
      >
        #{rank}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-xs">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-label="Close Season 1 player stats"
      />

      <aside
        style={getAspectTopBorderStyle(player.aspectId)}
        className="relative z-10 w-full max-w-lg bg-slate-900 border-l border-t border-slate-800 h-full overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4 text-left shadow-2xl"
      >
        <AspectTopGlow aspectId={player.aspectId} heightClass="h-20" />

        {/* Header */}
        <div className="relative flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badgeBg} ${meta.badgeText} ${meta.border}`}
              >
                <AspectEmblem aspectId={player.aspectId} size="xs" />
                <span>{meta.name}</span>
              </span>
              <span className="text-xs text-slate-300 font-medium">
                Realm #{player.realmId} · {tierName}
              </span>
              {player.hasSeal && (
                <span
                  title="Held Season 1 Ancient Seal"
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium border bg-[#c9a86a]/15 text-[#F3D08A] border-[#c9a86a]/40"
                >
                  Ancient Seal
                </span>
              )}
              {player.hasWonder && (
                <span
                  title="Settled on a Wonder Realm"
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium border bg-purple-500/15 text-purple-300 border-purple-500/35"
                >
                  Wonder
                </span>
              )}
            </div>

            <h2 className="font-display text-xl font-bold tracking-wide text-slate-100 mt-2 truncate">
              {primaryName}
            </h2>

            <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                Season 1 Final Archive
                {overallRank ? ` · Server #${overallRank} of ${formatNumber(allPlayers.length)}` : ''}
              </span>
              {player.createdAt > 0 && (
                <span className="text-slate-500">
                  · Settled {formatFullTimestamp(player.createdAt)}
                </span>
              )}
            </div>

            <div className="mt-1.5 inline-flex items-center gap-1.5 max-w-full">
              <span
                title={player.wallet}
                className="text-[11px] font-mono text-slate-500 truncate"
              >
                {formatCompactWallet(player.wallet)}
              </span>
              <button
                type="button"
                onClick={handleCopyAddress}
                title={copiedWallet ? 'Copied!' : 'Copy full wallet address'}
                className="p-1 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-200 transition cursor-pointer shrink-0"
              >
                {copiedWallet ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Hall of Fame Top-5 Accolades */}
        {playerAccolades.length > 0 && (
          <div className="rounded-xl bg-slate-950/70 border border-[#c9a86a]/30 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#F3D08A]">
              <Crown className="h-3.5 w-3.5" />
              <span>Season 1 Hall of Fame Accolades</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {playerAccolades.map((acc) => (
                <span
                  key={acc.key}
                  title={acc.secondary}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                    acc.rank === 1
                      ? 'bg-[#c9a86a]/15 border-[#c9a86a]/50 text-[#F3D08A]'
                      : 'bg-slate-900 border-slate-700/80 text-slate-200'
                  }`}
                >
                  <GameIcon name={acc.icon} size="xs" />
                  <span className="font-mono font-bold">#{acc.rank}</span>
                  <span>{acc.title}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Headline KPI Strip (6 cards: Glory, Height Added, LORDS Prize, Fragments, Reveals, Deployed) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="px-3 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
              <span>Season Glory</span>
              {renderRankBadge(categoryRanks.glory)}
            </div>
            <div className="font-mono text-base font-bold text-[#F3D08A] mt-0.5">
              {formatNumber(Math.round(player.glory))}
            </div>
            <div className="text-[10px] font-mono text-slate-500">
              {player.aspectRank ? `#${player.aspectRank} in ${meta.name}` : meta.name}
            </div>
          </div>

          <div className="px-3 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
              <span>Height Added</span>
              {renderRankBadge(categoryRanks.heightAdded)}
            </div>
            <div className="font-mono text-base font-bold text-slate-100 mt-0.5">
              {formatNumber(Math.round(player.heightAdded ?? 0))}
            </div>
            <div className="text-[10px] font-mono text-slate-500">
              {(() => {
                const aspHeight = aspects?.find((a) => a.aspectId === player.aspectId)?.height ?? 0;
                const h = player.heightAdded ?? 0;
                if (aspHeight > 0 && h > 0) {
                  return `${((h / aspHeight) * 100).toFixed(1)}% of ${meta.name}`;
                }
                return 'Hyperstructure built';
              })()}
            </div>
          </div>

          <div className="px-3 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
              <span>LORDS Prize</span>
              {renderRankBadge(categoryRanks.lordsPrize)}
            </div>
            <div className="font-mono text-base font-bold text-[#F5C43D] mt-0.5">
              {formatNumber(player.lordsPrize ?? 0)} LORDS
            </div>
            <div className="text-[10px] font-mono text-slate-500">
              Season 1 pool share
            </div>
          </div>

          <div className="px-3 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
              <span>Fragments</span>
              {renderRankBadge(categoryRanks.fragments)}
            </div>
            <div className="font-mono text-base font-bold text-cyan-300 mt-0.5">
              {formatNumber(player.fragments)}
            </div>
            <div className="text-[10px] font-mono text-slate-500">
              Total earned
            </div>
          </div>

          <div className="px-3 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
              <span>Tiles Revealed</span>
              {renderRankBadge(categoryRanks.explores)}
            </div>
            <div className="font-mono text-base font-bold text-sky-300 mt-0.5">
              {formatNumber(player.explores)}
            </div>
            <div className="text-[10px] font-mono text-slate-500">
              Season 1 total
            </div>
          </div>

          <div className="px-3 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
              <span>Deployed</span>
              {renderRankBadge(categoryRanks.troopsRecruited)}
            </div>
            <div className="font-mono text-base font-bold text-emerald-300 mt-0.5">
              {formatNumber(player.troopsRecruited)}
            </div>
            <div className="text-[10px] font-mono text-slate-500">
              {formatNumber(player.deepGuardTroops)} Deep Guard
            </div>
          </div>
        </div>

        {/* Warfare & Deep Combat */}
        <section className="rounded-xl bg-slate-950/65 border border-slate-800 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
              Warfare & Deep Combat
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              Kill / Loss Ratio: <strong className="text-slate-100">{kdRatio}×</strong>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-3 py-2">
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <GameIcon name="melee" size="xs" />
                  <span className="truncate">PvP Casualties</span>
                </span>
                {renderRankBadge(categoryRanks.pvpKilled)}
              </div>
              <div className="font-mono text-sm font-bold text-rose-300 mt-1">
                {formatNumber(player.pvpKilled)}
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                {formatNumber(player.pvpWins)} / {formatNumber(player.pvpBattles)} wins ({pvpWinRate}%)
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-3 py-2">
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <GameIcon name="beast" size="xs" />
                  <span className="truncate">PvE Beasts Slain</span>
                </span>
                {renderRankBadge(categoryRanks.pveKilled)}
              </div>
              <div className="font-mono text-sm font-bold text-[#deb26f] mt-1">
                {formatNumber(player.pveKilled)}
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                {formatNumber(player.pveWins)} / {formatNumber(player.pveBattles)} wins ({pveWinRate}%)
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-3 py-2">
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <GameIcon name="skull" size="xs" />
                  <span className="truncate">Troops Lost</span>
                </span>
                {renderRankBadge(categoryRanks.troopsLost)}
              </div>
              <div className="font-mono text-sm font-bold text-slate-200 mt-1">
                {formatNumber(player.troopsLost)}
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                Across {formatNumber(player.pveBattles + player.pvpBattles)} total fights
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-3 py-2">
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <GameIcon name="archive" size="xs" />
                  <span className="truncate">Deep Garrisoning</span>
                </span>
                {renderRankBadge(categoryRanks.deepGuardTroops)}
              </div>
              <div className="font-mono text-sm font-bold text-slate-200 mt-1">
                {formatNumber(player.deepGuardTroops)}
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                {formatNumber(player.deepGuardTransfers)} deployments
              </div>
            </div>
          </div>
        </section>

        {/* Exploration, Relics & Empire Economy */}
        <section className="rounded-xl bg-slate-950/65 border border-slate-800 p-3.5 space-y-2.5">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200 border-b border-slate-800/80 pb-1.5">
            Exploration, Relics & Economy
          </h3>

          {/* Expedition Sites Cleared + 4-way split */}
          <div className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-3 py-2.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                <GameIcon name="oath-fox" size="xs" />
                <span>Expedition Sites Cleared</span>
              </div>
              <div className="flex items-center gap-1.5">
                <strong className="font-mono text-sm text-slate-100">
                  {formatNumber(player.sitePayouts)}
                </strong>
                {renderRankBadge(categoryRanks.sitePayouts)}
              </div>
            </div>

            {player.siteClears && (
              <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-slate-800/70 text-center font-mono">
                <div className="rounded bg-slate-950/70 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-500">Camp</div>
                  <div className="text-xs font-semibold text-slate-200">
                    {formatNumber(player.siteClears.camp)}
                  </div>
                </div>
                <div className="rounded bg-slate-950/70 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-500">Rift</div>
                  <div className="text-xs font-semibold text-sky-300">
                    {formatNumber(player.siteClears.rift)}
                  </div>
                </div>
                <div className="rounded bg-slate-950/70 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-500">Ruin</div>
                  <div className="text-xs font-semibold text-purple-300">
                    {formatNumber(player.siteClears.ruin)}
                  </div>
                </div>
                <div className="rounded bg-slate-950/70 px-1.5 py-1">
                  <div className="text-[9.5px] text-slate-500">Beasts</div>
                  <div className="text-xs font-semibold text-[#deb26f]">
                    {formatNumber(player.siteClears.beasts)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-3 py-2">
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <GameIcon name="blade" size="xs" />
                  <span className="truncate">Relics Recovered</span>
                </span>
                {renderRankBadge(categoryRanks.relicsCollected)}
              </div>
              <div className="font-mono text-sm font-bold text-slate-100 mt-1">
                {formatNumber(player.relicsCollected)}
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                {player.relicMaxRank > 0 ? `Highest Tier: Rank ${player.relicMaxRank}` : 'No relics recovered'}
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-3 py-2">
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <GameIcon name="essence" size="xs" />
                  <span className="truncate">Wells & Shrines</span>
                </span>
                {renderRankBadge(categoryRanks.sitesUsed)}
              </div>
              <div className="font-mono text-sm font-bold text-slate-100 mt-1">
                {formatNumber(player.sitesUsed)} uses
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                Buff sites activated
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-3 py-2">
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <GameIcon name="mine" size="xs" />
                  <span className="truncate">Buildings</span>
                </span>
                {renderRankBadge(categoryRanks.buildingsCount)}
              </div>
              <div className="font-mono text-sm font-bold text-slate-100 mt-1">
                {formatNumber(player.buildingsCount)} standing
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                {formatNumber(player.buildingsBuilt)} built · {formatNumber(player.buildingLaborSpent)} Labor
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-3 py-2">
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <GameIcon name="labor" size="xs" />
                  <span className="truncate">Daily Quests</span>
                </span>
                {renderRankBadge(categoryRanks.questsCompleted)}
              </div>
              <div className="font-mono text-sm font-bold text-emerald-300 mt-1">
                {formatNumber(player.questsCompleted)} completed
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                {formatNumber(player.questLabor)} Labor · {formatNumber(player.questEssence)} Ess
              </div>
            </div>
          </div>
        </section>

        {/* Research & Season Milestones */}
        <section className="rounded-xl bg-slate-950/65 border border-slate-800 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                Research & Castle Milestones
              </h3>
              {renderRankBadge(categoryRanks.research)}
            </div>
            <span className="text-[11px] font-mono text-slate-300">
              Deep Path: <strong className="text-sky-300">{player.deepPath}/3</strong>
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">Total Research Unlocked</span>
              <span className="font-mono text-[#F3D08A] font-semibold">
                {player.researchRanks} / 37 ({researchPct}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
              <div
                style={{ width: `${researchPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-[#c9a86a]"
              />
            </div>
          </div>

          {milestones.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {milestones.map((m) => (
                <div
                  key={m.label}
                  className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-mono ${
                    m.accent
                      ? 'bg-[#c9a86a]/12 border-[#c9a86a]/40 text-[#F3D08A]'
                      : 'bg-slate-900/80 border-slate-800 text-slate-300'
                  }`}
                >
                  <span className="text-slate-400">{m.label}:</span>{' '}
                  <strong>{m.value}</strong>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Appearances in Season 1 Bloodiest Clashes */}
        {playerClashes.length > 0 && (
          <section className="rounded-xl bg-slate-950/65 border border-slate-800 p-3.5 space-y-2.5">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200 border-b border-slate-800/80 pb-1.5">
              Notable Season 1 Clashes ({playerClashes.length})
            </h3>
            <div className="space-y-2">
              {playerClashes.map((b, i) => {
                const isAttacker = canonicalAddress(b.attWallet) === canonicalAddress(player.wallet);
                const won =
                  (isAttacker && b.winner === 'attacker') ||
                  (!isAttacker && b.winner === 'defender');
                const oppWallet = isAttacker ? b.dfnWallet : b.attWallet;
                const oppRealmId = isAttacker ? b.dfnRealmId : b.attRealmId;
                const oppAspect = isAttacker ? b.dfnAspect : b.attAspect;
                const oppName = b.isPvp ? resolveName(oppWallet, oppRealmId) : 'Beast Garrison';
                const ownBefore = isAttacker ? b.attBefore : b.dfnBefore;
                const ownAfter = isAttacker ? b.attAfter : b.dfnAfter;
                const oppBefore = isAttacker ? b.dfnBefore : b.attBefore;
                const oppAfter = isAttacker ? b.dfnAfter : b.attAfter;

                return (
                  <div
                    key={`${b.block}-${i}`}
                    className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                            won
                              ? 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30'
                              : 'bg-rose-500/12 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          {won ? 'VICTORY' : 'DEFEAT'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {b.isPvp ? 'PvP' : 'PvE'}
                          {b.isDeep ? ' · Deep' : ''} · {formatDateTime(b.ts)}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-rose-300">
                        {formatNumber(b.casualties)} casualties
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
                      <span>
                        You ({isAttacker ? b.attCat : b.dfnCat}):{' '}
                        <strong>{formatNumber(ownBefore)}</strong> → {formatNumber(ownAfter)}
                      </span>
                      <span className="text-slate-400">
                        vs{' '}
                        {b.isPvp && oppWallet !== '0x0' && onSelectWallet ? (
                          <button
                            type="button"
                            onClick={() => onSelectWallet(oppWallet)}
                            className="inline-flex items-center gap-1 text-slate-200 hover:text-[#F3D08A] underline decoration-slate-700 cursor-pointer"
                          >
                            {oppAspect ? <AspectEmblem aspectId={oppAspect} size="xs" /> : null}
                            <span>{oppName}</span>
                          </button>
                        ) : (
                          <span>{oppName}</span>
                        )}{' '}
                        ({formatNumber(oppBefore)} → {formatNumber(oppAfter)})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </aside>
    </div>
  );
};
