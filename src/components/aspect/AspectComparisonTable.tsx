import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { AspectId, AspectMeta } from '../../types/frontier';
import { BANE_BAR_THRESHOLD, formatNumber } from '../../utils/parsers';
import { AspectEmblem } from '../common/AspectEmblem';

export interface AspectComparisonRow {
  id: AspectId;
  meta: AspectMeta;
  memberCount: number;
  playersFielded: number;
  altarBar: number;
  totalTroops: number;
  avgTroopsPerPlayer: number;
  teamBane?: {
    completed: number;
    target: number;
    lifted: boolean;
  };
}

interface AspectComparisonTableProps {
  rows: AspectComparisonRow[];
  selectedAspect: AspectId | 'ALL';
  onSelectAspect?: (aspectId: AspectId) => void;
}

type ComparisonSortField = 'realms' | 'fielded' | 'troops' | 'avgTroops' | 'altar';
type SortDirection = 'desc' | 'asc';

export const AspectComparisonTable: React.FC<AspectComparisonTableProps> = ({
  rows,
  selectedAspect,
  onSelectAspect,
}) => {
  const [sortField, setSortField] = useState<ComparisonSortField>('troops');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const handleSort = (field: ComparisonSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const { sortedRows, averages } = useMemo(() => {
    const dir = sortDir === 'desc' ? 1 : -1;
    const sorted = [...rows].sort((a, b) => {
      if (sortField === 'realms') return (b.memberCount - a.memberCount) * dir;
      if (sortField === 'fielded') return (b.playersFielded - a.playersFielded) * dir;
      if (sortField === 'avgTroops')
        return (b.avgTroopsPerPlayer - a.avgTroopsPerPlayer) * dir;
      if (sortField === 'altar') return (b.altarBar - a.altarBar) * dir;
      return (b.totalTroops - a.totalTroops) * dir;
    });

    const totalMembers = rows.reduce((s, r) => s + r.memberCount, 0);
    const totalFielded = rows.reduce((s, r) => s + r.playersFielded, 0);
    const totalTroops = rows.reduce((s, r) => s + r.totalTroops, 0);
    const totalAltar = rows.reduce((s, r) => s + r.altarBar, 0);

    return {
      sortedRows: sorted,
      averages: {
        members: Math.round(totalMembers / 4),
        fielded: Math.round(totalFielded / 4),
        fieldedPct: totalMembers > 0 ? Math.round((totalFielded / totalMembers) * 100) : 0,
        troops: Math.round(totalTroops / 4),
        troopsPerPlayer: totalMembers > 0 ? Math.round(totalTroops / totalMembers) : 0,
        altar: Math.round(totalAltar / 4),
      },
    };
  }, [rows, sortField, sortDir]);

  const renderSortIcon = (field: ComparisonSortField) => {
    if (sortField !== field) return <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="h-3.5 w-3.5 text-sky-400" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-sky-400" />
    );
  };

  return (
    <section className="rounded-xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-sm">
      <div className="p-3.5 sm:p-4 border-b border-slate-800">
        <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">Aspects Comparison</h3>
      </div>

      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/60 whitespace-nowrap">
              <th className="py-2.5 px-3 sm:px-4 font-semibold">Aspect</th>
              <th className="py-2.5 px-3 sm:px-4 font-semibold text-right">
                <button
                  onClick={() => handleSort('realms')}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-200 cursor-pointer ml-auto"
                >
                  <span>Realms</span>
                  {renderSortIcon('realms')}
                </button>
              </th>
              <th className="py-2.5 px-3 sm:px-4 font-semibold text-right">
                <button
                  onClick={() => handleSort('fielded')}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-200 cursor-pointer ml-auto"
                >
                  <span>Players Fielded</span>
                  {renderSortIcon('fielded')}
                </button>
              </th>
              <th className="py-2.5 px-3 sm:px-4 font-semibold text-right">
                <button
                  onClick={() => handleSort('troops')}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-200 cursor-pointer ml-auto"
                >
                  <span>Deployed Troops</span>
                  {renderSortIcon('troops')}
                </button>
              </th>
              <th className="py-2.5 px-3 sm:px-4 font-semibold text-right">
                <button
                  onClick={() => handleSort('avgTroops')}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-200 cursor-pointer ml-auto"
                >
                  <span>Avg Deployed Troops / Player</span>
                  {renderSortIcon('avgTroops')}
                </button>
              </th>
              <th className="py-2.5 px-3 sm:px-4 font-semibold text-right">
                <button
                  onClick={() => handleSort('altar')}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-200 cursor-pointer ml-auto"
                >
                  <span>Bane Bar</span>
                  {renderSortIcon('altar')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {sortedRows.map((row) => {
              const isHighlighted =
                selectedAspect === 'ALL' || selectedAspect === row.id;
              const fieldedPct =
                row.memberCount > 0
                  ? Math.round((row.playersFielded / row.memberCount) * 100)
                  : 0;
              return (
                <tr
                  key={row.id}
                  className={`transition-opacity duration-300 ${
                    selectedAspect !== 'ALL' && isHighlighted ? 'bg-white/[0.03]' : ''
                  } ${isHighlighted ? 'opacity-100' : 'opacity-45'}`}
                >
                  <td className="py-3 px-3 sm:px-4 whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${row.meta.badgeBg} ${row.meta.badgeText} ${row.meta.border}`}
                      >
                        <AspectEmblem aspectId={row.id} size="xs" />
                        {row.meta.name}
                      </span>
                      {row.teamBane && (
                        <button
                          type="button"
                          onClick={() => onSelectAspect?.(row.id)}
                          title={
                            row.teamBane.lifted
                              ? `${row.meta.name} Team Bane lifted (${row.teamBane.completed}/${row.teamBane.target})`
                              : `${row.meta.name} active Team Bane (${row.teamBane.completed}/${row.teamBane.target}) — click to inspect`
                          }
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
                            row.teamBane.lifted
                              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20'
                              : 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25'
                          }`}
                        >
                          <span>{row.teamBane.lifted ? 'Bane Lifted' : 'Team Bane'}</span>
                          <span className="font-mono opacity-85">
                            {row.teamBane.completed}/{row.teamBane.target}
                          </span>
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 sm:px-4 text-right font-mono text-slate-200 whitespace-nowrap">
                    {row.memberCount}
                  </td>
                  <td className="py-2.5 px-3 sm:px-4 text-right font-mono text-slate-200 whitespace-nowrap">
                    {row.playersFielded}{' '}
                    <span className="text-slate-500">({fieldedPct}%)</span>
                  </td>
                  <td className="py-2.5 px-3 sm:px-4 text-right font-mono font-semibold text-amber-300 whitespace-nowrap">
                    {formatNumber(row.totalTroops)}
                  </td>
                  <td className="py-2.5 px-3 sm:px-4 text-right font-mono text-slate-300 whitespace-nowrap">
                    {formatNumber(Math.round(row.avgTroopsPerPlayer))}
                  </td>
                  <td className="py-2.5 px-3 sm:px-4 text-right font-mono text-rose-300 whitespace-nowrap">
                    {formatNumber(row.altarBar)} / {formatNumber(BANE_BAR_THRESHOLD)}
                  </td>
                </tr>
              );
            })}
            <tr className="bg-slate-950/70 text-slate-400 font-medium border-t border-slate-700/80">
              <td className="py-2.5 px-3 sm:px-4 text-[11px] uppercase tracking-wider whitespace-nowrap">
                AVG / ASPECT
              </td>
              <td className="py-2.5 px-3 sm:px-4 text-right font-mono whitespace-nowrap">
                {averages.members}
              </td>
              <td className="py-2.5 px-3 sm:px-4 text-right font-mono whitespace-nowrap">
                {averages.fielded}{' '}
                <span className="text-slate-500">({averages.fieldedPct}%)</span>
              </td>
              <td className="py-2.5 px-3 sm:px-4 text-right font-mono whitespace-nowrap">
                {formatNumber(averages.troops)}
              </td>
              <td className="py-2.5 px-3 sm:px-4 text-right font-mono whitespace-nowrap">
                {formatNumber(averages.troopsPerPlayer)}
              </td>
              <td className="py-2.5 px-3 sm:px-4 text-right font-mono whitespace-nowrap">
                {formatNumber(averages.altar)} / {formatNumber(BANE_BAR_THRESHOLD)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
};