import React, { useEffect, useState } from 'react';
import type { AspectId } from '../../types/frontier';
import { ASPECT_META } from '../../utils/parsers';
import { AspectEmblem } from './AspectEmblem';

interface AspectFilterBarProps {
  selectedAspect: AspectId | 'ALL';
  onSelectAspect: (val: AspectId | 'ALL') => void;
  teamBaneStatus?: Partial<Record<AspectId, { lifted: boolean }>>;
}

export const AspectFilterBar: React.FC<AspectFilterBarProps> = ({
  selectedAspect,
  onSelectAspect,
  teamBaneStatus,
}) => {
  const [topOffset, setTopOffset] = useState(57);

  useEffect(() => {
    const header = document.querySelector('header');
    if (!header) return;

    const updateOffset = () => {
      setTopOffset(Math.round(header.getBoundingClientRect().height));
    };

    updateOffset();
    const observer = new ResizeObserver(updateOffset);
    observer.observe(header);
    window.addEventListener('resize', updateOffset);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateOffset);
    };
  }, []);

  return (
    <div
      style={{ top: `${topOffset}px` }}
      className="sticky z-20 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2 bg-slate-950/90 backdrop-blur-md border-b border-white/[0.06]"
    >
      <div className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => onSelectAspect('ALL')}
          className={`shrink-0 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-[13px] font-semibold border transition cursor-pointer ${
            selectedAspect === 'ALL'
              ? 'bg-white/[0.08] text-slate-100 border-white/25'
              : 'bg-slate-900/90 border-white/[0.08] text-slate-400 hover:text-slate-100 hover:border-white/[0.16]'
          }`}
        >
          All Aspects
        </button>

        {([1, 2, 3, 4] as AspectId[]).map((id) => {
          const m = ASPECT_META[id];
          const active = selectedAspect === id;
          const baneInfo = teamBaneStatus?.[id];
          const hasActiveTeamBane = Boolean(baneInfo && !baneInfo.lifted);
          const hasLiftedTeamBane = Boolean(baneInfo && baneInfo.lifted);
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectAspect(id)}
              title={
                hasActiveTeamBane
                  ? `${m.name}: Active Team Bane — click to view quest progress`
                  : hasLiftedTeamBane
                    ? `${m.name}: Team Bane lifted early today`
                    : undefined
              }
              className={`shrink-0 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-[13px] font-semibold border transition inline-flex items-center gap-2.5 cursor-pointer ${
                active
                  ? `${m.badgeBg} ${m.badgeText} ${m.border} shadow-sm`
                  : hasActiveTeamBane
                    ? 'bg-slate-900/90 border-rose-500/40 text-slate-200 hover:text-slate-100 hover:border-rose-400/60'
                    : 'bg-slate-900/90 border-white/[0.08] text-slate-300 hover:text-slate-100 hover:border-white/[0.16]'
              }`}
            >
              <AspectEmblem aspectId={id} size="sm" />
              <span>{m.name}</span>
              {hasActiveTeamBane && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none bg-rose-500/15 border border-rose-500/40 text-rose-300">
                  Bane
                </span>
              )}
              {hasLiftedTeamBane && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
                  Lifted
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};