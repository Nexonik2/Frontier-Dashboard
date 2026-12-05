import {
  ANTIDOTE_BLEED_SAVED_PER_TIER,
  DEEP_BASE_BLEED_PER_TICK,
  VITRIOL_BLEED_SAVED_PER_TICK,
} from './parsers';

export type PlayerUnitType = 'Knight' | 'Archer' | 'Scout';
export type SimUnitType = PlayerUnitType | 'BeastMelee' | 'BeastRanged';
export type CombatMark = 'Melee' | 'Ranged';

export interface SimCombatOaths {
  power: boolean; // +20% battle damage dealt (bit 11)
  giants: boolean; // -15% battle damage taken (bit 0)
  protection: boolean; // -25% damage taken while guarding a Deep site (bit 10)
  twins: boolean; // +30% of largest adjacent own army's damage against target (bit 4)
}

export interface SimAttackerInput {
  unit: PlayerUnitType;
  troops: number;
  oaths: SimCombatOaths;
  adjacentAllyTroops: number;
  adjacentAllyUnit: PlayerUnitType;
  bladeBonusPct: number;
  wardReductionPct: number;
}

export interface SimDefenderInput {
  mode: 'structure' | 'beast';
  unit: SimUnitType;
  troops: number;
  oaths: SimCombatOaths;
  bladeBonusPct: number;
  wardReductionPct: number;
  isBeastWorldBane?: boolean; // Blood Moon: +50% PvE beast strength
}

export interface AttackLogStep {
  attackNumber: number;
  strikeOrder: 'Attacker First' | 'Defender First' | 'Simultaneous';
  attackerDamageDealt: number;
  defenderDamageDealt: number;
  attackerOverkill: number;
  defenderOverkill: number;
  attackerEndTroops: number;
  defenderEndTroops: number;
}

export interface BattleSimulationResult {
  victory: boolean;
  attackerStartTroops: number;
  attackerSurvivingTroops: number;
  attackerTroopsLost: number;
  attackerLossPct: number;
  defenderStartTroops: number;
  defenderSurvivingTroops: number;
  defenderTroopsLost: number;
  totalAttacks: number;
  recommended150Troops: number;
  logs: AttackLogStep[];
}

export interface EncounterStepInput {
  id: string;
  label?: string;
  defender: SimDefenderInput;
  deepTicksBefore?: number;
}

export interface EncounterStepResult {
  id: string;
  stepNumber: number;
  label: string;
  bleedTicksBefore: number;
  bleedLost: number;
  startAttackerTroops: number;
  result: BattleSimulationResult;
}

export interface BattleSequenceResult {
  allVictory: boolean;
  clearedCount: number;
  totalSteps: number;
  initialAttackerTroops: number;
  finalSurvivingTroops: number;
  totalTroopsLost: number;
  totalLossPct: number;
  totalBleedLost: number;
  totalDefenderStartTroops: number;
  totalDefenderDefeatedTroops: number;
  totalAttacks: number;
  steps: EncounterStepResult[];
}

export const DEFAULT_SIM_OATHS: SimCombatOaths = {
  power: false,
  giants: false,
  protection: false,
  twins: false,
};

export function oathsMaskToSimOaths(mask: number): SimCombatOaths {
  return {
    giants: (mask & (1 << 0)) !== 0,
    twins: (mask & (1 << 4)) !== 0,
    protection: (mask & (1 << 10)) !== 0,
    power: (mask & (1 << 11)) !== 0,
  };
}

export function getUnitMark(unit: SimUnitType): CombatMark {
  if (unit === 'Archer' || unit === 'BeastRanged') return 'Ranged';
  return 'Melee';
}

/**
 * Release 38 (Season 1) unit base damage multipliers:
 * - Knights & PvE Beasts: 1.00x
 * - Archers (formerly Crossbowmen): 0.85x (strikes first vs. Melee)
 * - Scouts (raw enum Paladin): 0.70x
 */
export function getUnitBaseDamageMultiplier(unit: SimUnitType): number {
  if (unit === 'Archer') return 0.85;
  if (unit === 'Scout') return 0.70;
  return 1.0;
}

export function getUnitDisplayName(unit: SimUnitType): string {
  switch (unit) {
    case 'Knight':
      return 'Knights';
    case 'Archer':
      return 'Archers';
    case 'Scout':
      return 'Scouts';
    case 'BeastMelee':
      return 'Melee Beast';
    case 'BeastRanged':
      return 'Ranged Beast';
  }
}

