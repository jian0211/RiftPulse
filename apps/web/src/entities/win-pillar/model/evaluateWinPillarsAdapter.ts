import {
  computeTeamPillarEvidence as computeDomainTeamPillarEvidence,
  computeTeamPillarSummary as computeDomainTeamPillarSummary,
  evaluateMatchFourPillars as evaluateDomainMatchFourPillars,
  evaluateQuadrant,
  type WinPillarId,
  type WinPillarMatchInput,
} from '@riftpulse/domain';
import type { AnalyzedMatch, PlayerRoleScorecard } from '../../../shared/model/index.ts';
import {
  type SingleMatchFourPillarSummary,
  toMatchFourPillarsView,
} from './presentMatchPillars.ts';
import { type TeamPillarEvidenceStat, toTeamPillarEvidenceView } from './presentTeamEvidence.ts';
import { type DiagnosticQuadrantEvaluation, toQuadrantView } from './quadrantMeta.ts';

export interface TeamFourPillarAggregate {
  matchCount: number;
  avgPassCount: number;
  threePlusCount: number;
  threePlusRate: number;
  threePlusWinRate: number | null;
  underThreeWinRate: number | null;
  avgGd15: number;
  avgEarlyDeaths14m: number;
  avgObjNumAdv: number | null;
  objSecureRate: number;
  avgPreObjDeaths: number;
  avgCostlyDeaths: number;
  avgIsolatedDeaths: number;
  avgTfSurvival: number;
  avgEffDmgRatio: number;
  pillarPassRates: Record<WinPillarId, number>;
}

function toWinPillarMatchInput(match: AnalyzedMatch): WinPillarMatchInput {
  const goldDiff15 =
    typeof match.goldDiff15 === 'number'
      ? match.goldDiff15
      : (match.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? null);

  return {
    win: Boolean(match.win),
    goldDiff15,
    earlyDeathTimestampsSec: (match.deathEvents ?? []).map((d) => d.timestampSec),
    objectives: (match.objectiveWindows ?? []).map((o) => ({
      securedByUs: o.securedByUs,
      allyNearCount: o.allyNearCount,
      enemyNearCount: o.enemyNearCount,
    })),
    players: (match.players ?? []).map((p) => ({
      role: p.role,
      preObjectiveDeaths: p.preObjectiveDeaths,
      costlyDeaths: p.costlyDeaths,
      isolatedDeaths: p.isolatedDeaths,
      teamfightSurvivalRate: p.teamfightSurvivalRate,
      effectiveDamageRatio: p.effectiveDamageRatio,
      damageDealtToTurrets: p.damageDealtToTurrets,
    })),
  };
}

export function evaluateMatchFourPillars(match: AnalyzedMatch): SingleMatchFourPillarSummary {
  return toMatchFourPillarsView(evaluateDomainMatchFourPillars(toWinPillarMatchInput(match)));
}

export function computeTeamPillarEvidence(matches: AnalyzedMatch[]): TeamPillarEvidenceStat[] {
  return toTeamPillarEvidenceView(
    computeDomainTeamPillarEvidence(matches.map(toWinPillarMatchInput))
  );
}

export function evaluateDiagnosticQuadrant(
  fourPillars: SingleMatchFourPillarSummary,
  scorecard: PlayerRoleScorecard
): DiagnosticQuadrantEvaluation {
  const result = evaluateQuadrant({
    teamPassCount: fourPillars.passCount,
    playerScore: scorecard.totalScore,
    playerGrade: scorecard.grade ?? '',
    gradeCapped: Boolean(scorecard.gradeCapped),
  });
  return toQuadrantView(result);
}

export function computeTeamFourPillarSummary(matches: AnalyzedMatch[]): TeamFourPillarAggregate {
  const summary = computeDomainTeamPillarSummary(matches.map(toWinPillarMatchInput));
  return {
    ...summary,
    avgGd15: summary.avgGd15 ?? 0,
    objSecureRate: summary.objSecureRate ?? 0,
    avgTfSurvival: summary.avgTfSurvival ?? 0,
    avgEffDmgRatio: summary.avgEffDmgRatio ?? 0,
  };
}
