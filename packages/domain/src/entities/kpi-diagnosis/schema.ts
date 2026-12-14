import { z } from 'zod';

export const KPI_STATUSES = ['pass', 'warn', 'fail', 'missing'] as const;
export const kpiStatusSchema = z.enum(KPI_STATUSES);
export type KpiStatus = z.infer<typeof kpiStatusSchema>;

export const KPI_HORIZONS = ['all', 'recent10', 'recent5', 'single'] as const;
export type KpiHorizon = (typeof KPI_HORIZONS)[number];

export const COMPETENCY_IDS = [
  'laning_wave',
  'map_vision',
  'objective_side',
  'combat_positioning',
  'death_control',
] as const;
export const competencyIdSchema = z.enum(COMPETENCY_IDS);
export type CompetencyId = z.infer<typeof competencyIdSchema>;

export const TEAM_KPI_IDS = [
  'team_early_plates',
  'team_obj_setup',
  'team_kill_obj_conv',
  'team_vspm',
  'team_lead_closing',
] as const;
export const teamKpiIdSchema = z.enum(TEAM_KPI_IDS);
export type TeamKpiId = z.infer<typeof teamKpiIdSchema>;

export const INDIVIDUAL_KPI_IDS = [
  'ind_gd_csd_15',
  'ind_cspm',
  'ind_solo_deaths',
  'ind_dmg_per_gold',
  'ind_vspm',
] as const;

export const KPI_IDS = [...INDIVIDUAL_KPI_IDS, ...TEAM_KPI_IDS] as const;
export const kpiIdSchema = z.enum(KPI_IDS);
export type KpiId = z.infer<typeof kpiIdSchema>;

export const KPI_GRADES = ['S', 'A', 'B', 'C', 'D'] as const;
export type KpiGrade = (typeof KPI_GRADES)[number];

export const DUAL_AXIS_PATTERN_IDS = [
  'ideal_sync',
  'solo_play',
  'over_sacrifice',
  'both_low',
] as const;
export type DualAxisPatternId = (typeof DUAL_AXIS_PATTERN_IDS)[number];

export const CROSS_DIAGNOSIS_PATTERN_IDS = [
  'ideal_sync',
  'ind_high_team_low',
  'team_high_ind_low',
  'both_low',
] as const;
export type CrossDiagnosisPatternId = (typeof CROSS_DIAGNOSIS_PATTERN_IDS)[number];

export const PERSONAL_CONTRIB_KPI_IDS = [
  'contrib_pre_obj_survival',
  'contrib_kp_join',
  'contrib_vision_share',
  'contrib_obj_turret_conv',
  'contrib_tf_survival',
] as const;
export type PersonalContribKpiId = (typeof PERSONAL_CONTRIB_KPI_IDS)[number];

export const teamScoreRowInputSchema = z.object({
  id: z.string(),
  status: kpiStatusSchema,
  baselinePct: z.number().finite().nullable(),
});
export type TeamScoreRowInput = z.input<typeof teamScoreRowInputSchema>;

const nonNegFinite = z.number().finite().min(0);

const kpiEvidencePlayerSchema = z.object({
  vspm: nonNegFinite.optional(),
  controlWardsBought: nonNegFinite.optional(),
  damageDealtToTurrets: nonNegFinite.optional(),
});

const kpiEvidenceObjectiveSchema = z.object({
  securedByUs: z.boolean().optional(),
  allyNearCount: nonNegFinite.optional(),
  aftermathRating: z.string().optional(),
});

export const teamKpiEvidenceMatchInputSchema = z.object({
  win: z.boolean(),
  goldDiff15: z.number().finite().nullable().optional(),
  hasThrow: z.boolean().default(false),
  players: z.array(kpiEvidencePlayerSchema).default([]),
  objectives: z.array(kpiEvidenceObjectiveSchema).default([]),
  missedConversionCount: nonNegFinite.default(0),
});
export type TeamKpiEvidenceMatchInput = z.input<typeof teamKpiEvidenceMatchInputSchema>;
export type ParsedTeamKpiEvidenceMatch = z.output<typeof teamKpiEvidenceMatchInputSchema>;

export interface ScoreBandDomainResult {
  score: number;
  grade: KpiGrade;
}

export interface TeamScore100DomainResult {
  totalScore: number;
  grade: KpiGrade;
  itemPoints: Record<string, number>;
}

export interface TeamKpiWinEvidenceItem {
  kpiId: TeamKpiId;
  metWinRate: number | null;
  missWinRate: number | null;
  metSample: number;
  missSample: number;
  winRateGap: number | null;
}

export interface DualAxisVerdictDomainResult {
  patternId: DualAxisPatternId;
  individualScore: number;
  contributionScore: number;
  gapDelta: number;
  hasLargeGap: boolean;
}
