import { DomainError, type RoleId, roleIdSchema } from '../shared/index.ts';
import {
  ADC_LANE_SET,
  ADC_UTILITY_SET,
  JUG_CARRY_SET,
  JUG_TANK_SET,
  MID_ASSASSIN_SET,
  MID_ROAM_SET,
  normalizeChampionKey,
  SUP_CATCHER_SET,
  SUP_ENCHANTER_SET,
  SUP_MAGE_SET,
  TOP_RANGED_SET,
  TOP_TANK_SET,
} from './championCatalog.ts';
import { AD_MID_CHAMPIONS_SET, AP_CHAMPIONS_SET, MIXED_CHAMPIONS_SET } from './draftProfileSets.ts';
import { CHAMPION_ARCHETYPE_POLICY } from './policy.ts';
import {
  type ArchetypeRadarScore,
  type ChampionArchetypeId,
  championArchetypeIdSchema,
  type DamageProfileType,
  RADAR_AXIS_IDS,
} from './schema.ts';

function parseRole(role: RoleId): RoleId {
  const parsed = roleIdSchema.safeParse(role);
  if (!parsed.success) {
    throw new DomainError('INVALID_INPUT', `유효하지 않은 포지션(role)입니다: ${String(role)}`, {
      details: { issues: parsed.error.issues },
    });
  }
  return parsed.data;
}

function resolveSupportArchetype(key: string): ChampionArchetypeId {
  if (SUP_ENCHANTER_SET.has(key)) return 'sup_enchanter';
  if (SUP_CATCHER_SET.has(key)) return 'sup_catcher';
  if (SUP_MAGE_SET.has(key)) return 'sup_mage';
  return 'sup_tank';
}

function resolveJungleArchetype(key: string): ChampionArchetypeId {
  if (JUG_TANK_SET.has(key)) return 'jug_tank';
  if (JUG_CARRY_SET.has(key)) return 'jug_carry';
  return 'jug_bruiser';
}

function resolveTopArchetype(key: string): ChampionArchetypeId {
  if (TOP_TANK_SET.has(key)) return 'top_tank';
  if (TOP_RANGED_SET.has(key)) return 'top_ranged';
  return 'top_split';
}

function resolveMidArchetype(key: string): ChampionArchetypeId {
  if (MID_ASSASSIN_SET.has(key)) return 'mid_assassin';
  if (MID_ROAM_SET.has(key)) return 'mid_roam';
  return 'mid_mage';
}

function resolveAdcArchetype(key: string): ChampionArchetypeId {
  if (ADC_UTILITY_SET.has(key)) return 'adc_utility';
  if (ADC_LANE_SET.has(key)) return 'adc_lane';
  return 'adc_hyper';
}

export function resolveChampionArchetypeId(
  championName: string,
  role: RoleId
): ChampionArchetypeId {
  const validRole = parseRole(role);
  const key = normalizeChampionKey(championName);

  switch (validRole) {
    case 'SUP':
      return resolveSupportArchetype(key);
    case 'JUG':
      return resolveJungleArchetype(key);
    case 'TOP':
      return resolveTopArchetype(key);
    case 'MID':
      return resolveMidArchetype(key);
    case 'ADC':
      return resolveAdcArchetype(key);
    default: {
      const exhaustive: never = validRole;
      throw new Error(`Unhandled RoleId: ${String(exhaustive)}`);
    }
  }
}

export function resolveChampionDamageType(championName: string, role: RoleId): DamageProfileType {
  const validRole = parseRole(role);
  const key = normalizeChampionKey(championName);

  if (MIXED_CHAMPIONS_SET.has(key)) return 'MIXED';
  if (AP_CHAMPIONS_SET.has(key)) return 'AP';
  if (AD_MID_CHAMPIONS_SET.has(key)) return 'AD';
  if (validRole === 'MID') return 'AP';
  return 'AD';
}

export function computeArchetypeRadarScores(
  role: RoleId,
  archetypeId: ChampionArchetypeId
): ArchetypeRadarScore[] {
  const validRole = parseRole(role);
  const parsedArch = championArchetypeIdSchema.safeParse(archetypeId);
  if (!parsedArch.success) {
    throw new DomainError(
      'INVALID_INPUT',
      `유효하지 않은 아키타입 ID입니다: ${String(archetypeId)}`,
      { details: { issues: parsedArch.error.issues } }
    );
  }

  const base = CHAMPION_ARCHETYPE_POLICY.radarBase[validRole];
  const boost = CHAMPION_ARCHETYPE_POLICY.radarBoost[parsedArch.data];

  return RADAR_AXIS_IDS.map((axisId, idx) => {
    const coreDuty = base[idx] ?? 0;
    const boostVal = boost[idx] ?? 0;
    return {
      axisId,
      coreDuty,
      withArchetype: Math.min(100, coreDuty + boostVal),
    };
  });
}
