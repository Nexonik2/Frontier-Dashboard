import React, { useEffect, useState } from 'react';
import type { TabKey } from '../types/frontier';

interface HeaderBarProps {
  activeTab: TabKey;
  lastFetchedAt: number;
  isLoading: boolean;
  sseConnected: boolean;
  onSelectTab: (tab: TabKey) => void;
}

function formatAgeLabel(lastFetchedAtMs: number, nowMs: number): string {
  if (!lastFetchedAtMs) return 'Syncing…';
  const diffSec = Math.max(0, Math.floor((nowMs - lastFetchedAtMs) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  return `${mins}m ago`;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeTab,
  lastFetchedAt,
  isLoading,
  sseConnected,
  onSelectTab,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const navItems: Array<{ key: TabKey; label: string }> = [
    { key: 'season-overview', label: 'Season Overview' },
    { key: 'aspect-overview', label: 'Aspect Overview' },
    { key: 'deep-radar', label: 'Deep Radar' },
    { key: 'battle-simulator', label: 'Battle Simulator' },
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

        {/* Automatic Sync Status */}
        <div className="flex items-center gap-2 lg:order-3 shrink-0">
          <div
            className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-white/[0.08] inline-flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-slate-400"
            title="Automatically updates when new blocks are indexed on the shard"
          >
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${
                isLoading
                  ? 'bg-amber-400 animate-ping'
                  : sseConnected
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-slate-500'
              }`}
            />
            <span>
              Updated{' '}
              <strong className="font-mono text-slate-200">
                {isLoading ? 'now' : formatAgeLabel(lastFetchedAt, nowMs)}
              </strong>
            </span>
          </div>
        </div>

        {/* Primary View Tabs (Clean text underline-active nav) */}
        <nav className="w-full lg:w-auto lg:order-2 flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar pt-0.5 lg:pt-0">
          {navItems.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => onSelectTab(item.key)}
                className={`relative shrink-0 px-3 sm:px-4 py-2 sm:py-4 text-[11px] sm:text-xs font-semibold transition cursor-pointer border-b-2 focus:outline-none focus-visible:text-[#f0dfc0] ${
                  isActive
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