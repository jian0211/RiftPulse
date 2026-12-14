import { z } from 'zod';
import type { ChampionArchetypeId } from '../champion-archetype/index.ts';
import { type RoleId, roleIdSchema } from '../shared/index.ts';

export const SCORE_GRADES = ['S', 'A', 'B', 'C', 'D'] as const;
export type ScoreGrade = (typeof SCORE_GRADES)[number];

export const ROLE_DUTY_TIERS = ['core', 'archetype'] as const;
export type RoleDutyTier = (typeof ROLE_DUTY_TIERS)[number];

export const ROLE_DUTY_STATUSES = ['pass', 'warn', 'fail'] as const;
export type RoleDutyStatus = (typeof ROLE_DUTY_STATUSES)[number];

export const ROLE_DUTY_VS_ENEMY_STATUSES = ['win', 'even', 'lose', 'na'] as const;
export type RoleDutyVsEnemyStatus = (typeof ROLE_DUTY_VS_ENEMY_STATUSES)[number];

export const CORE_DUTY_KEYS = [
  'top_core_lane15',
  'top_core_isolated',
  'top_core_costly',
  'jug_core_obj',
  'jug_core_kp',
  'jug_core_preobj',
  'mid_core_lane15',
  'mid_core_kp',
  'mid_core_preobj',
  'adc_core_farm',
  'adc_core_surv',
  'adc_core_risk',
  'sup_core_vision',
  'sup_core_kp',
  'sup_core_risk',
] as const;
export type CoreDutyKey = (typeof CORE_DUTY_KEYS)[number];

export const ARCHETYPE_DUTY_KEYS = [
  'top_arch_tank_soak',
  'top_arch_tank_cc',
  'top_arch_ranged_eff',
  'top_arch_ranged_dpg',
  'top_arch_split_turret',
  'top_arch_split_duel',
  'jug_arch_tank_cc',
  'jug_arch_tank_soak',
  'jug_arch_carry_farm',
  'jug_arch_carry_eff',
  'jug_arch_bruiser_tempo',
  'jug_arch_bruiser_surv',
  'mid_arch_ass_pick',
  'mid_arch_ass_eff',
  'mid_arch_roam_cc',
  'mid_arch_roam_push',
  'mid_arch_mage_eff',
  'mid_arch_mage_surv',
  'adc_arch_util_kp',
  'adc_arch_util_obj',
  'adc_arch_lane_gd15',
  'adc_arch_lane_turret',
  'adc_arch_hyper_share',
  'adc_arch_hyper_dpg',
  'sup_arch_ench_heal',
  'sup_arch_ench_surv',
  'sup_arch_catch_pick',
  'sup_arch_catch_cc',
  'sup_arch_mage_eff',
  'sup_arch_mage_pressure',
  'sup_arch_tank_cc',
  'sup_arch_tank_soak',
] as const;
export type ArchetypeDutyKey = (typeof ARCHETYPE_DUTY_KEYS)[number];

export type RoleDutyKey = CoreDutyKey | ArchetypeDutyKey;

const finiteNum = z.number().finite();

export const scorecardPlayerInputSchema = z.object({
  memberKey: z.string().nullable(),
  displayName: z.string(),
  role: roleIdSchema,
  championName: z.string(),
  kills: finiteNum.min(0).default(0),
  assists: finiteNum.min(0).default(0),
  totalDeaths: finiteNum.min(0).default(0),
  csDiff15: finiteNum.default(0),
  goldDiff15: finiteNum.default(0),
  vspm: finiteNum.min(0).default(0),
  wardsKilled: finiteNum.min(0).default(0),
  isolatedDeaths: finiteNum.min(0).default(0),
  preObjectiveDeaths: finiteNum.min(0).default(0),
  killParticipation: finiteNum.min(0).default(0),
  damageShare: finiteNum.min(0).default(0),
  damagePerGoldRatio: finiteNum.min(0).default(0),
  totalChampionDamage: finiteNum.min(0).default(0),
  cspm: finiteNum.min(0).optional(),
  damageDealtToObjectives: finiteNum.min(0).optional(),
  damageDealtToTurrets: finiteNum.min(0).optional(),
  timeCCingOthers: finiteNum.min(0).optional(),
  damageTakenOnTeamPercentage: finiteNum.min(0).optional(),
  tankShare: finiteNum.min(0).optional(),
  teamfightSurvivalRate: finiteNum.min(0).nullable().optional(),
  effectiveDamageRatio: finiteNum.min(0).nullable().optional(),
  costlyDeaths: finiteNum.min(0).optional(),
  immobilizeAndKillWithAlly: finiteNum.min(0).optional(),
  pickKillWithAlly: finiteNum.min(0).optional(),
  effectiveHealAndShielding: finiteNum.min(0).optional(),
  saveAllyFromDeath: finiteNum.min(0).optional(),
  jungleCsBefore10Minutes: finiteNum.min(0).optional(),
  scuttleCrabKills: finiteNum.min(0).optional(),
  soloKills: finiteNum.min(0).optional(),
});

