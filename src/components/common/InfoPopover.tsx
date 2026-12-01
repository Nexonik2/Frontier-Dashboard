import React, { useEffect, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';

interface InfoPopoverProps {
  title: string;
  description: string;
  align?: 'left' | 'right';
}

export const InfoPopover: React.FC<InfoPopoverProps> = ({
  title,
  description,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div className="relative inline-flex items-center" ref={ref}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={`Info: ${title}`}
        className="p-1 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800/80 transition cursor-pointer"
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          className={`fixed sm:absolute left-3 right-3 sm:left-auto sm:right-auto top-auto mt-1.5 sm:top-full w-auto sm:w-72 max-w-[calc(100vw-1.5rem)] rounded-xl bg-slate-900 border border-slate-700/90 shadow-2xl p-3.5 text-left z-40 space-y-1.5 ${
            align === 'right' ? 'sm:right-0' : 'sm:left-0'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="text-xs font-bold text-slate-100">{title}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed font-normal">
            {description}
          </p>
        </div>
      )}
    </div>
  );
};