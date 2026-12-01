import React, { useEffect, useState } from 'react';
import type { AspectId } from '../../types/frontier';
import { ASPECT_META } from '../../utils/parsers';

interface AspectFilterBarProps {
  selectedAspect: AspectId | 'ALL';
  onSelectAspect: (val: AspectId | 'ALL') => void;
}

export const AspectFilterBar: React.FC<AspectFilterBarProps> = ({
  selectedAspect,
  onSelectAspect,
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
      className="sticky z-20 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2 sm:py-2.5 bg-slate-950/90 backdrop-blur border-b border-slate-800/70"
    >
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => onSelectAspect('ALL')}
          className={`shrink-0 px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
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
              type="button"
              onClick={() => onSelectAspect(id)}
              className={`shrink-0 px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-bold border transition inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer ${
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
    </div>
  );
};