/**
 * Computes net Deep poison attrition per 2-minute tick:
 * 200 base - 50 (Vitriol Oath) - 10 * Antidote relic tier.
 */
export function calcDeepBleedPerTick(params: {
  hasVitriol?: boolean;
  antidoteTier?: number;
}): number {
  const vitriolSaved = params.hasVitriol ? VITRIOL_BLEED_SAVED_PER_TICK : 0;
  const antidoteSaved =
    Math.max(0, Math.floor(params.antidoteTier ?? 0)) * ANTIDOTE_BLEED_SAVED_PER_TIER;
  return Math.max(0, DEEP_BASE_BLEED_PER_TICK - vitriolSaved - antidoteSaved);
}

function calcStrikeDamage(params: {
  strikerTroops: number;
  combinedTroops: number;
  strikerUnit: SimUnitType;
  strikerOaths: SimCombatOaths;
  strikerBladePct: number;
  twinsBonusDamage: number;
  beastBaneMultiplier: number;
  targetUnit: SimUnitType;
  targetIsDeepGuard: boolean;
  targetOaths: SimCombatOaths;
  targetWardPct: number;
}): number {
  if (params.strikerTroops <= 0 || params.combinedTroops <= 0) return 0;

  // Base damage: 2 * troops / (both sides' troops)^0.2
  const baseDamage =
    (2 * params.strikerTroops) / Math.pow(params.combinedTroops, 0.2);

  // 1. Troop kind multiplier (Knights & Beasts = 1.00, Archers = 0.85, Scouts = 0.70)
  const unitMult = getUnitBaseDamageMultiplier(params.strikerUnit);

  // 2. Offensive modifiers (Blade relic + Power Oath + Blood Moon if PvE beast)
  const bladeMult = 1 + Math.max(0, params.strikerBladePct) / 100;
  const powerMult = params.strikerOaths.power ? 1.2 : 1.0;

  const outgoing =
    baseDamage * unitMult * bladeMult * powerMult * params.beastBaneMultiplier +
    params.twinsBonusDamage;

  // 3. Defensive modifiers
  // Release 38: Knights guarding a Deep site take 90% damage (-10% reduction; wild beasts never get this)
  const deepKnightGuardMult =
    params.targetIsDeepGuard && params.targetUnit === 'Knight' ? 0.90 : 1.0;
  const wardMult = Math.max(0.1, 1 - Math.max(0, params.targetWardPct) / 100);
  const giantsMult = params.targetOaths.giants ? 0.85 : 1.0;
  const protectionMult =
    params.targetIsDeepGuard && params.targetOaths.protection ? 0.75 : 1.0;

  const finalDamage =
    outgoing * deepKnightGuardMult * wardMult * giantsMult * protectionMult;

  return Math.max(0, Math.round(finalDamage));
}

