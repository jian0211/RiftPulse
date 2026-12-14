import { evaluateGameFlow, type GameFlowMatchInput } from '@riftpulse/domain';
import {
  type GameFlowRecommendationView,
  type GameFlowStageView,
  type GameFlowSubMetricView,
  type GameFlowViewModel,
  toGameFlowViewModel,
} from '@riftpulse/web/entities/game-flow';
import type { AnalyzedMatch } from '../types/analytics.ts';

export type { GameFlowStageId, GameFlowStatus } from '@riftpulse/domain';
export type GameFlowSubMetric = GameFlowSubMetricView;
export type GameFlowStageEval = GameFlowStageView;
export type GameFlowRecommendation = GameFlowRecommendationView;
export type TeamGameFlowDiagnosis = GameFlowViewModel;

function toGameFlowMatchInput(match: AnalyzedMatch): GameFlowMatchInput {
  const goldDiff15 =
    typeof match.goldDiff15 === 'number'
      ? match.goldDiff15
      : (match.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? null);

  const skirmishes = match.earlySkirmishes ?? [];
  return {
    win: match.win,
    goldDiff15,
    earlyDeathTimestampsSec: (match.deathEvents ?? []).map((d) => d.timestampSec),
    earlySkirmishTotal: skirmishes.length,
    earlySkirmishWins: skirmishes.filter((sk) => sk.wonSkirmish).length,
    objectives: (match.objectiveWindows ?? []).map((o) => ({
      securedByUs: o.securedByUs,
      allyNearCount: o.allyNearCount,
      enemyNearCount: o.enemyNearCount,
      setupStatus: o.setupPhase?.status,
      aftermathRating: o.aftermathRating,
    })),
    players: (match.players ?? []).map((p) => ({
      role: p.role,
      vspm: p.vspm,
      controlWardsBought: p.controlWardsBought,
      wardsKilled: p.wardsKilled,
      preObjectiveDeaths: p.preObjectiveDeaths,
      isolatedDeaths: p.isolatedDeaths,
      valueDeaths: p.valueDeaths,
      totalDeaths: p.totalDeaths,
      deaths: p.deaths,
      teamfightSurvivalRate: p.teamfightSurvivalRate,
      effectiveDamageRatio: p.effectiveDamageRatio,
      damageDealtToTurrets: p.damageDealtToTurrets,
    })),
    hasThrow: Boolean(match.throwPoint),
    missedOpportunityCount: (match.missedOpportunities ?? []).length,
  };
}

/**
 * Strangler Fig legacy bridge: delegates pure domain calculation to `@riftpulse/domain`
 * and presentation formatting to `@riftpulse/web/entities/game-flow`.
 */
export function computeTeamGameFlowDiagnosis(
  scopedMatches: AnalyzedMatch[],
  allMatches: AnalyzedMatch[] = scopedMatches
): TeamGameFlowDiagnosis {
  const scopedInputs = scopedMatches.map(toGameFlowMatchInput);
  const allInputs =
    allMatches === scopedMatches ? scopedInputs : allMatches.map(toGameFlowMatchInput);
  const evaluation = evaluateGameFlow(scopedInputs, allInputs);
  return toGameFlowViewModel(evaluation);
}
