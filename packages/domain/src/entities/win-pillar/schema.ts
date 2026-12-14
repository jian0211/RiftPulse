import { z } from 'zod';

export const WIN_PILLAR_IDS = ['early', 'objective', 'risk', 'combat'] as const;
export const winPillarIdSchema = z.enum(WIN_PILLAR_IDS);
export type WinPillarId = z.infer<typeof winPillarIdSchema>;

export const pillarStatusSchema = z.enum(['pass', 'warn', 'fail']);
export type PillarStatus = z.infer<typeof pillarStatusSchema>;

export const DIAGNOSTIC_QUADRANT_IDS = ['perfect', 'ace_loss', 'bus_ride', 'collapse'] as const;
export const diagnosticQuadrantIdSchema = z.enum(DIAGNOSTIC_QUADRANT_IDS);
export type DiagnosticQuadrantId = z.infer<typeof diagnosticQuadrantIdSchema>;

const nonNegativeFinite = z.number().finite().min(0);

const winPillarPlayerSchema = z.object({
  role: z.string().optional(),
  preObjectiveDeaths: nonNegativeFinite.optional(),
  costlyDeaths: nonNegativeFinite.optional(),
  isolatedDeaths: nonNegativeFinite.optional(),
  teamfightSurvivalRate: nonNegativeFinite.optional(),
  effectiveDamageRatio: nonNegativeFinite.optional(),
  damageDealtToTurrets: nonNegativeFinite.optional(),
});

const winPillarObjectiveSchema = z.object({
  securedByUs: z.boolean().optional(),
  allyNearCount: nonNegativeFinite.optional(),
  enemyNearCount: nonNegativeFinite.optional(),
});

export const winPillarMatchInputSchema = z.object({
  win: z.boolean(),
  goldDiff15: z.number().finite().nullable().optional(),
  earlyDeathTimestampsSec: z.array(nonNegativeFinite).default([]),
  objectives: z.array(winPillarObjectiveSchema).default([]),
  players: z.array(winPillarPlayerSchema).default([]),
});

export type WinPillarMatchInput = z.input<typeof winPillarMatchInputSchema>;

export const quadrantEvalInputSchema = z.object({
  teamPassCount: z.number().int().min(0).max(4),
  playerScore: z.number().finite(),
  playerGrade: z.string().default(''),
  gradeCapped: z.boolean().default(false),
});

export type QuadrantEvalInput = z.input<typeof quadrantEvalInputSchema>;

export interface MatchPillarMetrics {
  win: boolean;
  gd15: number | null;
  earlyDeaths14m: number;
  objTotal: number;
  objSecured: number;
  objWinRate: number | null;
  objNumAdvSum: number;
  objNumAdv: number | null;
  preObjDeaths: number;
  costlyDeaths: number;
  isolatedDeaths: number;
  tfSurvival: number | null;
  effDmgRatio: number | null;
  turretDmg: number;
}

export interface SinglePillarResult {
  id: WinPillarId;
  order: 1 | 2 | 3 | 4;
  status: PillarStatus;
}

export interface MatchFourPillarsResult {
  win: boolean;
  metrics: MatchPillarMetrics;
  pillars: [SinglePillarResult, SinglePillarResult, SinglePillarResult, SinglePillarResult];
  passCount: number;
}

export interface PillarEvidenceSplit {
  metWinRate: number | null;
  metWins: number;
  metTotal: number;
  missWinRate: number | null;
  missWins: number;
  missTotal: number;
  winRateGap: number | null;
}

export interface TeamPillarEvidenceItem {
  id: WinPillarId;
  order: 1 | 2 | 3 | 4;
  winAvg: number | null;
  lossAvg: number | null;
  split: PillarEvidenceSplit;
}

export interface TeamFourPillarSummaryResult {
  matchCount: number;
  avgPassCount: number;
  threePlusCount: number;
  threePlusRate: number;
  threePlusWinRate: number | null;
  underThreeWinRate: number | null;
  avgGd15: number | null;
  avgEarlyDeaths14m: number;
  avgObjNumAdv: number | null;
  objSecureRate: number | null;
  avgPreObjDeaths: number;
  avgCostlyDeaths: number;
  avgIsolatedDeaths: number;
  avgTfSurvival: number | null;
  avgEffDmgRatio: number | null;
  pillarPassRates: Record<WinPillarId, number>;
}

export interface QuadrantEvaluationResult {
  id: DiagnosticQuadrantId;
  teamMet: boolean;
  individualMet: boolean;
  teamPassCount: number;
  playerScore: number;
  playerGrade: string;
  gradeCapped: boolean;
}

export interface QuadrantDistributionResult {
  totalGames: number;
  guardrailCapCount: number;
  counts: Record<DiagnosticQuadrantId, number>;
  rates: Record<DiagnosticQuadrantId, number>;
  dominantQuadrantId: DiagnosticQuadrantId;
}