export function simulateBattle(
  attacker: SimAttackerInput,
  defender: SimDefenderInput
): BattleSimulationResult {
  const startAttackerTroops = Math.max(0, Math.round(attacker.troops));
  const startDefenderTroops = Math.max(0, Math.round(defender.troops));

  let curAttTroops = startAttackerTroops;
  let curDefTroops = startDefenderTroops;

  const isDeepStructure = defender.mode === 'structure';
  const effectiveDefUnit: SimUnitType =
    defender.mode === 'beast'
      ? defender.unit === 'BeastRanged'
        ? 'BeastRanged'
        : 'BeastMelee'
      : defender.unit === 'Archer' || defender.unit === 'Scout'
        ? defender.unit
        : 'Knight';

  const attackerMark = getUnitMark(attacker.unit);
  const defenderMark = getUnitMark(effectiveDefUnit);
  const beastMult =
    defender.mode === 'beast' && defender.isBeastWorldBane ? 1.5 : 1.0;

  let strikeOrder: AttackLogStep['strikeOrder'] = 'Simultaneous';
  if (attackerMark === 'Ranged' && defenderMark === 'Melee') {
    strikeOrder = 'Attacker First';
  } else if (attackerMark === 'Melee' && defenderMark === 'Ranged') {
    strikeOrder = 'Defender First';
  }

  const logs: AttackLogStep[] = [];
  let totalAttacks = 0;

  while (curAttTroops > 0 && curDefTroops > 0 && totalAttacks < 100) {
    totalAttacks += 1;
    const attBefore = curAttTroops;
    const defBefore = curDefTroops;
    const combinedTroops = attBefore + defBefore;

    // Twins Oath: adds +30% of largest adjacent own army's base damage against the target
    let twinsBonus = 0;
    if (attacker.oaths.twins && attacker.adjacentAllyTroops > 0) {
      const allyBase =
        (2 * attacker.adjacentAllyTroops) /
        Math.pow(attacker.adjacentAllyTroops + defBefore, 0.2);
      twinsBonus = 0.3 * allyBase * getUnitBaseDamageMultiplier(attacker.adjacentAllyUnit);
    }

    let attDamageDealt = 0;
    let defDamageDealt = 0;

    if (strikeOrder === 'Attacker First') {
      attDamageDealt = calcStrikeDamage({
        strikerTroops: attBefore,
        combinedTroops,
        strikerUnit: attacker.unit,
        strikerOaths: attacker.oaths,
        strikerBladePct: attacker.bladeBonusPct,
        twinsBonusDamage: twinsBonus,
        beastBaneMultiplier: 1.0,
        targetUnit: effectiveDefUnit,
        targetIsDeepGuard: isDeepStructure,
        targetOaths: isDeepStructure ? defender.oaths : DEFAULT_SIM_OATHS,
        targetWardPct: isDeepStructure ? defender.wardReductionPct : 0,
      });

      curDefTroops = Math.max(0, defBefore - attDamageDealt);

      if (curDefTroops > 0) {
        defDamageDealt = calcStrikeDamage({
          strikerTroops: curDefTroops,
          combinedTroops,
          strikerUnit: effectiveDefUnit,
          strikerOaths: isDeepStructure ? defender.oaths : DEFAULT_SIM_OATHS,
          strikerBladePct: isDeepStructure ? defender.bladeBonusPct : 0,
          twinsBonusDamage: 0,
          beastBaneMultiplier: beastMult,
          targetUnit: attacker.unit,
          targetIsDeepGuard: false,
          targetOaths: attacker.oaths,
          targetWardPct: attacker.wardReductionPct,
        });
        curAttTroops = Math.max(0, attBefore - defDamageDealt);
      }
    } else if (strikeOrder === 'Defender First') {
      defDamageDealt = calcStrikeDamage({
        strikerTroops: defBefore,
        combinedTroops,
        strikerUnit: effectiveDefUnit,
        strikerOaths: isDeepStructure ? defender.oaths : DEFAULT_SIM_OATHS,
        strikerBladePct: isDeepStructure ? defender.bladeBonusPct : 0,
        twinsBonusDamage: 0,
        beastBaneMultiplier: beastMult,
        targetUnit: attacker.unit,
        targetIsDeepGuard: false,
        targetOaths: attacker.oaths,
        targetWardPct: attacker.wardReductionPct,
      });

      curAttTroops = Math.max(0, attBefore - defDamageDealt);

      if (curAttTroops > 0) {
        attDamageDealt = calcStrikeDamage({
          strikerTroops: curAttTroops,
          combinedTroops,
          strikerUnit: attacker.unit,
          strikerOaths: attacker.oaths,
          strikerBladePct: attacker.bladeBonusPct,
          twinsBonusDamage: twinsBonus,
          beastBaneMultiplier: 1.0,
          targetUnit: effectiveDefUnit,
          targetIsDeepGuard: isDeepStructure,
          targetOaths: isDeepStructure ? defender.oaths : DEFAULT_SIM_OATHS,
          targetWardPct: isDeepStructure ? defender.wardReductionPct : 0,
        });
        curDefTroops = Math.max(0, defBefore - attDamageDealt);
      }
    } else {
      attDamageDealt = calcStrikeDamage({
        strikerTroops: attBefore,
        combinedTroops,
        strikerUnit: attacker.unit,
        strikerOaths: attacker.oaths,
        strikerBladePct: attacker.bladeBonusPct,
        twinsBonusDamage: twinsBonus,
        beastBaneMultiplier: 1.0,
        targetUnit: effectiveDefUnit,
        targetIsDeepGuard: isDeepStructure,
        targetOaths: isDeepStructure ? defender.oaths : DEFAULT_SIM_OATHS,
        targetWardPct: isDeepStructure ? defender.wardReductionPct : 0,
      });

      defDamageDealt = calcStrikeDamage({
        strikerTroops: defBefore,
        combinedTroops,
        strikerUnit: effectiveDefUnit,
        strikerOaths: isDeepStructure ? defender.oaths : DEFAULT_SIM_OATHS,
        strikerBladePct: isDeepStructure ? defender.bladeBonusPct : 0,
        twinsBonusDamage: 0,
        beastBaneMultiplier: beastMult,
        targetUnit: attacker.unit,
        targetIsDeepGuard: false,
        targetOaths: attacker.oaths,
        targetWardPct: attacker.wardReductionPct,
      });

      curDefTroops = Math.max(0, defBefore - attDamageDealt);
      curAttTroops = Math.max(0, attBefore - defDamageDealt);
    }

    const attackerOverkill =
      defDamageDealt > attBefore ? defDamageDealt - attBefore : 0;
    const defenderOverkill =
      attDamageDealt > defBefore ? attDamageDealt - defBefore : 0;

    logs.push({
      attackNumber: totalAttacks,
      strikeOrder,
      attackerDamageDealt: attDamageDealt,
      defenderDamageDealt: defDamageDealt,
      attackerOverkill,
      defenderOverkill,
      attackerEndTroops: curAttTroops,
      defenderEndTroops: curDefTroops,
    });
  }

  const victory =
    startDefenderTroops > 0 && curDefTroops === 0 && curAttTroops > 0;
  const attackerLost = startAttackerTroops - curAttTroops;
  const attackerLossPct =
    startAttackerTroops > 0 ? (attackerLost / startAttackerTroops) * 100 : 0;

  return {
    victory,
    attackerStartTroops: startAttackerTroops,
    attackerSurvivingTroops: curAttTroops,
    attackerTroopsLost: attackerLost,
    attackerLossPct,
    defenderStartTroops: startDefenderTroops,
    defenderSurvivingTroops: curDefTroops,
    defenderTroopsLost: startDefenderTroops - curDefTroops,
    totalAttacks,
    recommended150Troops: Math.ceil(startDefenderTroops * 1.5),
    logs,
  };
}

