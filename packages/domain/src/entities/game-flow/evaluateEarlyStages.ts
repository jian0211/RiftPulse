import {
  averageNumbers,
  clampNumber,
  computeWinRateSplit,
  round1,
  round2,
} from '../shared/index.ts';
import type { MatchFlowMetrics } from './extractMatchMetrics.ts';
import { GAME_FLOW_POLICY } from './policy.ts';
import type { GameFlowStageEvaluation } from './schema.ts';
import { finalizeStageScore } from './stageHelpers.ts';

function averageOptionalGd15(rows: readonly MatchFlowMetrics[]): number | null {
  const vals = rows.map((r) => r.gd15).filter((v): v is number => v !== null);
  return vals.length > 0 ? Math.round(averageNumbers(vals)) : null;
}

export function evaluateEarlyLaneStage(
  scoped: readonly MatchFlowMetrics[],
  benchmark: readonly MatchFlowMetrics[],
  wins: readonly MatchFlowMetrics[],
  losses: readonly MatchFlowMetrics[]
): Extract<GameFlowStageEvaluation, { id: 'early_lane' }> {
  const p = GAME_FLOW_POLICY.earlyLane.scoring;
  const validGd15 = scoped.map((r) => r.gd15).filter((v): v is number => v !== null);
  const avgGd15 = validGd15.length > 0 ? Math.round(averageNumbers(validGd15)) : null;
  const avgEarlyDeaths14m = round1(averageNumbers(scoped.map((r) => r.earlyDeaths14m)));
  const gd15LeadRate =
    validGd15.length > 0
      ? Math.round((validGd15.filter((v) => v >= 0).length / validGd15.length) * 100)
      : null;
  const totalSkirmishes = scoped.reduce((s, r) => s + r.skirmishTotal, 0);
  const totalSkirmishWins = scoped.reduce((s, r) => s + r.skirmishWins, 0);
  const skirmishWinRate =
    totalSkirmishes > 0 ? Math.round((totalSkirmishWins / totalSkirmishes) * 100) : null;

  const goldPart = avgGd15 === null ? 28 : clampNumber(35 + avgGd15 / 100, 0, 55);
  const deathPart = clampNumber(45 - Math.max(0, avgEarlyDeaths14m - 6) * 5, 0, 45);
  let cap = 100;
  if ((avgGd15 !== null && avgGd15 < p.warnMinGd15) || avgEarlyDeaths14m > p.warnMaxDeaths) {
    cap = GAME_FLOW_POLICY.scoreBands.weakCap;
  } else if ((avgGd15 !== null && avgGd15 < p.goodMinGd15) || avgEarlyDeaths14m > p.goodMaxDeaths) {
    cap = GAME_FLOW_POLICY.scoreBands.warnCap;
  }
  const { score, status } = finalizeStageScore(goldPart + deathPart, cap);

  return {
    id: 'early_lane',
    order: 1,
    status,
    score,
    metrics: {
      avgGd15,
      avgEarlyDeaths14m,
      skirmishWinRate,
      gd15LeadRate,
      winAvgGd15: averageOptionalGd15(wins),
      lossAvgGd15: averageOptionalGd15(losses),
    },
    split: computeWinRateSplit(benchmark, (r) =>
      r.gd15 !== null ? r.gd15 >= p.goodMinGd15 && r.earlyDeaths14m <= p.goodMaxDeaths : null
    ),
  };
}

export function evaluateVisionControlStage(
  scoped: readonly MatchFlowMetrics[],
  benchmark: readonly MatchFlowMetrics[],
  wins: readonly MatchFlowMetrics[],
  losses: readonly MatchFlowMetrics[]
): Extract<GameFlowStageEvaluation, { id: 'vision_control' }> {
  const p = GAME_FLOW_POLICY.visionControl.scoring;
  const totalObjCount = scoped.reduce((s, r) => s + r.objTotal, 0);
  const totalBlind = scoped.reduce((s, r) => s + r.objBlindCount, 0);
  const blindRate = totalObjCount > 0 ? Math.round((totalBlind / totalObjCount) * 100) : null;
  const avgTeamVspmSum = round2(averageNumbers(scoped.map((r) => r.teamVspmSum)));
  const visionShareRate = Math.round(
    (scoped.filter((r) => r.visionShare4Plus).length / scoped.length) * 100
  );
  const avgWardsKilled = round1(averageNumbers(scoped.map((r) => r.teamWardsKilled)));

  const vspmPart = clampNumber((avgTeamVspmSum / p.goodMinVspm) * 55, 0, 65);
  const sharePart = clampNumber((visionShareRate / 100) * 20, 0, 20);
  const blindPart = blindRate === null ? 10 : clampNumber(((100 - blindRate) / 100) * 15, 0, 15);
  let cap = 100;
  if (avgTeamVspmSum < p.warnMinVspm || (blindRate !== null && blindRate > p.warnMaxBlindRate)) {
    cap = GAME_FLOW_POLICY.scoreBands.weakCap;
  } else if (
    avgTeamVspmSum < p.goodMinVspm ||
    visionShareRate < p.goodMinShareRate ||
    (blindRate !== null && blindRate > p.goodMaxBlindRate)
  ) {
    cap = GAME_FLOW_POLICY.scoreBands.warnCap;
  }
  const { score, status } = finalizeStageScore(vspmPart + sharePart + blindPart, cap);

  return {
    id: 'vision_control',
    order: 2,
    status,
    score,
    metrics: {
      avgTeamVspmSum,
      visionShareRate,
      blindRate,
      avgWardsKilled,
      winAvgVspmSum:
        wins.length > 0 ? round2(averageNumbers(wins.map((r) => r.teamVspmSum))) : null,
      lossAvgVspmSum:
        losses.length > 0 ? round2(averageNumbers(losses.map((r) => r.teamVspmSum))) : null,
    },
    split: computeWinRateSplit(
      benchmark,
      (r) =>
        r.teamVspmSum >= p.goodMinVspm &&
        r.visionShare4Plus &&
        (r.objTotal === 0 || (r.objBlindCount / r.objTotal) * 100 <= p.goodMaxBlindRate)
    ),
  };
}
