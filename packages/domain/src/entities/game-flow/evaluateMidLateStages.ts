import {
  averageNumbers,
  clampNumber,
  computeWinRateSplit,
  round1,
  round2,
} from '../shared/index.ts';
import type { MatchFlowMetrics } from './extractMatchMetrics.ts';
import { GAME_FLOW_POLICY } from './policy.ts';
import type { GameFlowStageEvaluation, GameFlowStatus } from './schema.ts';
import { finalizeStageScore } from './stageHelpers.ts';

function calcPooledObjRate(rows: readonly MatchFlowMetrics[]): number | null {
  const total = rows.reduce((s, r) => s + r.objTotal, 0);
  if (total === 0) return null;
  const secured = rows.reduce((s, r) => s + r.objSecured, 0);
  return Math.round((secured / total) * 100);
}

export function evaluateObjectiveSetupStage(
  scoped: readonly MatchFlowMetrics[],
  benchmark: readonly MatchFlowMetrics[],
  wins: readonly MatchFlowMetrics[],
  losses: readonly MatchFlowMetrics[]
): Extract<GameFlowStageEvaluation, { id: 'objective_setup' }> {
  const p = GAME_FLOW_POLICY.objectiveSetup.scoring;
  const totalObjCount = scoped.reduce((s, r) => s + r.objTotal, 0);
  const totalObjSecured = scoped.reduce((s, r) => s + r.objSecured, 0);
  const totalGather3Plus = scoped.reduce((s, r) => s + r.objGather3PlusCount, 0);
  const totalCleanAftermath = scoped.reduce((s, r) => s + r.objCleanAftermathCount, 0);
  const totalNumAdvSum = scoped.reduce((s, r) => s + r.objNumAdvSum, 0);

  const objSecureRate =
    totalObjCount > 0 ? Math.round((totalObjSecured / totalObjCount) * 100) : null;
  const gather3PlusRate =
    totalObjCount > 0 ? Math.round((totalGather3Plus / totalObjCount) * 100) : null;
  const avgNumAdv = totalObjCount > 0 ? round2(totalNumAdvSum / totalObjCount) : null;
  const cleanAftermathRate =
    totalObjCount > 0 ? Math.round((totalCleanAftermath / totalObjCount) * 100) : null;

  let score: number = GAME_FLOW_POLICY.scoreBands.warnMin;
  let status: GameFlowStatus = 'warn';
  if (objSecureRate !== null && gather3PlusRate !== null && avgNumAdv !== null) {
    const raw =
      clampNumber(objSecureRate * 0.55, 0, 55) +
      clampNumber(gather3PlusRate * 0.25, 0, 25) +
      clampNumber((avgNumAdv + 1.5) * (20 / 3), 0, 20);
    let cap = 100;
    if (objSecureRate < p.warnMinSecureRate && gather3PlusRate < p.warnMinGatherRate) {
      cap = GAME_FLOW_POLICY.scoreBands.weakCap;
    } else if (
      objSecureRate < p.goodMinSecureRate ||
      gather3PlusRate < p.goodMinGatherRate ||
      avgNumAdv < p.goodMinNumAdv
    ) {
      cap = GAME_FLOW_POLICY.scoreBands.warnCap;
    }
    const finalized = finalizeStageScore(raw, cap);
    score = finalized.score;
    status = finalized.status;
  }

  return {
    id: 'objective_setup',
    order: 3,
    status,
    score,
    metrics: {
      totalObjCount,
      totalObjSecured,
      objSecureRate,
      gather3PlusRate,
      avgNumAdv,
      cleanAftermathRate,
      winAvgObjSecureRate: calcPooledObjRate(wins),
      lossAvgObjSecureRate: calcPooledObjRate(losses),
    },
    split: computeWinRateSplit(benchmark, (r) =>
      r.objTotal > 0
        ? (r.objSecured / r.objTotal) * 100 >= p.goodMinSecureRate &&
          (r.objGather3PlusCount / r.objTotal) * 100 >= p.goodMinGatherRate
        : null
    ),
  };
}

