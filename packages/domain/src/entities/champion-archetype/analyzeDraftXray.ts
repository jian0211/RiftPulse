import { clampNumber, type RoleId } from '../shared/index.ts';
import { analyzeCompIdentity, parseCompSlots } from './analyzeCompIdentity.ts';
import { normalizeChampionKey } from './championCatalog.ts';
import { EARLY_SPIKE_SET, LATE_SCALING_SET, LONG_RANGE_POKE_SET } from './draftProfileSets.ts';
import { CHAMPION_ARCHETYPE_POLICY } from './policy.ts';
import { resolveChampionArchetypeId, resolveChampionDamageType } from './resolveArchetype.ts';
import type {
  ChampionArchetypeId,
  ClockVerdictId,
  CompBottleneckId,
  CompIdentityResult,
  CompSlotInput,
  DamageProfileType,
  DamageSkewType,
  DraftXRayResult,
  ExecutionDifficulty,
  GoldenWindowId,
  SidePowerCurve,
  SideXRayAxes,
  SideXRayResult,
} from './schema.ts';

const EARLY_ARCH_IDS: ReadonlySet<ChampionArchetypeId> = new Set([
  'adc_lane',
  'sup_mage',
  'jug_bruiser',
]);
const LATE_ARCH_IDS: ReadonlySet<ChampionArchetypeId> = new Set([
  'adc_hyper',
  'top_tank',
  'sup_enchanter',
]);
const RANGE_ARCH_IDS: ReadonlySet<ChampionArchetypeId> = new Set([
  'sup_mage',
  'mid_mage',
  'top_ranged',
  'adc_utility',
]);
const HARD_ENGAGE_IDS: ReadonlySet<ChampionArchetypeId> = new Set([
  'top_tank',
  'jug_tank',
  'sup_tank',
  'sup_catcher',
]);
const ASSASSIN_SPLIT_IDS: ReadonlySet<ChampionArchetypeId> = new Set([
  'mid_assassin',
  'top_split',
  'jug_carry',
]);

interface ResolvedSlot {
  role: RoleId;
  key: string;
  archId: ChampionArchetypeId;
  dmg: DamageProfileType;
}

function clampScore(value: number): number {
  const { min, max } = CHAMPION_ARCHETYPE_POLICY.scoreClamp;
  return clampNumber(Math.round(value), min, max);
}

function roleDamageWeight(role: RoleId, archId: ChampionArchetypeId): number {
  const w = CHAMPION_ARCHETYPE_POLICY.damageWeights;
  if (role === 'ADC' || role === 'MID') return w.carry;
  if (role === 'TOP' || role === 'JUG') return w.soloOrJungle;
  return archId === 'sup_mage' ? w.mageSupport : w.otherSupport;
}

function computeDamageShare(items: readonly ResolvedSlot[]): {
  adShare: number;
  apShare: number;
  damageSkew: DamageSkewType;
} {
  let adWeight = 0;
  let apWeight = 0;

  for (const item of items) {
    const weight = roleDamageWeight(item.role, item.archId);
    if (item.dmg === 'AD') {
      adWeight += weight;
    } else if (item.dmg === 'AP') {
      apWeight += weight;
    } else {
      adWeight += weight * 0.5;
      apWeight += weight * 0.5;
    }
  }

  const totalWeight = Math.max(0.1, adWeight + apWeight);
  const adShare = Math.round((adWeight / totalWeight) * 100);
  const apShare = 100 - adShare;
  const skewMin = CHAMPION_ARCHETYPE_POLICY.damageSkewMinPct;
  const damageSkew: DamageSkewType =
    adShare >= skewMin ? 'ad_heavy' : apShare >= skewMin ? 'ap_heavy' : 'balanced';

  return { adShare, apShare, damageSkew };
}

function evaluateGoldenWindow(curve: SidePowerCurve): GoldenWindowId {
  const diffMin = CHAMPION_ARCHETYPE_POLICY.goldenWindowDiffMin;
  if (curve.early - curve.late >= diffMin) return 'early_snowball';
  if (curve.late - curve.early >= diffMin) return 'late_scaling';
  if (curve.mid >= curve.early && curve.mid >= curve.late) return 'mid_spike';
  return 'balanced';
}

function evaluateDifficultyAndBottlenecks(
  identity: CompIdentityResult,
  axes: SideXRayAxes,
  curve: SidePowerCurve,
  damageSkew: DamageSkewType,
  hardEngageHits: number,
  assassinSplitHits: number
): { executionDifficulty: ExecutionDifficulty; bottleneckIds: CompBottleneckId[] } {
  const d = CHAMPION_ARCHETYPE_POLICY.difficulty;
  const thinFront =
    identity.frontlineCount <= CHAMPION_ARCHETYPE_POLICY.identityThresholds.thinFrontlineMax;

  let score = 0;
  if (thinFront) score += 2;
  if (hardEngageHits === 0) score += 2;
  if (assassinSplitHits >= 2) score += 1;
  if (curve.early - curve.late >= d.earlySnowballDiffMin) score += 1;
  if (damageSkew !== 'balanced') score += 1;

  const executionDifficulty: ExecutionDifficulty =
    score >= d.highMinScore ? 'high' : score >= d.mediumMinScore ? 'medium' : 'low';

  const bottleneckIds: CompBottleneckId[] = [];
  if (thinFront) bottleneckIds.push('thin_frontline');
  if (hardEngageHits === 0) bottleneckIds.push('no_hard_engage');
  if (damageSkew === 'ad_heavy') bottleneckIds.push('ad_heavy');
  if (damageSkew === 'ap_heavy') bottleneckIds.push('ap_heavy');
  if (axes.rangePoke <= d.lowRangePokeMax && axes.engage <= d.lowEngageMax) {
    bottleneckIds.push('low_range_and_engage');
  }

  return { executionDifficulty, bottleneckIds };
}

