import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  RotateCcw,
  Swords,
} from 'lucide-react';
import type { FrontierDashboardData } from '../types/frontier';
import { formatPlayerIdentity, type PlayerProfileMap } from '../utils/identity';
import {
  ASPECT_META,
  formatNumber,
  normalizeTroopCategory,
} from '../utils/parsers';
import {
  DEFAULT_SIM_OATHS,
  getUnitDisplayName,
  getUnitMark,
  oathsMaskToSimOaths,
  simulateBattle,
  type PlayerUnitType,
  type SimCombatOaths,
  type SimUnitType,
} from '../utils/combatSimulator';
import { InfoPopover } from './common/InfoPopover';

interface BattleSimulatorViewProps {
  data: FrontierDashboardData;
  profiles: PlayerProfileMap;
}

const PLAYER_UNITS: Array<{ unit: PlayerUnitType; label: string; mark: 'Melee' | 'Ranged' }> = [
  { unit: 'Knight', label: 'Knights', mark: 'Melee' },
  { unit: 'Archer', label: 'Archers', mark: 'Ranged' },
  { unit: 'Scout', label: 'Scouts', mark: 'Melee' },
];

const ATTACKER_OATHS: Array<{
  key: keyof SimCombatOaths;
  label: string;
  effect: string;
}> = [
  { key: 'power', label: 'Power', effect: '+20% DMG' },
  { key: 'giants', label: 'Giants', effect: '-15% taken' },
  { key: 'twins', label: 'Twins', effect: '+30% adj.' },
];

const DEFENDER_OATHS: Array<{
  key: keyof SimCombatOaths;
  label: string;
  effect: string;
}> = [
  { key: 'protection', label: 'Protection', effect: '-25% guard' },
  { key: 'giants', label: 'Giants', effect: '-15% taken' },
  { key: 'power', label: 'Power', effect: '+20% DMG' },
];

