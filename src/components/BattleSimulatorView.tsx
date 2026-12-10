import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  Check,
  CheckCircle2,
  ChevronDown,
  GripVertical,
  Minus,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import type { FrontierDashboardData } from '../types/frontier';
import { formatPlayerIdentity, type PlayerProfileMap } from '../utils/identity';
import {
  ASPECT_META,
  formatNumber,
  normalizeTroopCategory,
  VITRIOL_OATH_BIT,
} from '../utils/parsers';
import {
  calcDeepBleedPerTick,
  DEFAULT_SIM_OATHS,
  getUnitDisplayName,
  getUnitMark,
  oathsMaskToSimOaths,
  simulateBattleSequence,
  type EncounterStepInput,
  type PlayerUnitType,
  type SimCombatOaths,
  type SimUnitType,
} from '../utils/combatSimulator';
import { GameIcon, getUnitIconName, type GameIconName } from './common/GameIcon';
import { InfoPopover } from './common/InfoPopover';

interface BattleSimulatorViewProps {
  data: FrontierDashboardData;
  profiles: PlayerProfileMap;
}

interface EncounterDraft {
  id: string;
  selectedLiveTargetKey: string;
  customLabel?: string;
  defMode: 'structure' | 'beast';
  defPlayerUnit: PlayerUnitType;
  defBeastMark: 'Melee' | 'Ranged';
  defTroops: number;
  defOaths: SimCombatOaths;
  defBladePct: number;
  defWardPct: number;
  inDeep: boolean;
  deepTicksBefore: number;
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
  icon: GameIconName;
}> = [
    { key: 'power', label: 'Power', effect: '+20% DMG', icon: 'oath-power' },
    { key: 'giants', label: 'Giants', effect: '-15% taken', icon: 'oath-giants' },
    { key: 'twins', label: 'Twins', effect: '+30% adj.', icon: 'oath-twins' },
  ];

const DEFENDER_OATHS: Array<{
  key: keyof SimCombatOaths;
  label: string;
  effect: string;
  icon: GameIconName;
}> = [
    { key: 'protection', label: 'Protection', effect: '-25% guard', icon: 'oath-protection' },
    { key: 'giants', label: 'Giants', effect: '-15% taken', icon: 'oath-giants' },
    { key: 'power', label: 'Power', effect: '+20% DMG', icon: 'oath-power' },
  ];

let encounterSeqCounter = 1;
function nextEncounterId(): string {
  encounterSeqCounter += 1;
  return `enc-${encounterSeqCounter}`;
}

function createDefaultEncounter(
  overrides: Partial<EncounterDraft> = {}
): EncounterDraft {
  return {
    id: nextEncounterId(),
    selectedLiveTargetKey: '',
    defMode: 'beast',
    defPlayerUnit: 'Knight',
    defBeastMark: 'Melee',
    defTroops: 10000,
    defOaths: { ...DEFAULT_SIM_OATHS },
    defBladePct: 0,
    defWardPct: 0,
    inDeep: true,
    deepTicksBefore: 0,
    ...overrides,
  };
}

function normalizeToPlayerUnit(rawCategory: string): PlayerUnitType {
  const normCat = normalizeTroopCategory(rawCategory);
  if (normCat === 'Archer') return 'Archer';
  if (normCat === 'Scout') return 'Scout';
  return 'Knight';
}

interface TroopsNumberInputProps {
  value: number;
  onChange: (next: number) => void;
  focusBorderClass: string;
  textColorClass?: string;
  step?: number;
  min?: number;
  max?: number;
}

