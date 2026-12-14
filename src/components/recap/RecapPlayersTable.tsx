import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import type { AspectId } from '../../types/frontier';
import type { RecapPlayerRow } from '../../types/recap';
import { canonicalAddress, type PlayerProfileMap } from '../../utils/identity';
import { ASPECT_META, formatNumber } from '../../utils/parsers';
import { AspectEmblem } from '../common/AspectEmblem';

interface RecapPlayersTableProps {
  players: RecapPlayerRow[];
  profiles: PlayerProfileMap;
  onSelectWallet?: (wallet: string) => void;
}

type SortKey =
  | 'glory'
  | 'heightAdded'
  | 'lordsPrize'
  | 'fragments'
  | 'explores'
  | 'pveKilled'
  | 'pvpKilled'
  | 'troopsLost'
  | 'deepGuardTroops'
  | 'relicsCollected'
  | 'sitesUsed'
  | 'buildingsCount'
  | 'researchRanks'
  | 'questsCompleted';

const TIER_NAMES = ['Settlement', 'City', 'Kingdom', 'Empire'] as const;
const PAGE_SIZE = 25;

const SORT_COLS: Array<{ key: SortKey; label: string; title?: string }> = [
  { key: 'glory', label: 'Glory' },
  {
    key: 'heightAdded',
    label: 'Height',
    title: 'Hyperstructure Height added (RaceMember.contribution)',
  },
  {
    key: 'lordsPrize',
    label: 'LORDS',
    title: 'Estimated Season 1 LORDS prize share from Aspect pool',
  },
  {
    key: 'fragments',
    label: 'Fragments',
    title: 'Total Season 1 Fragments earned (FragmentCredit), not just unspent balance',
  },
  { key: 'explores', label: 'Reveals' },
  { key: 'pveKilled', label: 'PvE Slain' },
  { key: 'pvpKilled', label: 'PvP Slain' },
  { key: 'troopsLost', label: 'Lost' },
  { key: 'deepGuardTroops', label: 'Deep Guard' },
  { key: 'relicsCollected', label: 'Relics' },
  {
    key: 'sitesUsed',
    label: 'Buff Sites',
    title: 'Wells & Shrines activated by armies',
  },
  {
    key: 'buildingsCount',
    label: 'Buildings',
    title: 'Buildings standing at snapshot',
  },
  { key: 'researchRanks', label: 'Research' },
  { key: 'questsCompleted', label: 'Quests' },
];

export const RecapPlayersTable: React.FC<RecapPlayersTableProps> = ({
  players,
  profiles,
  onSelectWallet,
}) => {
  const [search, setSearch] = useState('');
  const [aspectFilter, setAspectFilter] = useState<AspectId | 'ALL'>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('glory');
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
      if (aspectFilter !== 'ALL' && p.aspectId !== aspectFilter) return false;
      if (!q) return true;
      const prof = profiles[canonicalAddress(p.wallet)];
      const name = (prof?.name ?? '').toLowerCase();
      return (
        name.includes(q) ||
        String(p.realmId).includes(q) ||
        p.wallet.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      const av = a[sortKey] ?? 0;
      const bv = b[sortKey] ?? 0;
      if (av !== bv) return sortDesc ? bv - av : av - bv;
      return b.glory - a.glory;
    });
    return list;
  }, [players, profiles, search, aspectFilter, sortKey, sortDesc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((d) => !d);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
    setPage(0);
  };

  return (
    <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 shadow-sm space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div>
          <h3 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-100">
            Season 1 Full Player Ledger
          </h3>
          <p className="text-[11px] text-slate-400">
            {formatNumber(filtered.length)} of {formatNumber(players.length)} settled Realms · Click column headers to sort.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search name or Realm #"
              className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 focus:border-[#c9a86a]/60 focus:outline-none text-xs text-slate-200 placeholder:text-slate-500 w-48 sm:w-56"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setAspectFilter('ALL');
                setPage(0);
              }}
              className={`px-2 py-1 rounded-md cursor-pointer transition ${
                aspectFilter === 'ALL'
                  ? 'bg-slate-800 text-slate-100 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All
            </button>
            {([1, 2, 3, 4] as AspectId[]).map((asp) => {
              const meta = ASPECT_META[asp];
              const active = aspectFilter === asp;
              return (
                <button
                  key={asp}
                  type="button"
                  onClick={() => {
                    setAspectFilter(asp);
                    setPage(0);
                  }}
                  className={`px-2 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer transition ${
                    active
                      ? `${meta.badgeBg} ${meta.badgeText} font-semibold`
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <AspectEmblem aspectId={asp} size="xs" />
                  <span className="hidden sm:inline">{meta.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto custom-scrollbar pb-1.5">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <th className="py-2 pr-2 font-semibold">#</th>
              <th className="py-2 px-2 font-semibold">Player</th>
              <th className="py-2 px-2 font-semibold">Tier</th>
              {SORT_COLS.map((col) => {
                const isActive = sortKey === col.key;
                return (
                  <th key={col.key} className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      title={col.title}
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex items-center justify-end gap-0.5 cursor-pointer hover:text-slate-100 ${
                        isActive ? 'text-[#F3D08A]' : ''
                      }`}
                    >
                      <span>{col.label}</span>
                      {isActive &&
                        (sortDesc ? (
                          <ArrowDown className="h-3 w-3" />
                        ) : (
                          <ArrowUp className="h-3 w-3" />
                        ))}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {pageRows.map((p, idx) => {
              const prof = profiles[canonicalAddress(p.wallet)];
              const meta = ASPECT_META[p.aspectId];
              const rankNum = safePage * PAGE_SIZE + idx + 1;
              return (
                <tr
                  key={p.entityId}
                  onClick={() => onSelectWallet?.(p.wallet)}
                  className="hover:bg-slate-950/60 transition cursor-pointer"
                >
                  <td className="py-2 pr-2 font-mono text-[11px] text-slate-500">
                    {rankNum}
                  </td>
                  <td className="py-2 px-2 max-w-[190px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <AspectEmblem aspectId={p.aspectId} size="xs" showTitle />
                      <div className="min-w-0">
                        <div className="font-medium text-slate-100 truncate">
                          {prof?.name ?? `Realm #${p.realmId}`}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 truncate">
                          <span className={meta.badgeText}>{meta.name}</span> · #{p.realmId}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2 px-2 text-[11px] text-slate-300 whitespace-nowrap">
                    {TIER_NAMES[p.level] ?? 'Settlement'}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-[#F3D08A] font-semibold">
                    {formatNumber(Math.round(p.glory))}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-100">
                    {formatNumber(Math.round(p.heightAdded ?? 0))}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-[#F5C43D]">
                    {formatNumber(p.lordsPrize ?? 0)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-cyan-300">
                    {formatNumber(p.fragments)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-200">
                    {formatNumber(p.explores)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-200">
                    {formatNumber(p.pveKilled)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-rose-300">
                    {formatNumber(p.pvpKilled)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-400">
                    {formatNumber(p.troopsLost)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-200">
                    {formatNumber(p.deepGuardTroops)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-200">
                    {formatNumber(p.relicsCollected)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-200">
                    {formatNumber(p.sitesUsed)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-200">
                    {formatNumber(p.buildingsCount)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-200">
                    {formatNumber(p.researchRanks)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-200">
                    {formatNumber(p.questsCompleted)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-1 text-xs font-mono text-slate-400">
          <span>
            Page {safePage + 1} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={safePage === 0}
              className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={safePage >= totalPages - 1}
              className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
