import { z } from 'zod';

export const GAME_FLOW_STAGE_IDS = [
  'early_lane',
  'vision_control',
  'objective_setup',
  'risk_management',
  'teamfight_closing',
] as const;

export const gameFlowStageIdSchema = z.enum(GAME_FLOW_STAGE_IDS);
export type GameFlowStageId = z.infer<typeof gameFlowStageIdSchema>;

export const gameFlowStatusSchema = z.enum(['good', 'warn', 'weak']);
export type GameFlowStatus = z.infer<typeof gameFlowStatusSchema>;

const nonNegativeFinite = z.number().finite().min(0);

const gameFlowPlayerInputSchema = z.object({
  role: z.string().optional(),
  vspm: nonNegativeFinite.optional(),
  controlWardsBought: nonNegativeFinite.optional(),
  wardsKilled: nonNegativeFinite.optional(),
  preObjectiveDeaths: nonNegativeFinite.optional(),
  isolatedDeaths: nonNegativeFinite.optional(),
  valueDeaths: nonNegativeFinite.optional(),
  totalDeaths: nonNegativeFinite.optional(),
  deaths: nonNegativeFinite.optional(),
  teamfightSurvivalRate: nonNegativeFinite.optional(),
  effectiveDamageRatio: nonNegativeFinite.optional(),
  damageDealtToTurrets: nonNegativeFinite.optional(),
});

const gameFlowObjectiveInputSchema = z.object({
  securedByUs: z.boolean().optional(),
  allyNearCount: nonNegativeFinite.optional(),
  enemyNearCount: nonNegativeFinite.optional(),
  setupStatus: z.string().optional(),
  aftermathRating: z.string().optional(),
});

export const gameFlowMatchInputSchema = z.object({
  win: z.boolean(),
  goldDiff15: z.number().finite().nullable().optional(),
  earlyDeathTimestampsSec: z.array(nonNegativeFinite).default([]),
  earlySkirmishWins: z.number().int().min(0).default(0),
  earlySkirmishTotal: z.number().int().min(0).default(0),
  objectives: z.array(gameFlowObjectiveInputSchema).default([]),
  players: z.array(gameFlowPlayerInputSchema).default([]),
  hasThrow: z.boolean().default(false),
  missedOpportunityCount: z.number().int().min(0).default(0),
});

export type GameFlowMatchInput = z.input<typeof gameFlowMatchInputSchema>;
export type ParsedGameFlowMatchInput = z.output<typeof gameFlowMatchInputSchema>;

export interface WinRateSplit {
  metWinRate: number | null;
  missWinRate: number | null;
  metWins: number;
  metTotal: number;
  missWins: number;
  missTotal: number;
}

export interface EarlyLaneStageMetrics {
  avgGd15: number | null;
  avgEarlyDeaths14m: number;
  skirmishWinRate: number | null;
  gd15LeadRate: number | null;
  winAvgGd15: number | null;
  lossAvgGd15: number | null;
}

export interface VisionControlStageMetrics {
  avgTeamVspmSum: number;
  visionShareRate: number;
  blindRate: number | null;
  avgWardsKilled: number;
  winAvgVspmSum: number | null;
  lossAvgVspmSum: number | null;
}

export interface ObjectiveSetupStageMetrics {
  totalObjCount: number;
  totalObjSecured: number;
  objSecureRate: number | null;
  gather3PlusRate: number | null;
  avgNumAdv: number | null;
  cleanAftermathRate: number | null;
  winAvgObjSecureRate: number | null;
  lossAvgObjSecureRate: number | null;
}

export interface RiskManagementStageMetrics {
  avgPreObjDeaths: number;
  avgIsolatedDeaths: number;
  throwCount: number;
  matchCount: number;
  throwRate: number;
  throwRatePct: number;
  valueDeathRate: number | null;
  winAvgPreObjDeaths: number | null;
  lossAvgPreObjDeaths: number | null;
}

export interface TeamfightClosingStageMetrics {
  avgTfSurvival: number | null;
  avgEffDmgRatio: number | null;
  avgTurretDmg: number;
  avgMissedOpp: number;
  winAvgTfSurvival: number | null;
  lossAvgTfSurvival: number | null;
}

export type GameFlowStageEvaluation =
  | {
      id: 'early_lane';
      order: 1;
      status: GameFlowStatus;
      score: number;
      metrics: EarlyLaneStageMetrics;
      split: WinRateSplit;
    }
  | {
      id: 'vision_control';
      order: 2;
      status: GameFlowStatus;
      score: number;
      metrics: VisionControlStageMetrics;
      split: WinRateSplit;
    }
  | {
      id: 'objective_setup';
      order: 3;
      status: GameFlowStatus;
      score: number;
      metrics: ObjectiveSetupStageMetrics;
      split: WinRateSplit;
    }
  | {
      id: 'risk_management';
      order: 4;
      status: GameFlowStatus;
      score: number;
      metrics: RiskManagementStageMetrics;
      split: WinRateSplit;
    }
  | {
      id: 'teamfight_closing';
      order: 5;
      status: GameFlowStatus;
      score: number;
      metrics: TeamfightClosingStageMetrics;
      split: WinRateSplit;
    };

export interface GameFlowEvaluation {
  analyzedCount: number;
  stages: GameFlowStageEvaluation[];
  goodCount: number;
  warnCount: number;
  weakCount: number;
  strongestStageId: GameFlowStageId | null;
  weakestStageId: GameFlowStageId | null;
  priorityStageIds: GameFlowStageId[];
}