export const BattleSimulatorView: React.FC<BattleSimulatorViewProps> = ({
  data,
  profiles,
}) => {
  // Attacker state
  const [attUnit, setAttUnit] = useState<PlayerUnitType>('Archer');
  const [attTroops, setAttTroops] = useState<number>(15000);
  const [attOaths, setAttOaths] = useState<SimCombatOaths>({ ...DEFAULT_SIM_OATHS });
  const [attBladePct, setAttBladePct] = useState<number>(0);
  const [attWardPct, setAttWardPct] = useState<number>(0);
  const [adjAllyTroops, setAdjAllyTroops] = useState<number>(0);
  const [adjAllyUnit, setAdjAllyUnit] = useState<PlayerUnitType>('Knight');

  // Defender state (1v1: Deep Structure guard vs Beast Site)
  const [defMode, setDefMode] = useState<'structure' | 'beast'>('beast');
  const [defPlayerUnit, setDefPlayerUnit] = useState<PlayerUnitType>('Knight');
  const [defBeastMark, setDefBeastMark] = useState<'Melee' | 'Ranged'>('Melee');
  const [defTroops, setDefTroops] = useState<number>(10000);
  const [defOaths, setDefOaths] = useState<SimCombatOaths>({ ...DEFAULT_SIM_OATHS });
  const [defBladePct, setDefBladePct] = useState<number>(0);
  const [defWardPct, setDefWardPct] = useState<number>(0);

  const [selectedLiveArmyId, setSelectedLiveArmyId] = useState<string>('');
  const [selectedLiveTargetKey, setSelectedLiveTargetKey] = useState<string>('');
  const [showCombatLog, setShowCombatLog] = useState<boolean>(false);

  // Track visibility of Column 3 Outcome card on mobile/tablet (< 1024px)
  const outcomeRef = useRef<HTMLElement | null>(null);
  const [isOutcomeVisible, setIsOutcomeVisible] = useState<boolean>(false);

  useEffect(() => {
    const el = outcomeRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsOutcomeVisible(entry.isIntersecting);
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const realmByEntityId = useMemo(() => {
    const map = new Map<string, (typeof data.realms)[0]>();
    for (const r of data.realms) map.set(r.entityId, r);
    return map;
  }, [data.realms]);

  const sortedLiveArmies = useMemo(() => {
    return [...data.armies].sort((a, b) => b.troops - a.troops);
  }, [data.armies]);

  const liveDeepGuardOptions = useMemo(() => {
    const options: Array<{
      key: string;
      label: string;
      guard: (typeof data.deepSites)[0]['guards'][0];
    }> = [];

    for (const site of data.deepSites) {
      if (site.isBeastGuarded || site.guards.length === 0) continue;
      // Last-joined guard (highest slot) engages first
      const reversed = [...site.guards].sort((a, b) => b.slot - a.slot);
      reversed.forEach((g, idx) => {
        const parentRealm = realmByEntityId.get(g.realmEntityId);
        const ownerName = parentRealm
          ? formatPlayerIdentity(parentRealm, profiles).primaryName
          : `Realm #${g.realmId}`;
        const aspectMeta = ASPECT_META[g.aspectId];
        const isFront = idx === 0;
        const unitLabel = normalizeTroopCategory(g.category);
        options.push({
          key: `guard:${g.explorerId}`,
          label: `#${site.siteNumber} ${site.kindName} · ${ownerName} (${aspectMeta.name}) · ${unitLabel} (${formatNumber(g.troops)})${isFront ? ' [Front Guard]' : ''}`,
          guard: g,
        });
      });
    }

    return options;
  }, [data.deepSites, realmByEntityId, profiles]);

  const handleLoadLiveArmy = (explorerId: string) => {
    setSelectedLiveArmyId(explorerId);
    if (!explorerId) return;
    const army = data.armies.find((a) => a.explorerId === explorerId);
    if (!army) return;

    const normCat = normalizeTroopCategory(army.category);
    const unit: PlayerUnitType =
      normCat === 'Archer'
        ? 'Archer'
        : normCat === 'Scout'
          ? 'Scout'
          : 'Knight';

    setAttUnit(unit);
    setAttTroops(Math.round(army.troops));
    setAttOaths(oathsMaskToSimOaths(army.oathsMask));
    setAttBladePct(army.damageBoostPct);
    setAttWardPct(army.defenseBoostPct);
  };

  const handleLoadLiveTarget = (key: string) => {
    setSelectedLiveTargetKey(key);
    if (!key) return;

    if (key.startsWith('guard:')) {
      const match = liveDeepGuardOptions.find((o) => o.key === key);
      if (!match) return;
      const g = match.guard;
      const normCat = normalizeTroopCategory(g.category);
      const unit: PlayerUnitType =
        normCat === 'Archer'
          ? 'Archer'
          : normCat === 'Scout'
            ? 'Scout'
            : 'Knight';

      setDefMode('structure');
      setDefPlayerUnit(unit);
      setDefTroops(Math.round(g.troops));
      setDefOaths(oathsMaskToSimOaths(g.oathsMask));
      setDefBladePct(g.damageBoostPct);
      setDefWardPct(g.defenseBoostPct);
      return;
    }

    if (key === 'beast:deep-melee') {
      setDefMode('beast');
      setDefBeastMark('Melee');
      setDefTroops(10000);
    } else if (key === 'beast:deep-ranged') {
      setDefMode('beast');
      setDefBeastMark('Ranged');
      setDefTroops(10000);
    } else if (key === 'beast:camp-melee') {
      setDefMode('beast');
      setDefBeastMark('Melee');
      setDefTroops(1300);
    } else if (key === 'beast:rift-ranged') {
      setDefMode('beast');
      setDefBeastMark('Ranged');
      setDefTroops(1500);
    }
  };

  const handleReset = () => {
    setSelectedLiveArmyId('');
    setSelectedLiveTargetKey('');
    setAttUnit('Archer');
    setAttTroops(15000);
    setAttOaths({ ...DEFAULT_SIM_OATHS });
    setAttBladePct(0);
    setAttWardPct(0);
    setAdjAllyTroops(0);
    setDefMode('beast');
    setDefPlayerUnit('Knight');
    setDefBeastMark('Melee');
    setDefTroops(10000);
    setDefOaths({ ...DEFAULT_SIM_OATHS });
    setDefBladePct(0);
    setDefWardPct(0);
  };

  const effectiveDefUnit: SimUnitType =
    defMode === 'beast'
      ? defBeastMark === 'Ranged'
        ? 'BeastRanged'
        : 'BeastMelee'
      : defPlayerUnit;

  const result = useMemo(
    () =>
      simulateBattle(
        {
          unit: attUnit,
          troops: attTroops,
          oaths: attOaths,
          adjacentAllyTroops: adjAllyTroops,
          adjacentAllyUnit: adjAllyUnit,
          bladeBonusPct: attBladePct,
          wardReductionPct: attWardPct,
        },
        {
          mode: defMode,
          unit: effectiveDefUnit,
          troops: defTroops,
          oaths: defOaths,
          bladeBonusPct: defBladePct,
          wardReductionPct: defWardPct,
          isBeastWorldBane: data.worldBaneKind === 1,
        }
      ),
    [
      attUnit,
      attTroops,
      attOaths,
      adjAllyTroops,
      adjAllyUnit,
      attBladePct,
      attWardPct,
      defMode,
      effectiveDefUnit,
      defTroops,
      defOaths,
      defBladePct,
      defWardPct,
      data.worldBaneKind,
    ]
  );

  const attMark = getUnitMark(attUnit);
  const defMark = getUnitMark(effectiveDefUnit);
  const strikeSummary =
    attMark === 'Ranged' && defMark === 'Melee'
      ? 'You strike first (Ranged vs Melee)'
      : attMark === 'Melee' && defMark === 'Ranged'
        ? 'Defender strikes first (Melee vs Ranged)'
        : `Simultaneous strikes (${attMark} vs ${defMark})`;

  const scrollToOutcome = () => {
    outcomeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-4 sm:space-y-5 text-left">
      {/* Compact Header Bar */}
      <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Swords className="h-4 w-4 text-amber-400 shrink-0" />
          <h2 className="text-sm font-bold text-slate-100 truncate">Battle Simulator</h2>
          <InfoPopover
            title="Combat Rules & Multipliers"
            align="left"
            description="Base swing damage is round(2 × troops ÷ (both sides)^0.2). Knights deal 100% damage and take 10% less damage when guarding a Deep site (Protection Oath adds -25%). Archers deal 85% damage (Ranged, striking first vs. Melee); Scouts deal 70% damage."
          />
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-slate-300 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span>Reset</span>
        </button>
      </div>

      {/* 3-Column Desktop Layout (Attacker | Defender | Outcome) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-4 items-start">
        {/* COLUMN 1: Attacking Army (Troops -> Unit Type -> Oaths -> Relics) */}
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row sm:items-center lg:items-stretch xl:items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400 shrink-0" />
              <h3 className="text-sm font-bold text-slate-100">Attacking Army</h3>
            </div>

            <select
              value={selectedLiveArmyId}
              onChange={(e) => handleLoadLiveArmy(e.target.value)}
              className="w-full sm:w-52 lg:w-full xl:w-44 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500/50"
            >
              <option value="">Autofill live army…</option>
              {sortedLiveArmies.map((a) => {
                const parent = realmByEntityId.get(a.realmEntityId);
                const ownerName = parent
                  ? formatPlayerIdentity(parent, profiles).primaryName
                  : `Realm #${a.realmId}`;
                const meta = ASPECT_META[a.aspectId];
                const unitLabel = normalizeTroopCategory(a.category);
                return (
                  <option key={a.explorerId} value={a.explorerId}>
                    {ownerName} ({meta.name}) · {unitLabel} ({formatNumber(a.troops)})
                  </option>
                );
              })}
            </select>
          </div>

          {/* 1. Troops Count */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Troops
            </label>
            <input
              type="number"
              min={1}
              max={500000}
              value={attTroops}
              onChange={(e) => setAttTroops(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 font-mono text-sm font-bold text-slate-100 focus:outline-none focus:border-sky-500/50"
            />
          </div>

          {/* 2. Unit Type */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Unit Type
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {PLAYER_UNITS.map((u) => {
                const active = attUnit === u.unit;
                return (
                  <button
                    key={u.unit}
                    type="button"
                    onClick={() => setAttUnit(u.unit)}
                    className={`px-1.5 py-2 rounded-lg border text-center transition cursor-pointer min-w-0 ${
                      active
                        ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-[11px] font-bold truncate">{u.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{u.mark}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Combat Oaths */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Combat Oaths
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {ATTACKER_OATHS.map((o) => {
                const active = attOaths[o.key];
                return (
                  <button
                    key={o.key}
                    type="button"
                    onClick={() =>
                      setAttOaths((prev) => ({ ...prev, [o.key]: !prev[o.key] }))
                    }
                    className={`px-1.5 py-1.5 rounded-lg border text-center transition cursor-pointer min-w-0 ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-[11px] font-bold truncate">{o.label}</div>
                    <div className="text-[10px] opacity-80 truncate">{o.effect}</div>
                  </button>
                );
              })}
            </div>

            {attOaths.twins && (
              <div className="mt-2 p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-indigo-200 block mb-1">
                    Adjacent Ally Troops
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={adjAllyTroops}
                    onChange={(e) => setAdjAllyTroops(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-1 rounded bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-indigo-200 block mb-1">
                    Adjacent Ally Unit
                  </label>
                  <select
                    value={adjAllyUnit}
                    onChange={(e) =>
                      setAdjAllyUnit(e.target.value as PlayerUnitType)
                    }
                    className="w-full px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-xs text-slate-100"
                  >
                    <option value="Knight">Knights</option>
                    <option value="Archer">Archers</option>
                    <option value="Scout">Scouts</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 4. Relics */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1 truncate">
                Blade +DMG (%)
              </label>
              <input
                type="number"
                min={0}
                max={200}
                step={5}
                value={attBladePct}
                onChange={(e) => setAttBladePct(Math.max(0, Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1 truncate">
                Ward -DMG (%)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                step={5}
                value={attWardPct}
                onChange={(e) => setAttWardPct(Math.max(0, Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
              />
            </div>
          </div>
        </section>

        {/* COLUMN 2: Defending Army (Target Type -> Troops -> Unit Type -> Oaths -> Relics) */}
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row sm:items-center lg:items-stretch xl:items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400 shrink-0" />
              <h3 className="text-sm font-bold text-slate-100">Defending Army</h3>
            </div>

            <select
              value={selectedLiveTargetKey}
              onChange={(e) => handleLoadLiveTarget(e.target.value)}
              className="w-full sm:w-52 lg:w-full xl:w-44 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200 focus:outline-none focus:border-rose-500/50"
            >
              <option value="">Autofill live target…</option>
              {liveDeepGuardOptions.length > 0 && (
                <optgroup label="Occupied Deep Site Guards">
                  {liveDeepGuardOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Beast Sites">
                <option value="beast:deep-melee">Deep Beast · Melee (10,000)</option>
                <option value="beast:deep-ranged">Deep Beast · Ranged (10,000)</option>
                <option value="beast:camp-melee">Surface Camp · Melee (1,300)</option>
                <option value="beast:rift-ranged">Surface Rift · Ranged (1,500)</option>
              </optgroup>
            </select>
          </div>

          {/* 1. Target Type Switcher */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Target Type
            </label>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-950 p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => setDefMode('beast')}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold transition cursor-pointer ${
                  defMode === 'beast'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Beast Site
              </button>
              <button
                type="button"
                onClick={() => setDefMode('structure')}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold transition cursor-pointer ${
                  defMode === 'structure'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Deep Structure
              </button>
            </div>
          </div>

          {/* 2. Troops Count */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Troops
            </label>
            <input
              type="number"
              min={1}
              max={500000}
              value={defTroops}
              onChange={(e) => setDefTroops(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 font-mono text-sm font-bold text-amber-300 focus:outline-none focus:border-rose-500/50"
            />
          </div>

          {defMode === 'structure' ? (
            <>
              {/* 3. Unit Type */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Unit Type
                  </label>
                  {defPlayerUnit === 'Knight' && (
                    <span className="text-[10px] text-amber-300 font-medium truncate">
                      -10% guard DMG
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PLAYER_UNITS.map((u) => {
                    const active = defPlayerUnit === u.unit;
                    return (
                      <button
                        key={u.unit}
                        type="button"
                        onClick={() => setDefPlayerUnit(u.unit)}
                        className={`px-1.5 py-2 rounded-lg border text-center transition cursor-pointer min-w-0 ${
                          active
                            ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                            : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">{u.label}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{u.mark}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Combat Oaths */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Combat Oaths
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {DEFENDER_OATHS.map((o) => {
                    const active = defOaths[o.key];
                    return (
                      <button
                        key={o.key}
                        type="button"
                        onClick={() =>
                          setDefOaths((prev) => ({ ...prev, [o.key]: !prev[o.key] }))
                        }
                        className={`px-1.5 py-1.5 rounded-lg border text-center transition cursor-pointer min-w-0 ${
                          active
                            ? 'bg-amber-500/15 border-amber-500/45 text-amber-200'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">{o.label}</div>
                        <div className="text-[10px] opacity-80 truncate">{o.effect}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5. Relics */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1 truncate">
                    Blade +DMG (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    step={5}
                    value={defBladePct}
                    onChange={(e) => setDefBladePct(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1 truncate">
                    Ward -DMG (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    step={5}
                    value={defWardPct}
                    onChange={(e) => setDefWardPct(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* 3. Beast Combat Mark */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Beast Combat Mark
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['Melee', 'Ranged'] as const).map((mark) => {
                    const active = defBeastMark === mark;
                    return (
                      <button
                        key={mark}
                        type="button"
                        onClick={() => setDefBeastMark(mark)}
                        className={`px-2.5 py-2 rounded-lg border text-center transition cursor-pointer ${
                          active
                            ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                            : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-bold">{mark}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">100% DMG</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {data.worldBaneKind === 1 && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200">
                  Blood Moon active: PvE beasts deal +50% damage above The Deep.
                </div>
              )}
            </>
          )}
        </section>

        {/* COLUMN 3: Battle Outcome (Visible side-by-side on PC) */}
        <section
          ref={outcomeRef}
          className={`rounded-xl border p-3.5 sm:p-4 space-y-3.5 shadow-sm min-w-0 ${
            result.victory
              ? 'bg-emerald-950/20 border-emerald-500/40'
              : 'bg-rose-950/20 border-rose-500/40'
          }`}
        >
          {/* Outcome Verdict Header */}
          <div className="flex items-start gap-2.5 border-b border-slate-800/80 pb-3">
            {result.victory ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-100">
                {result.victory
                  ? `Victory in ${result.totalAttacks} ${
                      result.totalAttacks === 1 ? 'Attack' : 'Attacks'
                    }`
                  : `Defeat After ${result.totalAttacks} ${
                      result.totalAttacks === 1 ? 'Attack' : 'Attacks'
                    }`}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">{strikeSummary}</p>
            </div>
          </div>

          {/* 2 Surviving Troops Tiles */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5 sm:p-3 min-w-0">
              <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                Your {getUnitDisplayName(attUnit)}
              </div>
              <div
                className={`text-base sm:text-lg font-bold font-mono mt-1 truncate ${
                  result.victory ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {formatNumber(result.attackerSurvivingTroops)}
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                -{formatNumber(result.attackerTroopsLost)} ({result.attackerLossPct.toFixed(1)}%)
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5 sm:p-3 min-w-0">
              <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                Enemy {getUnitDisplayName(effectiveDefUnit)}
              </div>
              <div className="text-base sm:text-lg font-bold font-mono text-slate-100 mt-1 truncate">
                {formatNumber(result.defenderSurvivingTroops)}
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                -{formatNumber(result.defenderTroopsLost)} / {formatNumber(result.defenderStartTroops)}
              </div>
            </div>
          </div>

          {/* 1.5x Safe Benchmark Row */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800 text-xs">
            <span className="text-slate-400">1.5× Safe Benchmark</span>
            <strong className="font-mono text-amber-300">
              {formatNumber(result.recommended150Troops)} troops
            </strong>
          </div>

          {/* Toggle Attack-by-Attack Table */}
          <div className="pt-0.5">
            <button
              type="button"
              onClick={() => setShowCombatLog((v) => !v)}
              className="w-full py-2 px-3 rounded-lg bg-slate-950/80 border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-200 flex items-center justify-between gap-2 transition cursor-pointer"
            >
              <span className="truncate">
                {showCombatLog ? 'Hide' : 'Show'} Attack Breakdown ({result.logs.length}{' '}
                {result.logs.length === 1 ? 'swing' : 'swings'})
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${
                  showCombatLog ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </section>
      </div>

      {/* Full-Width Expandable Swing-by-Swing Table */}
      {showCombatLog && result.logs.length > 0 && (
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-sm">
          <div className="px-3.5 sm:px-4 py-2.5 border-b border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Attack-by-Attack Breakdown ({result.logs.length}{' '}
              {result.logs.length === 1 ? 'Swing' : 'Swings'})
            </h4>
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/80 whitespace-nowrap">
                  <th className="py-2 px-3 sm:px-4 font-semibold">#</th>
                  <th className="py-2 px-3 sm:px-4 font-semibold">Strike Order</th>
                  <th className="py-2 px-3 sm:px-4 font-semibold text-right">Your DMG</th>
                  <th className="py-2 px-3 sm:px-4 font-semibold text-right">Enemy DMG</th>
                  <th className="py-2 px-3 sm:px-4 font-semibold text-right">Your Troops</th>
                  <th className="py-2 px-3 sm:px-4 font-semibold text-right">Enemy Troops</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {result.logs.map((step) => (
                  <tr key={step.attackNumber} className="whitespace-nowrap">
                    <td className="py-2 px-3 sm:px-4 text-slate-400">{step.attackNumber}</td>
                    <td className="py-2 px-3 sm:px-4 font-sans text-slate-300">
                      {step.strikeOrder}
                    </td>
                    <td className="py-2 px-3 sm:px-4 text-right text-emerald-300">
                      -{formatNumber(step.attackerDamageDealt)}
                    </td>
                    <td className="py-2 px-3 sm:px-4 text-right text-rose-300">
                      -{formatNumber(step.defenderDamageDealt)}
                    </td>
                    <td className="py-2 px-3 sm:px-4 text-right text-slate-100">
                      {formatNumber(step.attackerEndTroops)}
                    </td>
                    <td className="py-2 px-3 sm:px-4 text-right text-slate-300">
                      {formatNumber(step.defenderEndTroops)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Mobile & Tablet (< 1024px) Auto-Hiding Sticky Outcome Bar */}
      {!isOutcomeVisible && (
        <div className="lg:hidden sticky bottom-2 z-20">
          <button
            type="button"
            onClick={scrollToOutcome}
            className={`w-full px-3 py-2.5 rounded-xl border backdrop-blur shadow-xl flex items-center justify-between gap-2 text-xs transition cursor-pointer ${
              result.victory
                ? 'bg-slate-900/95 border-emerald-500/50 text-slate-100'
                : 'bg-slate-900/95 border-rose-500/50 text-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-bold min-w-0">
              {result.victory ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
              )}
              <span className="truncate">
                {result.victory
                  ? `Win · ${result.totalAttacks} ${
                      result.totalAttacks === 1 ? 'hit' : 'hits'
                    }`
                  : `Defeat · ${result.totalAttacks} ${
                      result.totalAttacks === 1 ? 'hit' : 'hits'
                    }`}
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 font-mono shrink-0">
              <span
                className={`font-bold ${
                  result.victory ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {formatNumber(result.attackerSurvivingTroops)}
              </span>
              <span className="text-[11px] text-slate-400">
                (-{result.attackerLossPct.toFixed(0)}%)
              </span>
              <ArrowDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            </span>
          </button>
        </div>
      )}
    </div>
  );
};