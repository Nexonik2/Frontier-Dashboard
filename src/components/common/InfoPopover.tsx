import React, { useEffect, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';

export interface InfoPopoverDetail {
  label: string;
  text: string;
}

interface InfoPopoverProps {
  title: string;
  description: string;
  callout?: InfoPopoverDetail;
  details?: InfoPopoverDetail[];
  align?: 'left' | 'right';
}

export const InfoPopover: React.FC<InfoPopoverProps> = ({
  title,
  description,
  callout,
  details,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const hasRichContent = Boolean(callout || (details && details.length > 0));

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
          className={`fixed sm:absolute left-3 right-3 sm:left-auto sm:right-auto top-auto mt-1.5 sm:top-full w-auto ${
            hasRichContent ? 'sm:w-80' : 'sm:w-72'
          } max-w-[calc(100vw-1.5rem)] rounded-xl bg-slate-900 border border-slate-700/90 shadow-2xl p-3.5 text-left z-40 space-y-2 ${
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
          {callout && (
            <div className="rounded-lg bg-[#c9a86a]/10 border border-[#c9a86a]/30 px-2.5 py-2 text-[11px] leading-relaxed text-slate-200 font-normal">
              <strong className="text-[#F3D08A]">{callout.label}</strong>{' '}
              <span>{callout.text}</span>
            </div>
          )}
          <p className="text-[11px] text-slate-300 leading-relaxed font-normal">
            {description}
          </p>
          {details && details.length > 0 && (
            <ul className="space-y-1.5 pt-1.5 border-t border-slate-800/80 text-[11px] leading-relaxed font-normal">
              {details.map((d) => (
                <li key={d.label} className="text-slate-400">
                  <strong className="font-semibold text-slate-100">{d.label}:</strong>{' '}
                  {d.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};