export function evaluateRiskManagementStage(
  scoped: readonly MatchFlowMetrics[],
  benchmark: readonly MatchFlowMetrics[],
  wins: readonly MatchFlowMetrics[],
  losses: readonly MatchFlowMetrics[]
): Extract<GameFlowStageEvaluation, { id: 'risk_management' }> {
  const p = GAME_FLOW_POLICY.riskManagement.scoring;
  const avgPreObjDeaths = round1(averageNumbers(scoped.map((r) => r.preObjDeaths)));
  const avgIsolatedDeaths = round1(averageNumbers(scoped.map((r) => r.isolatedDeaths)));
  const throwCount = scoped.filter((r) => r.hasThrow).length;
  const throwRate = throwCount / scoped.length;
  const throwRatePct = round1(throwRate * 100);
  const totalValueDeaths = scoped.reduce((s, r) => s + r.valueDeaths, 0);
  const totalDeathsAll = scoped.reduce((s, r) => s + r.totalDeaths, 0);
  const valueDeathRate =
    totalDeathsAll > 0 ? Math.round((totalValueDeaths / totalDeathsAll) * 100) : null;

  const raw =
    100 - avgPreObjDeaths * 7 - Math.max(0, avgIsolatedDeaths - 4) * 4 - (throwRatePct / 100) * 45;
  let cap = 100;
  if (
    avgPreObjDeaths > p.warnMaxPreObjDeaths ||
    avgIsolatedDeaths > p.warnMaxIsolatedDeaths ||
    throwRatePct > p.warnMaxThrowRatePct
  ) {
    cap = GAME_FLOW_POLICY.scoreBands.weakCap;
  } else if (
    avgPreObjDeaths > p.goodMaxPreObjDeaths ||
    avgIsolatedDeaths > p.goodMaxIsolatedDeaths ||
    throwRatePct > p.goodMaxThrowRatePct
  ) {
    cap = GAME_FLOW_POLICY.scoreBands.warnCap;
  }
  const { score, status } = finalizeStageScore(raw, cap);

  return {
    id: 'risk_management',
    order: 4,
    status,
    score,
    metrics: {
      avgPreObjDeaths,
      avgIsolatedDeaths,
      throwCount,
      matchCount: scoped.length,
      throwRate,
      throwRatePct,
      valueDeathRate,
      winAvgPreObjDeaths:
        wins.length > 0 ? round1(averageNumbers(wins.map((r) => r.preObjDeaths))) : null,
      lossAvgPreObjDeaths:
        losses.length > 0 ? round1(averageNumbers(losses.map((r) => r.preObjDeaths))) : null,
    },
    split: computeWinRateSplit(
      benchmark,
      (r) =>
        r.preObjDeaths <= p.goodMaxPreObjDeaths &&
        r.isolatedDeaths <= p.goodMaxIsolatedDeaths &&
        !r.hasThrow
    ),
  };
}

function scoreTeamfightClosing(
  avgTfSurvival: number | null,
  avgEffDmgRatio: number | null,
  avgMissedOpp: number
): { score: number; status: GameFlowStatus } {
  if (avgTfSurvival === null && avgEffDmgRatio === null) {
    return { score: GAME_FLOW_POLICY.scoreBands.warnMin, status: 'warn' };
  }
  const p = GAME_FLOW_POLICY.teamfightClosing.scoring;
  const survPart = avgTfSurvival === null ? 28 : clampNumber((avgTfSurvival / 75) * 55, 0, 55);
  const effPart = avgEffDmgRatio === null ? 22 : clampNumber((avgEffDmgRatio / 65) * 45, 0, 45);
  const raw = survPart + effPart - avgMissedOpp * 5;

  const survWeak = avgTfSurvival !== null && avgTfSurvival < p.warnMinSurvival;
  const effWeak = avgEffDmgRatio !== null && avgEffDmgRatio < p.warnMinEffDmg;
  const survWarn = avgTfSurvival !== null && avgTfSurvival < p.goodMinSurvival;
  const effWarn = avgEffDmgRatio !== null && avgEffDmgRatio < p.goodMinEffDmg;

  let cap = 100;
  if (survWeak && effWeak) {
    cap = GAME_FLOW_POLICY.scoreBands.weakCap;
  } else if (survWarn || effWarn) {
    cap = GAME_FLOW_POLICY.scoreBands.warnCap;
  }
  return finalizeStageScore(raw, cap);
}

export function evaluateTeamfightClosingStage(
  scoped: readonly MatchFlowMetrics[],
  benchmark: readonly MatchFlowMetrics[],
  wins: readonly MatchFlowMetrics[],
  losses: readonly MatchFlowMetrics[]
): Extract<GameFlowStageEvaluation, { id: 'teamfight_closing' }> {
  const p = GAME_FLOW_POLICY.teamfightClosing.scoring;
  const survVals = scoped.map((r) => r.tfSurvival).filter((v): v is number => v !== null);
  const effVals = scoped.map((r) => r.effDmgRatio).filter((v): v is number => v !== null);
  const avgTfSurvival = survVals.length > 0 ? Math.round(averageNumbers(survVals)) : null;
  const avgEffDmgRatio = effVals.length > 0 ? Math.round(averageNumbers(effVals)) : null;
  const avgTurretDmg = Math.round(averageNumbers(scoped.map((r) => r.turretDmg)));
  const avgMissedOpp = round1(averageNumbers(scoped.map((r) => r.missedOppCount)));

  const { score, status } = scoreTeamfightClosing(avgTfSurvival, avgEffDmgRatio, avgMissedOpp);

  const winSurvVals = wins.map((r) => r.tfSurvival).filter((v): v is number => v !== null);
  const lossSurvVals = losses.map((r) => r.tfSurvival).filter((v): v is number => v !== null);

  return {
    id: 'teamfight_closing',
    order: 5,
    status,
    score,
    metrics: {
      avgTfSurvival,
      avgEffDmgRatio,
      avgTurretDmg,
      avgMissedOpp,
      winAvgTfSurvival: winSurvVals.length > 0 ? Math.round(averageNumbers(winSurvVals)) : null,
      lossAvgTfSurvival: lossSurvVals.length > 0 ? Math.round(averageNumbers(lossSurvVals)) : null,
    },
    split: computeWinRateSplit(benchmark, (r) =>
      r.tfSurvival !== null && r.effDmgRatio !== null
        ? r.tfSurvival >= p.goodMinSurvival && r.effDmgRatio >= p.goodMinEffDmg
        : null
    ),
  };
}