export function simulateBattleSequence(
  attacker: SimAttackerInput,
  encounters: EncounterStepInput[],
  bleedPerTick = 0
): BattleSequenceResult {
  const initialTroops = Math.max(0, Math.round(attacker.troops));
  let curTroops = initialTroops;
  let clearedCount = 0;
  let totalBleedLost = 0;
  let totalDefenderStartTroops = 0;
  let totalDefenderDefeatedTroops = 0;
  let totalAttacks = 0;

  const steps: EncounterStepResult[] = encounters.map((enc, idx) => {
    const ticks = Math.max(0, Math.floor(enc.deepTicksBefore ?? 0));
    const bleedLost =
      idx > 0 && curTroops > 0 && ticks > 0 && bleedPerTick > 0
        ? Math.min(curTroops, ticks * bleedPerTick)
        : 0;
    curTroops = Math.max(0, curTroops - bleedLost);
    totalBleedLost += bleedLost;

    const startAttackerTroops = curTroops;
    const res = simulateBattle(
      {
        ...attacker,
        troops: startAttackerTroops,
      },
      enc.defender
    );

    if (res.victory) {
      clearedCount += 1;
    }

    curTroops = res.attackerSurvivingTroops;
    totalDefenderStartTroops += res.defenderStartTroops;
    totalDefenderDefeatedTroops += res.defenderTroopsLost;
    totalAttacks += res.totalAttacks;

    return {
      id: enc.id,
      stepNumber: idx + 1,
      label: enc.label?.trim() || getUnitDisplayName(enc.defender.unit),
      bleedTicksBefore: ticks,
      bleedLost,
      startAttackerTroops,
      result: res,
    };
  });

  const totalTroopsLost = initialTroops - curTroops;
  const totalLossPct =
    initialTroops > 0 ? (totalTroopsLost / initialTroops) * 100 : 0;

  return {
    allVictory: encounters.length > 0 && clearedCount === encounters.length,
    clearedCount,
    totalSteps: encounters.length,
    initialAttackerTroops: initialTroops,
    finalSurvivingTroops: curTroops,
    totalTroopsLost,
    totalLossPct,
    totalBleedLost,
    totalDefenderStartTroops,
    totalDefenderDefeatedTroops,
    totalAttacks,
    steps,
  };
}