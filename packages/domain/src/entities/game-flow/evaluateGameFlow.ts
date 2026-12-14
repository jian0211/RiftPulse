import { DomainError } from '../shared/index.ts';
import { evaluateEarlyLaneStage, evaluateVisionControlStage } from './evaluateEarlyStages.ts';
import {
  evaluateObjectiveSetupStage,
  evaluateRiskManagementStage,
  evaluateTeamfightClosingStage,
} from './evaluateMidLateStages.ts';
import { extractMatchFlowMetrics, type MatchFlowMetrics } from './extractMatchMetrics.ts';
import {
  type GameFlowEvaluation,
  type GameFlowMatchInput,
  gameFlowMatchInputSchema,
} from './schema.ts';
import { STATUS_WEIGHT } from './stageHelpers.ts';

function parseMatchMetrics(match: GameFlowMatchInput, index: number): MatchFlowMetrics {
  const parsed = gameFlowMatchInputSchema.safeParse(match);
  if (!parsed.success) {
    throw new DomainError(
      'INVALID_MATCH_DATA',
      `경기 입력 데이터(index=${index})가 GameFlow 스키마와 일치하지 않습니다.`,
      { details: { index, issues: parsed.error.issues } }
    );
  }
  return extractMatchFlowMetrics(parsed.data);
}

export function evaluateGameFlow(
  scopedMatches: readonly GameFlowMatchInput[],
  allMatches: readonly GameFlowMatchInput[] = scopedMatches
): GameFlowEvaluation {
  if (scopedMatches.length === 0) {
    return {
      analyzedCount: 0,
      stages: [],
      goodCount: 0,
      warnCount: 0,
      weakCount: 0,
      strongestStageId: null,
      weakestStageId: null,
      priorityStageIds: [],
    };
  }

  const scoped = scopedMatches.map(parseMatchMetrics);
  const benchmark =
    allMatches === scopedMatches || allMatches.length < scopedMatches.length
      ? scoped
      : allMatches.map(parseMatchMetrics);

  const wins = benchmark.filter((r) => r.win);
  const losses = benchmark.filter((r) => !r.win);

  const stages = [
    evaluateEarlyLaneStage(scoped, benchmark, wins, losses),
    evaluateVisionControlStage(scoped, benchmark, wins, losses),
    evaluateObjectiveSetupStage(scoped, benchmark, wins, losses),
    evaluateRiskManagementStage(scoped, benchmark, wins, losses),
    evaluateTeamfightClosingStage(scoped, benchmark, wins, losses),
  ];

  const goodCount = stages.filter((s) => s.status === 'good').length;
  const warnCount = stages.filter((s) => s.status === 'warn').length;
  const weakCount = stages.filter((s) => s.status === 'weak').length;

  const sortedByStrength = [...stages].sort((a, b) => {
    if (STATUS_WEIGHT[b.status] !== STATUS_WEIGHT[a.status]) {
      return STATUS_WEIGHT[b.status] - STATUS_WEIGHT[a.status];
    }
    return b.score - a.score;
  });

  const priorityStageIds = [...stages]
    .sort((a, b) => {
      if (STATUS_WEIGHT[a.status] !== STATUS_WEIGHT[b.status]) {
        return STATUS_WEIGHT[a.status] - STATUS_WEIGHT[b.status];
      }
      return a.score - b.score;
    })
    .slice(0, 3)
    .map((s) => s.id);

  return {
    analyzedCount: scopedMatches.length,
    stages,
    goodCount,
    warnCount,
    weakCount,
    strongestStageId: sortedByStrength[0]?.id ?? null,
    weakestStageId: sortedByStrength[sortedByStrength.length - 1]?.id ?? null,
    priorityStageIds,
  };
}
