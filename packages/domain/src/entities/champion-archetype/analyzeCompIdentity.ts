import { z } from 'zod';
import { DomainError } from '../shared/index.ts';
import { CHAMPION_ARCHETYPE_POLICY } from './policy.ts';
import { resolveChampionArchetypeId } from './resolveArchetype.ts';
import {
  type ChampionArchetypeId,
  type CompIdentityResult,
  type CompPrimaryStyleId,
  type CompSlotInput,
  type CompTagId,
  compSlotInputSchema,
} from './schema.ts';

const FRONTLINE_IDS: ReadonlySet<ChampionArchetypeId> = new Set([
  'top_tank',
  'jug_tank',
  'sup_tank',
  'top_split',
  'jug_bruiser',
]);
const ENGAGE_IDS: ReadonlySet<ChampionArchetypeId> = new Set([
  'top_tank',
  'jug_tank',
  'sup_tank',
  'sup_catcher',
  'jug_bruiser',
  'mid_roam',
  'adc_utility',
]);
const SCALING_CARRY_IDS: ReadonlySet<ChampionArchetypeId> = new Set([
  'adc_hyper',
  'mid_mage',
  'jug_carry',
  'top_ranged',
]);
const SPLIT_IDS: ReadonlySet<ChampionArchetypeId> = new Set(['top_split', 'mid_assassin']);
const LANE_PRESSURE_IDS: ReadonlySet<ChampionArchetypeId> = new Set([
  'adc_lane',
  'sup_mage',
  'top_ranged',
  'jug_bruiser',
]);

interface CompRoleCounts {
  frontlineCount: number;
  engageCount: number;
  scalingCarryCount: number;
  splitCount: number;
  enchanterCount: number;
  lanePressureCount: number;
}

const compSlotsArraySchema = z.array(compSlotInputSchema);

export function parseCompSlots(slots: readonly CompSlotInput[]): CompSlotInput[] {
  const parsed = compSlotsArraySchema.safeParse(slots);
  if (!parsed.success) {
    throw new DomainError('INVALID_INPUT', '조합 슬롯 입력이 스키마와 일치하지 않습니다.', {
      details: { issues: parsed.error.issues },
    });
  }
  return parsed.data;
}

function countCompRoles(archetypeIds: readonly ChampionArchetypeId[]): CompRoleCounts {
  let frontlineCount = 0;
  let engageCount = 0;
  let scalingCarryCount = 0;
  let splitCount = 0;
  let enchanterCount = 0;
  let lanePressureCount = 0;

  for (const id of archetypeIds) {
    if (FRONTLINE_IDS.has(id)) frontlineCount += 1;
    if (ENGAGE_IDS.has(id)) engageCount += 1;
    if (SCALING_CARRY_IDS.has(id)) scalingCarryCount += 1;
    if (SPLIT_IDS.has(id)) splitCount += 1;
    if (id === 'sup_enchanter') enchanterCount += 1;
    if (LANE_PRESSURE_IDS.has(id)) lanePressureCount += 1;
  }

  return {
    frontlineCount,
    engageCount,
    scalingCarryCount,
    splitCount,
    enchanterCount,
    lanePressureCount,
  };
}

function deriveCompTagIds(c: CompRoleCounts): CompTagId[] {
  const t = CHAMPION_ARCHETYPE_POLICY.identityThresholds;
  const tags: CompTagId[] = [];
  if (c.engageCount >= t.strongEngageMin) tags.push('strong_engage');
  tags.push(c.frontlineCount >= t.solidFrontlineMin ? 'solid_frontline' : 'thin_frontline');
  if (c.scalingCarryCount >= t.scalingCarryMin) tags.push('late_teamfight');
  if (c.enchanterCount >= 1 && c.scalingCarryCount >= 1) tags.push('protect_carry');
  if (c.splitCount >= t.splitMin) tags.push('split_131');
  if (c.lanePressureCount >= t.lanePressureMin) tags.push('early_lane_prio');
  return tags;
}

function derivePrimaryStyleId(c: CompRoleCounts): CompPrimaryStyleId {
  const t = CHAMPION_ARCHETYPE_POLICY.identityThresholds;
  if (c.engageCount >= t.strongEngageMin && c.frontlineCount >= t.solidFrontlineMin) {
    return 'hard_engage';
  }
  if (c.enchanterCount >= 1 && c.scalingCarryCount >= t.scalingCarryMin) {
    return 'protect_carry';
  }
  if (c.splitCount >= t.splitMin) return 'split_pick';
  if (c.lanePressureCount >= t.lanePressureMin) return 'early_snowball';
  if (c.frontlineCount <= t.thinFrontlineMax) return 'poke_kite_thin_front';
  return 'balanced';
}

export function analyzeCompIdentity(slots: readonly CompSlotInput[]): CompIdentityResult {
  const validSlots = parseCompSlots(slots);
  if (validSlots.length === 0) {
    return {
      primaryStyleId: 'balanced',
      tagIds: [],
      frontlineCount: 0,
      engageCount: 0,
      scalingCarryCount: 0,
      splitCount: 0,
      enchanterCount: 0,
      lanePressureCount: 0,
    };
  }

  const archetypeIds = validSlots.map((s) => resolveChampionArchetypeId(s.championName, s.role));
  const counts = countCompRoles(archetypeIds);

  return {
    primaryStyleId: derivePrimaryStyleId(counts),
    tagIds: deriveCompTagIds(counts),
    ...counts,
  };
}