function computeSideXRay(slots: readonly CompSlotInput[]): SideXRayResult {
  const validSlots = parseCompSlots(slots);
  const identity = analyzeCompIdentity(validSlots);

  if (validSlots.length === 0) {
    const min = CHAMPION_ARCHETYPE_POLICY.scoreClamp.min;
    return {
      slotCount: 0,
      adShare: 0,
      apShare: 0,
      damageSkew: 'balanced',
      axes: {
        lanePrio: min,
        frontline: min,
        engage: min,
        teamfightDps: min,
        rangePoke: min,
        scaling: min,
      },
      powerCurve: { early: min, mid: min, late: min },
      goldenWindowId: 'balanced',
      executionDifficulty: 'low',
      bottleneckIds: [],
      identity,
    };
  }

  const items: ResolvedSlot[] = validSlots.map((s) => ({
    role: s.role,
    key: normalizeChampionKey(s.championName),
    archId: resolveChampionArchetypeId(s.championName, s.role),
    dmg: resolveChampionDamageType(s.championName, s.role),
  }));

  const { adShare, apShare, damageSkew } = computeDamageShare(items);

  const earlyHits = items.filter(
    (a) => EARLY_SPIKE_SET.has(a.key) || EARLY_ARCH_IDS.has(a.archId)
  ).length;
  const lateHits = items.filter(
    (a) => LATE_SCALING_SET.has(a.key) || LATE_ARCH_IDS.has(a.archId)
  ).length;
  const rangeHits = items.filter(
    (a) => LONG_RANGE_POKE_SET.has(a.key) || RANGE_ARCH_IDS.has(a.archId)
  ).length;
  const hardEngageHits = items.filter((a) => HARD_ENGAGE_IDS.has(a.archId)).length;
  const assassinSplitHits = items.filter((a) => ASSASSIN_SPLIT_IDS.has(a.archId)).length;

  const axes: SideXRayAxes = {
    lanePrio: clampScore(42 + earlyHits * 11 + rangeHits * 4),
    frontline: clampScore(26 + identity.frontlineCount * 22 + (hardEngageHits >= 2 ? 6 : 0)),
    engage: clampScore(28 + identity.engageCount * 16 + hardEngageHits * 8),
    teamfightDps: clampScore(44 + identity.scalingCarryCount * 14 + identity.enchanterCount * 10),
    rangePoke: clampScore(30 + rangeHits * 14),
    scaling: clampScore(36 + lateHits * 13 + identity.scalingCarryCount * 6 - earlyHits * 2),
  };

  const powerCurve: SidePowerCurve = {
    early: clampScore(44 + earlyHits * 11 - lateHits * 3),
    mid: clampScore(50 + identity.engageCount * 7 + earlyHits * 4 + lateHits * 3),
    late: clampScore(38 + lateHits * 13 + identity.scalingCarryCount * 7 - earlyHits * 3),
  };

  const goldenWindowId = evaluateGoldenWindow(powerCurve);
  const { executionDifficulty, bottleneckIds } = evaluateDifficultyAndBottlenecks(
    identity,
    axes,
    powerCurve,
    damageSkew,
    hardEngageHits,
    assassinSplitHits
  );

  return {
    slotCount: validSlots.length,
    adShare,
    apShare,
    damageSkew,
    axes,
    powerCurve,
    goldenWindowId,
    executionDifficulty,
    bottleneckIds,
    identity,
  };
}

function evaluateClockVerdict(ally: SideXRayResult, enemy: SideXRayResult | null): ClockVerdictId {
  if (!enemy) return 'no_enemy';
  const { strongDiffMin, slightDiffMin } = CHAMPION_ARCHETYPE_POLICY.clockVerdict;
  const earlyDiff = ally.powerCurve.early - enemy.powerCurve.early;
  const lateDiff = ally.powerCurve.late - enemy.powerCurve.late;
  const midDiff = ally.powerCurve.mid - enemy.powerCurve.mid;

  if (earlyDiff >= strongDiffMin && lateDiff <= -strongDiffMin) return 'we_must_snowball';
  if (lateDiff >= strongDiffMin && earlyDiff <= -strongDiffMin) return 'time_is_on_our_side';
  if (midDiff >= strongDiffMin) return 'mid_game_decider';
  if (lateDiff >= slightDiffMin) return 'slight_late_edge';
  if (earlyDiff >= slightDiffMin) return 'slight_early_edge';
  return 'even_execution_match';
}

export function analyzeDraftXRay(
  allySlots: readonly CompSlotInput[],
  enemySlots?: readonly CompSlotInput[]
): DraftXRayResult {
  const ally = computeSideXRay(allySlots);
  const enemy = enemySlots && enemySlots.length > 0 ? computeSideXRay(enemySlots) : null;

  return {
    ally,
    enemy,
    clockVerdictId: evaluateClockVerdict(ally, enemy),
  };
}
