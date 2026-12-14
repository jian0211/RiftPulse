import { z } from 'zod';
import { type RoleId, roleIdSchema } from '../shared/index.ts';

export const CHAMPION_ARCHETYPE_IDS = [
  'sup_tank',
  'sup_enchanter',
  'sup_catcher',
  'sup_mage',
  'jug_tank',
  'jug_bruiser',
  'jug_carry',
  'top_tank',
  'top_split',
  'top_ranged',
  'mid_mage',
  'mid_assassin',
  'mid_roam',
  'adc_hyper',
  'adc_utility',
  'adc_lane',
] as const;

export const championArchetypeIdSchema = z.enum(CHAMPION_ARCHETYPE_IDS);
export type ChampionArchetypeId = z.infer<typeof championArchetypeIdSchema>;

export const DAMAGE_PROFILE_TYPES = ['AD', 'AP', 'MIXED'] as const;
export const damageProfileTypeSchema = z.enum(DAMAGE_PROFILE_TYPES);
export type DamageProfileType = z.infer<typeof damageProfileTypeSchema>;

export const DAMAGE_SKEW_TYPES = ['balanced', 'ad_heavy', 'ap_heavy'] as const;
export type DamageSkewType = (typeof DAMAGE_SKEW_TYPES)[number];

export const COMP_PRIMARY_STYLE_IDS = [
  'balanced',
  'hard_engage',
  'protect_carry',
  'split_pick',
  'early_snowball',
  'poke_kite_thin_front',
] as const;
export type CompPrimaryStyleId = (typeof COMP_PRIMARY_STYLE_IDS)[number];

export const COMP_TAG_IDS = [
  'strong_engage',
  'solid_frontline',
  'thin_frontline',
  'late_teamfight',
  'protect_carry',
  'split_131',
  'early_lane_prio',
] as const;
export type CompTagId = (typeof COMP_TAG_IDS)[number];

export const GOLDEN_WINDOW_IDS = [
  'balanced',
  'early_snowball',
  'mid_spike',
  'late_scaling',
] as const;
export type GoldenWindowId = (typeof GOLDEN_WINDOW_IDS)[number];

export const EXECUTION_DIFFICULTIES = ['low', 'medium', 'high'] as const;
export type ExecutionDifficulty = (typeof EXECUTION_DIFFICULTIES)[number];

export const COMP_BOTTLENECK_IDS = [
  'thin_frontline',
  'no_hard_engage',
  'ad_heavy',
  'ap_heavy',
  'low_range_and_engage',
] as const;
export type CompBottleneckId = (typeof COMP_BOTTLENECK_IDS)[number];

export const CLOCK_VERDICT_IDS = [
  'no_enemy',
  'we_must_snowball',
  'time_is_on_our_side',
  'mid_game_decider',
  'slight_late_edge',
  'slight_early_edge',
  'even_execution_match',
] as const;
export type ClockVerdictId = (typeof CLOCK_VERDICT_IDS)[number];

export const RADAR_AXIS_IDS = [
  'growth_lane',
  'firepower_siege',
  'cc_playmaking',
  'survival_tank',
  'vision_roam',
] as const;
export type RadarAxisId = (typeof RADAR_AXIS_IDS)[number];

export const compSlotInputSchema = z.object({
  championName: z.string(),
  role: roleIdSchema,
});

export type CompSlotInput = z.input<typeof compSlotInputSchema>;

export interface ArchetypeRadarScore {
  axisId: RadarAxisId;
  coreDuty: number;
  withArchetype: number;
}

export interface CompIdentityResult {
  primaryStyleId: CompPrimaryStyleId;
  tagIds: CompTagId[];
  frontlineCount: number;
  engageCount: number;
  scalingCarryCount: number;
  splitCount: number;
  enchanterCount: number;
  lanePressureCount: number;
}

export interface SideXRayAxes {
  lanePrio: number;
  frontline: number;
  engage: number;
  teamfightDps: number;
  rangePoke: number;
  scaling: number;
}

export interface SidePowerCurve {
  early: number;
  mid: number;
  late: number;
}

export interface SideXRayResult {
  slotCount: number;
  adShare: number;
  apShare: number;
  damageSkew: DamageSkewType;
  axes: SideXRayAxes;
  powerCurve: SidePowerCurve;
  goldenWindowId: GoldenWindowId;
  executionDifficulty: ExecutionDifficulty;
  bottleneckIds: CompBottleneckId[];
  identity: CompIdentityResult;
}

export interface DraftXRayResult {
  ally: SideXRayResult;
  enemy: SideXRayResult | null;
  clockVerdictId: ClockVerdictId;
}

export type RoleRadarTuple = readonly [number, number, number, number, number];
export type RoleRadarMap = Readonly<Record<RoleId, RoleRadarTuple>>;