const TroopsNumberInput: React.FC<TroopsNumberInputProps> = ({
  value,
  onChange,
  focusBorderClass,
  textColorClass = 'text-slate-100',
  step = 1000,
  min = 0,
  max = 500000,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectAll = () => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  };

  const adjust = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    onChange(next);
  };

  return (
    <div
      onDoubleClick={selectAll}
      className={`flex items-stretch rounded-lg bg-slate-950 border border-slate-800 overflow-hidden transition ${focusBorderClass}`}
    >
      <input
        ref={inputRef}
        type="number"
        min={min}
        max={max}
        value={value === 0 ? '' : value}
        placeholder="0"
        onChange={(e) => {
          const raw = e.target.value;
          onChange(raw === '' ? 0 : Math.min(max, Math.max(min, Number(raw) || 0)));
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          e.currentTarget.select();
        }}
        className={`flex-1 min-w-0 bg-transparent px-3 py-2 font-mono text-sm font-bold placeholder:text-slate-600 focus:outline-none ${textColorClass}`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Decrease troops by ${step}`}
        title={`-${formatNumber(step)} troops (Shift: -100)`}
        onMouseDown={(e) => e.preventDefault()}
        onDoubleClick={(e) => e.stopPropagation()}
        onClick={(e) => adjust(-(e.shiftKey ? 100 : step))}
        className="px-2.5 bg-slate-900/70 hover:bg-slate-800 active:bg-slate-700/80 text-slate-400 hover:text-slate-100 border-l border-slate-800 transition cursor-pointer inline-flex items-center justify-center shrink-0"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Increase troops by ${step}`}
        title={`+${formatNumber(step)} troops (Shift: +100)`}
        onMouseDown={(e) => e.preventDefault()}
        onDoubleClick={(e) => e.stopPropagation()}
        onClick={(e) => adjust(e.shiftKey ? 100 : step)}
        className="px-2.5 bg-slate-900/70 hover:bg-slate-800 active:bg-slate-700/80 text-slate-400 hover:text-slate-100 border-l border-slate-800 transition cursor-pointer inline-flex items-center justify-center shrink-0"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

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
  const [attHasVitriol, setAttHasVitriol] = useState<boolean>(false);
  const [attAntidoteTier, setAttAntidoteTier] = useState<number>(0);
  const [adjAllyTroops, setAdjAllyTroops] = useState<number>(0);
  const [adjAllyUnit, setAdjAllyUnit] = useState<PlayerUnitType>('Knight');

  // Encounter queue state (defaults to 1 encounter for clean 1v1 UX)
  const [encounters, setEncounters] = useState<EncounterDraft[]>(() => [
    createDefaultEncounter({ id: 'enc-1' }),
  ]);
  const [activeEncounterIdx, setActiveEncounterIdx] = useState<number>(0);
  const [draggedEncounterIdx, setDraggedEncounterIdx] = useState<number | null>(null);
  const [dragOverEncounterIdx, setDragOverEncounterIdx] = useState<number | null>(null);

  const [selectedLiveArmyId, setSelectedLiveArmyId] = useState<string>('');
  const [advancedMode, setAdvancedMode] = useState<boolean>(false);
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

  const safeActiveIdx = Math.min(activeEncounterIdx, Math.max(0, encounters.length - 1));
  const activeEncounter = encounters[safeActiveIdx] ?? encounters[0];

  const updateActiveEncounter = (patch: Partial<EncounterDraft>) => {
    setEncounters((prev) =>
      prev.map((enc, idx) => (idx === safeActiveIdx ? { ...enc, ...patch } : enc))
    );
  };

  const handleReorderEncounters = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= encounters.length ||
      toIdx >= encounters.length
    ) {
      return;
    }
    const activeId = encounters[safeActiveIdx]?.id;
    const next = [...encounters];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    // Fight #1 never has pre-fight Deep travel ticks
    const normalized = next.map((enc, i) =>
      i === 0 && enc.deepTicksBefore > 0 ? { ...enc, deepTicksBefore: 0 } : enc
    );
    setEncounters(normalized);
    if (activeId) {
      const newIdx = normalized.findIndex((e) => e.id === activeId);
      if (newIdx !== -1) setActiveEncounterIdx(newIdx);
    }
  };

  const clearEncounterDrag = () => {
    setDraggedEncounterIdx(null);
    setDragOverEncounterIdx(null);
  };

  const realmByEntityId = useMemo(() => {
    const map = new Map<string, (typeof data.realms)[0]>();
    for (const r of data.realms) map.set(r.entityId, r);
    return map;
  }, [data.realms]);

  const sortedLiveArmies = useMemo(() => {
    return [...data.armies]
      .filter((a) => a.guardingSiteNumber === null)
      .sort((a, b) => b.troops - a.troops);
  }, [data.armies]);

  const liveDeepGuardOptions = useMemo(() => {
    const options: Array<{
      key: string;
      label: string;
      shortLabel: string;
      guard: (typeof data.deepSites)[0]['guards'][0];
    }> = [];

    for (const site of data.deepSites) {
      if (site.isBeastGuarded || site.guards.length === 0) continue;
      // Last-joined guard (highest slot) engages first
      const reversed = [...site.guards].sort((a, b) => b.slot - a.slot);
      const siteTitle = site.isHeart ? 'The Heart' : site.kindName;
      reversed.forEach((g, idx) => {
        const parentRealm =
          g.realmEntityId !== '0x0' ? realmByEntityId.get(g.realmEntityId) : undefined;
        const aspectMeta = ASPECT_META[g.aspectId];
        const ownerName = parentRealm
          ? formatPlayerIdentity(parentRealm, profiles).primaryName
          : `${aspectMeta.name} Guard · Slot #${g.slot}`;
        const isFront = idx === 0;
        const unitLabel = normalizeTroopCategory(g.category);
        options.push({
          key: `guard:${g.explorerId}`,
          label: `#${site.siteNumber} ${siteTitle} · ${ownerName} · ${unitLabel} (${formatNumber(g.troops)})${isFront ? ' [Front]' : ''}`,
          shortLabel: `#${site.siteNumber} ${unitLabel} (S${g.slot})`,
          guard: g,
        });
      });
    }

    return options;
  }, [data.deepSites, realmByEntityId, profiles]);

  const liveDeepSiteSweepOptions = useMemo(() => {
    return data.deepSites
      .filter((s) => !s.isBeastGuarded && s.guards.length > 1 && s.controllingAspect)
      .map((site) => {
        const aspectName = ASPECT_META[site.controllingAspect!].name;
        const siteTitle = site.isHeart ? 'The Heart' : site.kindName;
        return {
          key: `site:${site.entityId}`,
          label: `#${site.siteNumber} ${siteTitle} · ${aspectName} (${site.guards.length} squads, ${formatNumber(site.guardTroops)})`,
          site,
        };
      });
  }, [data.deepSites]);

  const liveBeastDeepSiteOptions = useMemo(() => {
    const options: Array<{
      key: string;
      label: string;
      shortLabel: string;
      mark: 'Melee' | 'Ranged';
      troops: number;
    }> = [];

    for (const site of data.deepSites) {
      if (!site.isBeastGuarded || site.beastGuards.length === 0) continue;
      const siteTitle = site.isHeart ? 'The Heart' : site.kindName;
      for (const b of site.beastGuards) {
        options.push({
          key: `live-beast:${site.entityId}:${b.slot}`,
          label: `#${site.siteNumber} ${siteTitle} · ${b.combatMark} Beast (${formatNumber(b.troops)})`,
          shortLabel: `#${site.siteNumber} ${b.combatMark} Beast`,
          mark: b.combatMark,
          troops: Math.round(b.troops),
        });
      }
    }

    return options;
  }, [data.deepSites]);

  const handleLoadLiveArmy = (explorerId: string) => {
    setSelectedLiveArmyId(explorerId);
    if (!explorerId) return;
    const army = data.armies.find((a) => a.explorerId === explorerId);
    if (!army) return;

    setAttUnit(normalizeToPlayerUnit(army.category));
    setAttTroops(Math.round(army.troops));
    setAttOaths(oathsMaskToSimOaths(army.oathsMask));
    setAttBladePct(army.damageBoostPct);
    setAttWardPct(army.defenseBoostPct);
    setAttHasVitriol((army.oathsMask & (1 << VITRIOL_OATH_BIT)) !== 0);
    setAttAntidoteTier(army.antidoteTier ?? 0);
  };

  const handleLoadLiveTarget = (key: string) => {
    if (!key) {
      updateActiveEncounter({ selectedLiveTargetKey: '', customLabel: undefined });
      return;
    }

    if (key.startsWith('site:')) {
      const match = liveDeepSiteSweepOptions.find((o) => o.key === key);
      if (!match) return;
      const orderedGuards = [...match.site.guards].sort((a, b) => b.slot - a.slot);
      const siteTitle = match.site.isHeart ? 'Heart' : match.site.kindName;
      const sweptEncounters: EncounterDraft[] = orderedGuards.map((g) =>
        createDefaultEncounter({
          selectedLiveTargetKey: `guard:${g.explorerId}`,
          customLabel: `#${match.site.siteNumber} ${siteTitle} S${g.slot}`,
          defMode: 'structure',
          defPlayerUnit: normalizeToPlayerUnit(g.category),
          defTroops: Math.round(g.troops),
          defOaths: oathsMaskToSimOaths(g.oathsMask),
          defBladePct: g.damageBoostPct,
          defWardPct: g.defenseBoostPct,
          inDeep: true,
          deepTicksBefore: 0,
        })
      );
      setEncounters(sweptEncounters);
      setActiveEncounterIdx(0);
      return;
    }

    if (key.startsWith('guard:')) {
      const match = liveDeepGuardOptions.find((o) => o.key === key);
      if (!match) return;
      const g = match.guard;
      updateActiveEncounter({
        selectedLiveTargetKey: key,
        customLabel: match.shortLabel,
        defMode: 'structure',
        defPlayerUnit: normalizeToPlayerUnit(g.category),
        defTroops: Math.round(g.troops),
        defOaths: oathsMaskToSimOaths(g.oathsMask),
        defBladePct: g.damageBoostPct,
        defWardPct: g.defenseBoostPct,
        inDeep: true,
      });
      return;
    }

    if (key.startsWith('live-beast:')) {
      const match = liveBeastDeepSiteOptions.find((o) => o.key === key);
      if (!match) return;
      updateActiveEncounter({
        selectedLiveTargetKey: key,
        customLabel: match.shortLabel,
        defMode: 'beast',
        defBeastMark: match.mark,
        defTroops: match.troops,
        inDeep: true,
      });
      return;
    }

    if (key === 'beast:deep-melee') {
      updateActiveEncounter({
        selectedLiveTargetKey: key,
        customLabel: 'Deep Melee Beast',
        defMode: 'beast',
        defBeastMark: 'Melee',
        defTroops: 10000,
        inDeep: true,
      });
    } else if (key === 'beast:deep-ranged') {
      updateActiveEncounter({
        selectedLiveTargetKey: key,
        customLabel: 'Deep Ranged Beast',
        defMode: 'beast',
        defBeastMark: 'Ranged',
        defTroops: 10000,
        inDeep: true,
      });
    } else if (key === 'beast:camp-melee') {
      updateActiveEncounter({
        selectedLiveTargetKey: key,
        customLabel: 'Camp Melee Beast',
        defMode: 'beast',
        defBeastMark: 'Melee',
        defTroops: 1300,
        inDeep: false,
        deepTicksBefore: 0,
      });
    } else if (key === 'beast:rift-ranged') {
      updateActiveEncounter({
        selectedLiveTargetKey: key,
        customLabel: 'Rift Ranged Beast',
        defMode: 'beast',
        defBeastMark: 'Ranged',
        defTroops: 1500,
        inDeep: false,
        deepTicksBefore: 0,
      });
    }
  };

  const handleAddEncounter = () => {
    if (encounters.length >= 6) return;
    const nextEnc = createDefaultEncounter({
      defMode: activeEncounter.defMode,
      defBeastMark: activeEncounter.defBeastMark,
      defPlayerUnit: activeEncounter.defPlayerUnit,
      defTroops: activeEncounter.defTroops,
      deepTicksBefore: 0,
    });
    const nextLen = encounters.length;
    setEncounters((prev) => [...prev, nextEnc]);
    setActiveEncounterIdx(nextLen);
  };

  const handleRemoveEncounter = (idx: number) => {
    if (encounters.length <= 1) return;
    setEncounters((prev) => prev.filter((_, i) => i !== idx));
    setActiveEncounterIdx((prevIdx) => {
      if (prevIdx > idx) return prevIdx - 1;
      if (prevIdx === idx) return Math.max(0, idx - 1);
      return prevIdx;
    });
  };

  const handleReset = () => {
    setSelectedLiveArmyId('');
    setAttUnit('Archer');
    setAttTroops(15000);
    setAttOaths({ ...DEFAULT_SIM_OATHS });
    setAttBladePct(0);
    setAttWardPct(0);
    setAttHasVitriol(false);
    setAttAntidoteTier(0);
    setAdjAllyTroops(0);
    setEncounters([createDefaultEncounter({ id: 'enc-1' })]);
    setActiveEncounterIdx(0);
    setShowCombatLog(false);
  };

  const bleedPerTick = useMemo(
    () =>
      calcDeepBleedPerTick({
        hasVitriol: attHasVitriol,
        antidoteTier: attAntidoteTier,
      }),
    [attHasVitriol, attAntidoteTier]
  );

  const sequenceResult = useMemo(() => {
    const activeEncounters = advancedMode ? encounters : [activeEncounter];
    const inputs: EncounterStepInput[] = activeEncounters.map((enc) => {
      const effectiveDefUnit: SimUnitType =
        enc.defMode === 'beast'
          ? enc.defBeastMark === 'Ranged'
            ? 'BeastRanged'
            : 'BeastMelee'
          : enc.defPlayerUnit;
      const isTargetInDeep = enc.defMode === 'structure' || enc.inDeep;

      return {
        id: enc.id,
        label: enc.customLabel,
        deepTicksBefore: advancedMode && isTargetInDeep ? enc.deepTicksBefore : 0,
        defender: {
          mode: enc.defMode,
          unit: effectiveDefUnit,
          troops: enc.defTroops,
          oaths: enc.defOaths,
          bladeBonusPct: advancedMode ? enc.defBladePct : 0,
          wardReductionPct: advancedMode ? enc.defWardPct : 0,
          isBeastWorldBane: data.worldBaneKind === 1,
        },
      };
    });

    return simulateBattleSequence(
      {
        unit: attUnit,
        troops: attTroops,
        oaths: attOaths,
        adjacentAllyTroops: adjAllyTroops,
        adjacentAllyUnit: adjAllyUnit,
        bladeBonusPct: advancedMode ? attBladePct : 0,
        wardReductionPct: advancedMode ? attWardPct : 0,
      },
      inputs,
      advancedMode ? bleedPerTick : 0
    );
  }, [
    advancedMode,
    activeEncounter,
    encounters,
    attUnit,
    attTroops,
    attOaths,
    adjAllyTroops,
    adjAllyUnit,
    attBladePct,
    attWardPct,
    bleedPerTick,
    data.worldBaneKind,
  ]);

  const isMultiFight = advancedMode && encounters.length > 1;
  const activeStep = isMultiFight
    ? (sequenceResult.steps[safeActiveIdx] ?? sequenceResult.steps[0])
    : sequenceResult.steps[0];
  const singleResult = activeStep.result;
  const firstFailedStep = sequenceResult.steps.find((s) => !s.result.victory);
  const isActiveEncounterInDeep =
    activeEncounter.defMode === 'structure' || activeEncounter.inDeep;

  const effectiveActiveDefUnit: SimUnitType =
    activeEncounter.defMode === 'beast'
      ? activeEncounter.defBeastMark === 'Ranged'
        ? 'BeastRanged'
        : 'BeastMelee'
      : activeEncounter.defPlayerUnit;

  const attMark = getUnitMark(attUnit);
  const defMark = getUnitMark(effectiveActiveDefUnit);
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
      {/* Inline Section Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-slate-100 truncate">
            Battle Simulator
          </h2>
          <InfoPopover
            title="Combat Rules & Multi-Fight Chaining"
            align="left"
            description="Base swing damage is round(2 × troops ÷ (both sides)^0.2). Knights deal 100% damage and take 10% less when guarding a Deep site (Protection Oath adds -25%). Archers deal 85% damage (Ranged, striking first vs. Melee); Scouts deal 70% damage. Queue consecutive fights in Column 2 to carry surviving troops across multiple battles."
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={advancedMode}
            onClick={() => setAdvancedMode((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2.5 transition cursor-pointer ${advancedMode
              ? 'bg-[#c9a86a]/12 border-[#c9a86a]/55 text-[#F3D08A]'
              : 'bg-slate-900/90 border-slate-800 hover:border-slate-700 text-slate-300'
              }`}
          >
            <span>Advanced Mode</span>
            <span
              aria-hidden="true"
              className={`relative inline-flex h-4 w-7 items-center rounded-full border transition-colors shrink-0 ${advancedMode
                ? 'bg-[#c9a86a]/85 border-[#F3D08A]/70'
                : 'bg-slate-800 border-slate-700'
                }`}
            >
              <span
                className={`inline-block h-3 w-3 rounded-full transition-transform duration-200 ${advancedMode
                  ? 'translate-x-3.5 bg-slate-950'
                  : 'translate-x-0.5 bg-slate-400'
                  }`}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 hover:border-slate-700 text-xs text-slate-300 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* 3-Column Desktop Layout (Attacker | Defender Queue | Outcome) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-4 items-stretch">
        {/* COLUMN 1: Attacking Army */}
        <section className="relative overflow-hidden rounded-xl bg-slate-900/90 border border-slate-800 border-t-[#5d8aa8]/65 p-3.5 sm:p-4 space-y-4 min-w-0 flex flex-col">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#5d8aa8]/22 via-[#5d8aa8]/7 to-transparent"
          />

          <div className="relative space-y-2.5 border-b border-slate-800/90 pb-3">
            <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">
              Attacking Army
            </h3>

            <select
              value={selectedLiveArmyId}
              onChange={(e) => handleLoadLiveArmy(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200 focus:outline-none focus:border-[#5d8aa8]/70"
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
              {isMultiFight ? 'Starting Troops' : 'Troops'}
            </label>
            <TroopsNumberInput
              value={attTroops}
              onChange={setAttTroops}
              focusBorderClass="focus-within:border-[#5d8aa8]/70"
              textColorClass="text-[#86b1cf]"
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
                    className={`px-1.5 py-2 rounded-lg border text-center transition cursor-pointer min-w-0 ${active
                      ? 'bg-[#5d8aa8]/18 border-[#5d8aa8]/60 text-[#b7d6eb]'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                  >
                    <div className="inline-flex max-w-full items-center justify-center gap-1 text-[11px] font-bold">
                      <GameIcon name={getUnitIconName(u.unit)} size="xs" />
                      <span className="truncate">{u.label}</span>
                    </div>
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
                    className={`px-1.5 py-1.5 rounded-lg border text-center transition cursor-pointer min-w-0 ${active
                      ? 'bg-[#6e9e77]/16 border-[#6e9e77]/55 text-[#b5d8bc]'
                      : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                  >
                    <div className="inline-flex max-w-full items-center justify-center gap-1 text-[11px] font-bold">
                      <GameIcon name={o.icon} size="xs" />
                      <span className="truncate">{o.label}</span>
                    </div>
                    <div className="text-[10px] opacity-80 truncate">{o.effect}</div>
                  </button>
                );
              })}
            </div>

            {attOaths.twins && (
              <div className="mt-2 p-2.5 rounded-lg bg-[#5d8aa8]/10 border border-[#5d8aa8]/30 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-[#b7d6eb] block mb-1">
                    Adjacent Ally Troops
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={adjAllyTroops === 0 ? '' : adjAllyTroops}
                    placeholder="0"
                    onChange={(e) => setAdjAllyTroops(Math.max(0, Number(e.target.value) || 0))}
                    onDoubleClick={(e) => e.currentTarget.select()}
                    className="w-full px-2.5 py-1 rounded bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[#b7d6eb] block mb-1">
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

          {/* 4. Relics (Advanced Mode) */}
          {advancedMode && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] text-slate-400 flex items-center gap-1.5 mb-1 truncate">
                  <GameIcon name="blade" size="xs" />
                  <span>Blade +DMG (%)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  step={5}
                  value={attBladePct}
                  onChange={(e) => setAttBladePct(Math.max(0, Number(e.target.value)))}
                  onDoubleClick={(e) => e.currentTarget.select()}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 flex items-center gap-1.5 mb-1 truncate">
                  <GameIcon name="ward" size="xs" />
                  <span>Ward -DMG (%)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  step={5}
                  value={attWardPct}
                  onChange={(e) => setAttWardPct(Math.max(0, Number(e.target.value)))}
                  onDoubleClick={(e) => e.currentTarget.select()}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
                />
              </div>
            </div>
          )}
        </section>

        {/* COLUMN 2: Defending Army / Encounter Queue */}
        <section className="relative overflow-hidden rounded-xl bg-slate-900/90 border border-slate-800 border-t-[#E53E3E]/60 p-3.5 sm:p-4 space-y-4 min-w-0 flex flex-col">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#E53E3E]/20 via-[#E53E3E]/6 to-transparent"
          />

          <div className="relative space-y-2.5 border-b border-slate-800/90 pb-3">
            <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">
              {isMultiFight
                ? `Encounter Queue (${encounters.length})`
                : 'Defending Army'}
            </h3>

            <select
              value={activeEncounter.selectedLiveTargetKey}
              onChange={(e) => handleLoadLiveTarget(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200 focus:outline-none focus:border-[#E53E3E]/60"
            >
              <option value="">Autofill live target…</option>
              {advancedMode && liveDeepSiteSweepOptions.length > 0 && (
                <optgroup label="Sweep Full Deep Site (Sequential)">
                  {liveDeepSiteSweepOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {liveDeepGuardOptions.length > 0 && (
                <optgroup label="Occupied Deep Site Guards">
                  {liveDeepGuardOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {liveBeastDeepSiteOptions.length > 0 && (
                <optgroup label="Beast-Guarded Deep Sites">
                  {liveBeastDeepSiteOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Standard Beast Presets">
                <option value="beast:deep-melee">Deep Beast · Melee (10,000)</option>
                <option value="beast:deep-ranged">Deep Beast · Ranged (10,000)</option>
                <option value="beast:camp-melee">Surface Camp · Melee (1,300)</option>
                <option value="beast:rift-ranged">Surface Rift · Ranged (1,500)</option>
              </optgroup>
            </select>
          </div>

          {/* Encounter Queue Tabs (draggable to reorder when 2+ consecutive fights are queued) */}
          {isMultiFight && (
            <div className="flex flex-wrap items-center gap-1.5">
              {encounters.map((enc, idx) => {
                const stepRes = sequenceResult.steps[idx];
                const isActive = idx === safeActiveIdx;
                const won = stepRes?.result.victory;
                const isDragging = draggedEncounterIdx === idx;
                const isDropTarget =
                  dragOverEncounterIdx === idx &&
                  draggedEncounterIdx !== null &&
                  draggedEncounterIdx !== idx;
                return (
                  <div
                    key={enc.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedEncounterIdx(idx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(idx));
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverEncounterIdx !== idx) {
                        setDragOverEncounterIdx(idx);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverEncounterIdx === idx) setDragOverEncounterIdx(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from =
                        draggedEncounterIdx ?? Number(e.dataTransfer.getData('text/plain'));
                      if (Number.isInteger(from)) {
                        handleReorderEncounters(from, idx);
                      }
                      clearEncounterDrag();
                    }}
                    onDragEnd={clearEncounterDrag}
                    title="Drag to reorder fight sequence"
                    className={`inline-flex items-center rounded-lg border text-[11px] font-semibold transition cursor-grab active:cursor-grabbing ${
                      isDragging ? 'opacity-45' : ''
                    } ${
                      isDropTarget
                        ? 'border-[#c9a86a] ring-1 ring-[#c9a86a]/70 bg-[#c9a86a]/10 text-slate-100'
                        : isActive
                          ? 'bg-slate-800 border-[#E53E3E]/55 text-slate-100'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveEncounterIdx(idx)}
                      className="pl-1.5 pr-2 py-1 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <GripVertical className="h-3 w-3 text-slate-600 shrink-0" />
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${won ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                      />
                      <span>Fight {idx + 1}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveEncounter(idx)}
                      aria-label={`Remove Fight ${idx + 1}`}
                      className="pr-2 pl-0.5 py-1 text-slate-500 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}

              {encounters.length < 6 && (
                <button
                  type="button"
                  onClick={handleAddEncounter}
                  className="px-2 py-1 rounded-lg border border-dashed border-slate-700 hover:border-slate-500 text-[11px] font-medium text-slate-300 inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add</span>
                </button>
              )}
            </div>
          )}

          {/* Optional Deep Travel Ticks Before Fight 2+ (Deep Targets Only) */}
          {isMultiFight && safeActiveIdx > 0 && (
            <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 space-y-2">
              {activeEncounter.defMode === 'beast' && (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">Fight {safeActiveIdx + 1} Location</span>
                  <div className="inline-flex rounded-md bg-slate-900 p-0.5 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => updateActiveEncounter({ inDeep: true })}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition ${activeEncounter.inDeep
                        ? 'bg-slate-800 text-amber-300'
                        : 'text-slate-400 hover:text-slate-200'
                        }`}
                    >
                      The Deep
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveEncounter({ inDeep: false, deepTicksBefore: 0 })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition ${!activeEncounter.inDeep
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                        }`}
                    >
                      Surface
                    </button>
                  </div>
                </div>
              )}

              {isActiveEncounterInDeep ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <label className="text-slate-300 font-medium">
                      Deep ticks before Fight {safeActiveIdx + 1}
                    </label>
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={activeEncounter.deepTicksBefore}
                        onChange={(e) =>
                          updateActiveEncounter({
                            deepTicksBefore: Math.max(0, Math.floor(Number(e.target.value))),
                          })
                        }
                        onDoubleClick={(e) => e.currentTarget.select()}
                        className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-800 font-mono text-xs text-slate-100 text-right"
                      />
                      <span className="text-[10px] font-mono text-slate-400">
                        (-{formatNumber(activeEncounter.deepTicksBefore * bleedPerTick)})
                      </span>
                    </div>
                  </div>

                  {activeEncounter.deepTicksBefore > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setAttHasVitriol((v) => !v)}
                        className={`px-2 py-0.5 rounded border font-medium cursor-pointer transition inline-flex items-center gap-1 ${attHasVitriol
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                      >
                        <GameIcon name="oath-vitriol" size="xs" className="!h-3.5 !w-3.5" />
                        <span>Vitriol (-50/tick)</span>
                      </button>
                      <label className="inline-flex items-center gap-1.5 text-slate-400">
                        <GameIcon name="antidote" size="xs" />
                        <span>Antidote</span>
                        <select
                          value={attAntidoteTier}
                          onChange={(e) => setAttAntidoteTier(Number(e.target.value))}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-200 font-mono"
                        >
                          {[0, 1, 2, 3, 4, 5].map((tier) => (
                            <option key={tier} value={tier}>
                              T{tier}
                            </option>
                          ))}
                        </select>
                      </label>
                      <span className="font-mono text-slate-400">
                        {bleedPerTick}/tick
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-[10px] text-slate-400">
                  Surface target — no Deep poison bleed applied before Fight {safeActiveIdx + 1}.
                </div>
              )}
            </div>
          )}

          {/* 1. Target Type Switcher */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Target Type
            </label>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-950 p-1 border border-slate-800">
              <button
                type="button"
                title="PvE Beasts (Surface camps/rifts & Deep sites)"
                onClick={() =>
                  updateActiveEncounter({ defMode: 'beast', customLabel: undefined })
                }
                className={`py-1.5 px-2 rounded-md text-xs font-semibold transition cursor-pointer ${activeEncounter.defMode === 'beast'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                Beasts
              </button>
              <button
                type="button"
                title="Player armies guarding Deep structures (Knights get -10% guard DMG)"
                onClick={() =>
                  updateActiveEncounter({
                    defMode: 'structure',
                    inDeep: true,
                    customLabel: undefined,
                  })
                }
                className={`py-1.5 px-2 rounded-md text-xs font-semibold transition cursor-pointer ${activeEncounter.defMode === 'structure'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                Player Units
              </button>
            </div>
          </div>

          {/* 2. Troops Count */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Troops
            </label>
            <TroopsNumberInput
              value={activeEncounter.defTroops}
              onChange={(next) => updateActiveEncounter({ defTroops: next })}
              focusBorderClass="focus-within:border-[#E53E3E]/60"
              textColorClass="text-[#e87a7a]"
            />
          </div>

          {activeEncounter.defMode === 'structure' ? (
            <>
              {/* 3. Unit Type */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Unit Type
                  </label>
                  {activeEncounter.defPlayerUnit === 'Knight' && (
                    <span className="text-[10px] text-[#F3D08A] font-medium truncate">
                      -10% guard DMG
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PLAYER_UNITS.map((u) => {
                    const active = activeEncounter.defPlayerUnit === u.unit;
                    return (
                      <button
                        key={u.unit}
                        type="button"
                        onClick={() =>
                          updateActiveEncounter({
                            defPlayerUnit: u.unit,
                            customLabel: undefined,
                          })
                        }
                        className={`px-1.5 py-2 rounded-lg border text-center transition cursor-pointer min-w-0 ${active
                          ? 'bg-[#E53E3E]/16 border-[#E53E3E]/55 text-[#f2b3b3]'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                      >
                        <div className="inline-flex max-w-full items-center justify-center gap-1 text-[11px] font-bold">
                          <GameIcon name={getUnitIconName(u.unit)} size="xs" />
                          <span className="truncate">{u.label}</span>
                        </div>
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
                    const active = activeEncounter.defOaths[o.key];
                    return (
                      <button
                        key={o.key}
                        type="button"
                        onClick={() =>
                          updateActiveEncounter({
                            defOaths: {
                              ...activeEncounter.defOaths,
                              [o.key]: !activeEncounter.defOaths[o.key],
                            },
                          })
                        }
                        className={`px-1.5 py-1.5 rounded-lg border text-center transition cursor-pointer min-w-0 ${active
                          ? 'bg-[#c9a86a]/15 border-[#c9a86a]/55 text-[#F3D08A]'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                          }`}
                      >
                        <div className="inline-flex max-w-full items-center justify-center gap-1 text-[11px] font-bold">
                          <GameIcon name={o.icon} size="xs" />
                          <span className="truncate">{o.label}</span>
                        </div>
                        <div className="text-[10px] opacity-80 truncate">{o.effect}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5. Relics (Advanced Mode) */}
              {advancedMode && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] text-slate-400 flex items-center gap-1.5 mb-1 truncate">
                      <GameIcon name="blade" size="xs" />
                      <span>Blade +DMG (%)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      step={5}
                      value={activeEncounter.defBladePct}
                      onChange={(e) =>
                        updateActiveEncounter({
                          defBladePct: Math.max(0, Number(e.target.value)),
                        })
                      }
                      onDoubleClick={(e) => e.currentTarget.select()}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 flex items-center gap-1.5 mb-1 truncate">
                      <GameIcon name="ward" size="xs" />
                      <span>Ward -DMG (%)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      step={5}
                      value={activeEncounter.defWardPct}
                      onChange={(e) =>
                        updateActiveEncounter({
                          defWardPct: Math.max(0, Number(e.target.value)),
                        })
                      }
                      onDoubleClick={(e) => e.currentTarget.select()}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100"
                    />
                  </div>
                </div>
              )}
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
                    const active = activeEncounter.defBeastMark === mark;
                    return (
                      <button
                        key={mark}
                        type="button"
                        onClick={() =>
                          updateActiveEncounter({
                            defBeastMark: mark,
                            customLabel: undefined,
                          })
                        }
                        className={`px-2.5 py-2 rounded-lg border text-center transition cursor-pointer ${active
                          ? 'bg-[#E53E3E]/16 border-[#E53E3E]/55 text-[#f2b3b3]'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                      >
                        <div className="inline-flex items-center justify-center gap-1.5 text-xs font-bold">
                          <GameIcon name={mark === 'Ranged' ? 'ranged' : 'melee'} size="xs" />
                          <span>{mark}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">100% DMG</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {data.worldBaneKind === 1 && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200 flex items-center gap-2">
                  <GameIcon name="blood-moon" size="xs" />
                  <span>Blood Moon active: PvE beasts deal +50% damage above The Deep.</span>
                </div>
              )}
            </>
          )}

          {/* Add Consecutive Fight CTA (Advanced Mode, single-fight state) */}
          {advancedMode && !isMultiFight && (
            <button
              type="button"
              onClick={handleAddEncounter}
              className="w-full py-2 px-3 rounded-lg border border-dashed border-slate-700 hover:border-slate-500 bg-slate-950/40 text-xs font-medium text-slate-300 hover:text-slate-100 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Add Consecutive Fight</span>
            </button>
          )}
        </section>

        {/* COLUMN 3: Battle Outcome (Single or Multi-Fight Overview) */}
        <section
          ref={outcomeRef}
          className={`relative overflow-hidden rounded-xl bg-slate-900/90 border p-3.5 sm:p-4 space-y-3.5 shadow-sm min-w-0 flex flex-col ${(isMultiFight ? sequenceResult.allVictory : singleResult.victory)
            ? 'border-[#6e9e77]/45 border-t-[#6e9e77]/75'
            : 'border-[#E53E3E]/45 border-t-[#E53E3E]/75'
            }`}
        >
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b to-transparent ${(isMultiFight ? sequenceResult.allVictory : singleResult.victory)
              ? 'from-[#6e9e77]/22 via-[#6e9e77]/7'
              : 'from-[#E53E3E]/22 via-[#E53E3E]/7'
              }`}
          />

          {/* Outcome Verdict Header */}
          <div className="relative flex items-start gap-2.5 border-b border-slate-800/80 pb-3">
            {(isMultiFight ? sequenceResult.allVictory : singleResult.victory) ? (
              <CheckCircle2 className="h-5 w-5 text-[#90bd98] shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-[#e87a7a] shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold tracking-wide text-slate-100">
                {isMultiFight
                  ? sequenceResult.allVictory
                    ? `All ${sequenceResult.totalSteps} Fights Won · ${sequenceResult.totalAttacks} Attacks`
                    : `Stopped at Fight ${firstFailedStep?.stepNumber ?? 1} (${sequenceResult.clearedCount}/${sequenceResult.totalSteps} Cleared)`
                  : singleResult.victory
                    ? `Victory in ${singleResult.totalAttacks} ${singleResult.totalAttacks === 1 ? 'Attack' : 'Attacks'
                    }`
                    : `Defeat After ${singleResult.totalAttacks} ${singleResult.totalAttacks === 1 ? 'Attack' : 'Attacks'
                    }`}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isMultiFight
                  ? `${formatNumber(sequenceResult.finalSurvivingTroops)} of ${formatNumber(sequenceResult.initialAttackerTroops)} troops survive${sequenceResult.totalBleedLost > 0
                    ? ` (${formatNumber(sequenceResult.totalBleedLost)} poison)`
                    : ''
                  }`
                  : strikeSummary}
              </p>
            </div>
          </div>

          {/* 2 Surviving Troops Tiles (Unified Side Colors + Thin Survival Bars) */}
          {(() => {
            const attSurviving = isMultiFight
              ? sequenceResult.finalSurvivingTroops
              : singleResult.attackerSurvivingTroops;
            const attStart = isMultiFight
              ? sequenceResult.initialAttackerTroops
              : singleResult.attackerStartTroops;
            const attRemainPct =
              attStart > 0 ? Math.max(0, Math.min(100, (attSurviving / attStart) * 100)) : 0;

            const defSurviving = isMultiFight
              ? Math.max(
                0,
                sequenceResult.totalDefenderStartTroops -
                sequenceResult.totalDefenderDefeatedTroops
              )
              : singleResult.defenderSurvivingTroops;
            const defStart = isMultiFight
              ? sequenceResult.totalDefenderStartTroops
              : singleResult.defenderStartTroops;
            const defRemainPct =
              defStart > 0 ? Math.max(0, Math.min(100, (defSurviving / defStart) * 100)) : 0;

            return (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5 sm:p-3 min-w-0 flex flex-col justify-between gap-2">
                  <div>
                    <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                      {isMultiFight
                        ? `Final ${getUnitDisplayName(attUnit)}`
                        : `Your ${getUnitDisplayName(attUnit)}`}
                    </div>
                    <div
                      className={`text-base sm:text-lg font-bold font-mono mt-1 truncate ${attSurviving > 0 ? 'text-[#86b1cf]' : 'text-[#e87a7a]'
                        }`}
                    >
                      {formatNumber(attSurviving)}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                      -
                      {formatNumber(
                        isMultiFight
                          ? sequenceResult.totalTroopsLost
                          : singleResult.attackerTroopsLost
                      )}{' '}
                      (
                      {(isMultiFight
                        ? sequenceResult.totalLossPct
                        : singleResult.attackerLossPct
                      ).toFixed(1)}
                      %)
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                    <div
                      style={{ width: `${attRemainPct}%` }}
                      className="h-full bg-[#5d8aa8] transition-all duration-300"
                    />
                  </div>
                </div>

                {isMultiFight ? (
                  <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5 sm:p-3 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                        Enemy Remaining
                      </div>
                      <div
                        className={`text-base sm:text-lg font-bold font-mono mt-1 truncate ${defSurviving > 0 ? 'text-[#e87a7a]' : 'text-slate-500'
                          }`}
                      >
                        {formatNumber(defSurviving)}
                      </div>
                      <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                        -{formatNumber(sequenceResult.totalDefenderDefeatedTroops)} /{' '}
                        {formatNumber(sequenceResult.totalDefenderStartTroops)}
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                      <div
                        style={{ width: `${defRemainPct}%` }}
                        className="h-full bg-[#E53E3E]/80 transition-all duration-300"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5 sm:p-3 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                        Enemy {getUnitDisplayName(effectiveActiveDefUnit)}
                      </div>
                      <div
                        className={`text-base sm:text-lg font-bold font-mono mt-1 truncate ${defSurviving > 0 ? 'text-[#e87a7a]' : 'text-slate-500'
                          }`}
                      >
                        {formatNumber(defSurviving)}
                      </div>
                      <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                        -{formatNumber(singleResult.defenderTroopsLost)} /{' '}
                        {formatNumber(singleResult.defenderStartTroops)}
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                      <div
                        style={{ width: `${defRemainPct}%` }}
                        className="h-full bg-[#E53E3E]/80 transition-all duration-300"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Multi-Fight Survival Waterfall OR Clickable Single-Fight 1.5x Benchmark */}
          {isMultiFight ? (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Fight Progression (drag to reorder · click to inspect)
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-0.5">
                {sequenceResult.steps.map((step, idx) => {
                  const isSelected = idx === safeActiveIdx;
                  const isDragging = draggedEncounterIdx === idx;
                  const isDropTarget =
                    dragOverEncounterIdx === idx &&
                    draggedEncounterIdx !== null &&
                    draggedEncounterIdx !== idx;
                  return (
                    <div
                      key={step.id}
                      role="button"
                      tabIndex={0}
                      draggable
                      onClick={() => setActiveEncounterIdx(idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveEncounterIdx(idx);
                        }
                      }}
                      onDragStart={(e) => {
                        setDraggedEncounterIdx(idx);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', String(idx));
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverEncounterIdx !== idx) {
                          setDragOverEncounterIdx(idx);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverEncounterIdx === idx) setDragOverEncounterIdx(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const from =
                          draggedEncounterIdx ?? Number(e.dataTransfer.getData('text/plain'));
                        if (Number.isInteger(from)) {
                          handleReorderEncounters(from, idx);
                        }
                        clearEncounterDrag();
                      }}
                      onDragEnd={clearEncounterDrag}
                      className={`group w-full text-left px-2 py-2 rounded-lg border transition cursor-grab active:cursor-grabbing flex items-center gap-2 ${
                        isDragging ? 'opacity-45' : ''
                      } ${
                        isDropTarget
                          ? 'border-[#c9a86a] bg-[#c9a86a]/10 ring-1 ring-[#c9a86a]/60'
                          : isSelected
                            ? 'bg-slate-900 border-slate-600'
                            : 'bg-slate-950/75 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <GripVertical className="h-3.5 w-3.5 text-slate-600 group-hover:text-slate-400 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-200 truncate">
                            #{step.stepNumber} {step.label}{' '}
                            <span className="font-mono text-[#e87a7a] font-normal">
                              ({formatNumber(step.result.defenderStartTroops)})
                            </span>
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${step.result.victory
                              ? 'bg-[#6e9e77]/15 text-[#90bd98]'
                              : 'bg-[#E53E3E]/15 text-[#e87a7a]'
                              }`}
                          >
                            {step.result.victory
                              ? `Win · ${step.result.totalAttacks}h`
                              : 'Defeat'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="text-slate-400">
                            {formatNumber(step.startAttackerTroops)} →{' '}
                            <strong
                              className={
                                step.result.attackerSurvivingTroops > 0
                                  ? 'text-[#86b1cf]'
                                  : 'text-[#e87a7a]'
                              }
                            >
                              {formatNumber(step.result.attackerSurvivingTroops)}
                            </strong>
                          </span>
                          <span className="text-slate-500">
                            -{formatNumber(step.result.attackerTroopsLost)}
                            {step.bleedLost > 0
                              ? ` · -${formatNumber(step.bleedLost)} poison`
                              : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            (() => {
              const isApplied = attTroops === singleResult.recommended150Troops;
              return (
                <button
                  type="button"
                  onClick={() => {
                    setAttTroops(singleResult.recommended150Troops);
                    setSelectedLiveArmyId('');
                  }}
                  title="Click to set Attacking Army troops to the 1.5× safe benchmark"
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-950/80 border text-xs transition cursor-pointer ${isApplied
                    ? 'border-[#5d8aa8]/45'
                    : 'border-slate-800 hover:border-[#5d8aa8]/55 hover:bg-slate-950'
                    }`}
                >
                  <span className="text-slate-400">1.5× Safe Benchmark</span>
                  <span className="inline-flex items-center gap-2 shrink-0">
                    <strong className="font-mono text-[#86b1cf]">
                      {formatNumber(singleResult.recommended150Troops)} troops
                    </strong>
                    {isApplied ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#5d8aa8]/15 text-[#86b1cf] border border-[#5d8aa8]/30">
                        <Check className="h-2.5 w-2.5" /> Set
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700/80">
                        Apply
                      </span>
                    )}
                  </span>
                </button>
              );
            })()
          )}

          {/* Toggle Attack-by-Attack Table (anchored to bottom when stretched) */}
          <div className="mt-auto pt-1">
            <button
              type="button"
              onClick={() => setShowCombatLog((v) => !v)}
              className="w-full py-2 px-3 rounded-lg bg-slate-950/80 border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-200 flex items-center justify-between gap-2 transition cursor-pointer"
            >
              <span className="truncate">
                {showCombatLog ? 'Hide' : 'Show'}{' '}
                {isMultiFight ? `Fight ${activeStep.stepNumber} ` : ''} Logs (
                {activeStep.result.logs.length}{' '}
                {activeStep.result.logs.length === 1 ? 'swing' : 'swings'})
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${showCombatLog ? 'rotate-180' : ''
                  }`}
              />
            </button>
          </div>
        </section>
      </div>

      {/* Full-Width Expandable Swing-by-Swing Table (3 Columns + Overkill) */}
      {showCombatLog && activeStep.result.logs.length > 0 && (
        <section className="rounded-xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-sm">
          <div className="px-3.5 sm:px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-display text-xs sm:text-sm font-bold tracking-wide text-slate-100">
                {isMultiFight
                  ? `Fight ${activeStep.stepNumber} (${activeStep.label}) · `
                  : ''}
                Attack-by-Attack Breakdown
              </h4>
              <span className="text-[11px] font-mono text-slate-400">
                {activeStep.result.logs.length}{' '}
                {activeStep.result.logs.length === 1 ? 'swing' : 'swings'}
              </span>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300">
                {activeStep.result.logs[0].strikeOrder}
              </span>
            </div>

            {isMultiFight && (
              <div className="flex flex-wrap items-center gap-1">
                {sequenceResult.steps.map((step, idx) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setActiveEncounterIdx(idx)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer transition ${idx === safeActiveIdx
                      ? 'bg-slate-800 border-slate-600 text-slate-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                  >
                    Fight {step.stepNumber}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/80 whitespace-nowrap">
                  <th className="py-2 px-3 sm:px-4 font-semibold w-12">#</th>
                  <th className="py-2 px-3 sm:px-4 font-semibold text-right text-[#86b1cf]">
                    Your Troops <span className="font-normal text-slate-500">(DMG taken)</span>
                  </th>
                  <th className="py-2 px-3 sm:px-4 font-semibold text-right text-[#e87a7a]">
                    Enemy Troops <span className="font-normal text-slate-500">(DMG dealt)</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {activeStep.result.logs.map((step) => (
                  <tr key={step.attackNumber} className="whitespace-nowrap">
                    <td className="py-2.5 px-3 sm:px-4 text-slate-500">{step.attackNumber}</td>
                    <td className="py-2.5 px-3 sm:px-4 text-right">
                      {step.attackerOverkill > 0 ? (
                        <span
                          title={`0 surviving · ${formatNumber(step.attackerOverkill)} overkill`}
                          className="text-[#F3D08A] font-semibold cursor-help"
                        >
                          -{formatNumber(step.attackerOverkill)}
                        </span>
                      ) : (
                        <span
                          className={
                            step.attackerEndTroops > 0
                              ? 'text-[#86b1cf] font-semibold'
                              : 'text-slate-500'
                          }
                        >
                          {formatNumber(step.attackerEndTroops)}
                        </span>
                      )}
                      <span
                        className={`ml-1.5 ${
                          step.defenderDamageDealt > 0 ? 'text-[#e87a7a]' : 'text-slate-600'
                        }`}
                      >
                        (-{formatNumber(step.defenderDamageDealt)})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-right">
                      {step.defenderOverkill > 0 ? (
                        <span
                          title={`0 surviving · ${formatNumber(step.defenderOverkill)} overkill`}
                          className="text-[#F3D08A] font-semibold cursor-help"
                        >
                          -{formatNumber(step.defenderOverkill)}
                        </span>
                      ) : (
                        <span
                          className={
                            step.defenderEndTroops > 0
                              ? 'text-[#e87a7a] font-semibold'
                              : 'text-slate-500'
                          }
                        >
                          {formatNumber(step.defenderEndTroops)}
                        </span>
                      )}
                      <span
                        className={`ml-1.5 ${
                          step.attackerDamageDealt > 0 ? 'text-[#86b1cf]' : 'text-slate-600'
                        }`}
                      >
                        (-{formatNumber(step.attackerDamageDealt)})
                      </span>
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
            className={`w-full px-3 py-2.5 rounded-xl border backdrop-blur shadow-xl flex items-center justify-between gap-2 text-xs transition cursor-pointer ${(isMultiFight ? sequenceResult.allVictory : singleResult.victory)
              ? 'bg-slate-900/95 border-[#6e9e77]/50 text-slate-100'
              : 'bg-slate-900/95 border-[#E53E3E]/50 text-slate-100'
              }`}
          >
            <span className="inline-flex items-center gap-1.5 font-bold min-w-0">
              {(isMultiFight ? sequenceResult.allVictory : singleResult.victory) ? (
                <CheckCircle2 className="h-4 w-4 text-[#90bd98] shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[#e87a7a] shrink-0" />
              )}
              <span className="truncate">
                {isMultiFight
                  ? sequenceResult.allVictory
                    ? `All ${sequenceResult.totalSteps} Won · ${sequenceResult.totalAttacks} hits`
                    : `${sequenceResult.clearedCount}/${sequenceResult.totalSteps} Cleared`
                  : singleResult.victory
                    ? `Win · ${singleResult.totalAttacks} ${singleResult.totalAttacks === 1 ? 'hit' : 'hits'
                    }`
                    : `Defeat · ${singleResult.totalAttacks} ${singleResult.totalAttacks === 1 ? 'hit' : 'hits'
                    }`}
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 font-mono shrink-0">
              <span
                className={`font-bold ${(isMultiFight ? sequenceResult.allVictory : singleResult.victory)
                  ? 'text-[#86b1cf]'
                  : 'text-[#e87a7a]'
                  }`}
              >
                {formatNumber(
                  isMultiFight
                    ? sequenceResult.finalSurvivingTroops
                    : singleResult.attackerSurvivingTroops
                )}
              </span>
              <span className="text-[11px] text-slate-400">
                (-
                {(isMultiFight
                  ? sequenceResult.totalLossPct
                  : singleResult.attackerLossPct
                ).toFixed(0)}
                %)
              </span>
              <ArrowDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
