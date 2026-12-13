import React from 'react';
import { X } from 'lucide-react';
import type { TabKey } from '../types/frontier';

interface HeaderBarProps {
  activeTab: TabKey;
  lastFetchedAt?: number;
  isLoading?: boolean;
  sseConnected?: boolean;
  archiveMode?: boolean;
  onSelectTab: (tab: TabKey) => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeTab,
  archiveMode = false,
  onSelectTab,
}) => {

  const navItems: Array<{ key: TabKey; label: string }> = archiveMode
    ? [
      { key: 'season-recap', label: 'Season 1' },
      { key: 'season-overview', label: 'Season Overview' },
      { key: 'aspect-overview', label: 'Aspect Overview' },
      { key: 'deep-radar', label: 'Deep Radar' },
      { key: 'battle-simulator', label: 'Battle Simulator' },
    ]
    : [
      { key: 'season-overview', label: 'Season Overview' },
      { key: 'aspect-overview', label: 'Aspect Overview' },
      { key: 'deep-radar', label: 'Deep Radar' },
      { key: 'battle-simulator', label: 'Battle Simulator' },
      { key: 'season-recap', label: 'Recap' },
    ];

  return (
    <header className="border-b border-white/[0.08] bg-slate-950/90 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-0 sm:min-h-[60px] flex flex-wrap items-center justify-between gap-2 sm:gap-4">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/frontier-logo.png"
            alt="Realms: Frontier"
            className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg object-contain shrink-0"
          />
          <h1 className="font-display text-sm sm:text-[15px] font-bold tracking-wide text-[#e8d5b0] truncate">
            Realms: Frontier
          </h1>
        </div>

        {/* Primary View Tabs (Clean text underline-active nav) */}
        <nav className="w-full lg:w-auto lg:order-2 flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar pt-0.5 lg:pt-0">
          {navItems.map((item) => {
            const isLocked = archiveMode && item.key !== 'season-recap';
            const isActive = activeTab === item.key && !isLocked;

            if (isLocked) {
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled
                  aria-disabled="true"
                  title="Season 1 has ended — live telemetry for this tab is retired"
                  className="group relative shrink-0 px-3 sm:px-4 py-2 sm:py-4 text-[11px] sm:text-xs font-semibold border-b-2 border-transparent text-slate-500/75 opacity-45 hover:opacity-70 cursor-not-allowed inline-flex items-center gap-1.5 transition focus:outline-none"
                >
                  <span>{item.label}</span>
                  <X
                    aria-hidden="true"
                    className="h-3 w-3 text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                  />
                </button>
              );
            }

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={`relative shrink-0 px-3 sm:px-4 py-2 sm:py-4 text-[11px] sm:text-xs font-semibold transition cursor-pointer border-b-2 focus:outline-none focus-visible:text-[#f0dfc0] ${isActive
                  ? 'text-[#f0dfc0] border-[#c9a86a]'
                  : 'text-slate-400 hover:text-slate-100 border-transparent'
                  }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};