export type ScorecardPlayerInput = z.input<typeof scorecardPlayerInputSchema>;
export type ParsedScorecardPlayer = z.output<typeof scorecardPlayerInputSchema>;

export const scorecardEnemyInputSchema = z.object({
  championName: z.string().default(''),
  kills: finiteNum.min(0).default(0),
  deaths: finiteNum.min(0).default(0),
  assists: finiteNum.min(0).default(0),
  cspm: finiteNum.min(0).optional(),
  vspm: finiteNum.min(0).optional(),
  dpm: finiteNum.min(0).optional(),
  killParticipation: finiteNum.min(0).optional(),
  damageShare: finiteNum.min(0).optional(),
  damagePerGoldRatio: finiteNum.min(0).optional(),
  damageDealtToObjectives: finiteNum.min(0).optional(),
  damageDealtToTurrets: finiteNum.min(0).optional(),
  timeCCingOthers: finiteNum.min(0).optional(),
});

export type ScorecardEnemyInput = z.input<typeof scorecardEnemyInputSchema>;
export type ParsedScorecardEnemy = z.output<typeof scorecardEnemyInputSchema>;

export interface DutyMetricSnapshot {
  primary?: number | null;
  secondary?: number | null;
  tertiary?: number | null;
  useAltMode?: boolean;
  enemyValue?: number | null;
  diffValue?: number | null;
  isCumulative?: boolean;
}

export interface DutyEvaluationResult {
  key: RoleDutyKey;
  tier: RoleDutyTier;
  standardLevel: RoleDutyStatus;
  status: RoleDutyStatus;
  vsEnemy: RoleDutyVsEnemyStatus;
  standardMet: boolean;
  standardPassButEnemyLost: boolean;
  score: number;
  metrics: DutyMetricSnapshot;
}

export interface RoleScorecardResult {
  role: RoleId;
  archetypeId: ChampionArchetypeId;
  memberKey: string | null;
  displayName: string;
  championName: string;
  enemyChampionName: string | null;
  hasEnemyComparison: boolean;
  totalScore: number;
  coreScore: number;
  archetypeScore: number;
  grade: ScoreGrade;
  coreFailCount: number;
  gradeCapped: boolean;
  passCount: number;
  warnCount: number;
  failCount: number;
  enemyWinCount: number;
  enemyLoseCount: number;
  duties: DutyEvaluationResult[];
  topStrengthDuty: DutyEvaluationResult;
  topWeaknessDuty: DutyEvaluationResult;
}

export interface RoleMasteryAppearanceInput {
  gameDurationSec: number;
  player: ScorecardPlayerInput;
  enemy?: ScorecardEnemyInput | null;
}

export interface CumulativeDutyResult {
  key: RoleDutyKey;
  tier: RoleDutyTier;
  sampleGames: number;
  standardPassRate: number;
  enemyWinRate: number | null;
  enemyComparedGames: number;
  avgScore: number;
  status: RoleDutyStatus;
  representativeHintKind: 'pass' | 'enemyLose' | 'warn' | 'fail';
  avgMetrics: DutyMetricSnapshot;
}

export interface ArchetypeMasteryResult {
  archetypeId: ChampionArchetypeId;
  games: number;
  avgScore: number;
  avgCoreScore: number;
  avgArchetypeScore: number;
  grade: ScoreGrade;
  guardrailCapCount: number;
}

export interface RoleMasteryResult {
  memberKey: string;
  displayName: string;
  role: RoleId;
  games: number;
  enemyComparedGames: number;
  avgScore: number;
  avgCoreScore: number;
  avgArchetypeScore: number;
  guardrailCapCount: number;
  grade: ScoreGrade;
  availableRoles: Array<{ role: RoleId; games: number }>;
  archetypeBreakdown: ArchetypeMasteryResult[];
  duties: CumulativeDutyResult[];
  strongestDuty: CumulativeDutyResult;
  weakestDuty: CumulativeDutyResult;
}
