import React, { useEffect, useState } from 'react';
import { Castle, Radar, Swords, Trophy } from 'lucide-react';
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

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    {
      key: 'season-overview',
      label: 'Season Overview',
      icon: <Trophy className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />,
    },
    {
      key: 'aspect-overview',
      label: 'Aspect Overview',
      icon: <Castle className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />,
    },
    {
      key: 'deep-radar',
      label: 'Deep Radar',
      icon: <Radar className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />,
    },
    {
      key: 'battle-simulator',
      label: 'Battle Simulator',
      icon: <Swords className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />,
    },
  ];

  return (
    <header className="border-b border-slate-800 bg-slate-900/95 backdrop-blur sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/frontier-logo.png"
            alt="Realms: Frontier"
            className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg object-contain shrink-0"
          />
          <h1 className="text-xs sm:text-sm font-bold tracking-tight text-slate-100 truncate">
            Realms: Frontier Dashboard
          </h1>
        </div>

        {/* Automatic Sync Status */}
        <div className="flex items-center gap-2 lg:order-3 shrink-0">
          <div
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 inline-flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-slate-400"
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

        {/* Primary View Tabs */}
        <nav className="w-full lg:w-auto lg:order-2 flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar pt-0.5 lg:pt-0">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => onSelectTab(item.key)}
              className={`shrink-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === item.key
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 border border-transparent'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
};