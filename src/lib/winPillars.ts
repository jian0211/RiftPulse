import {
  aggregateQuadrantDistribution,
  computeTeamPillarEvidence as computeDomainTeamPillarEvidence,
  computeTeamPillarSummary as computeDomainTeamPillarSummary,
  evaluateMatchFourPillars as evaluateDomainMatchFourPillars,
  evaluateQuadrant,
  type DiagnosticQuadrantId,
  type PillarStatus,
  type QuadrantEvalInput,
  type WinPillarId,
  type WinPillarMatchInput,
} from '@riftpulse/domain';
import {
  DIAGNOSTIC_QUADRANTS_META,
  EXCLUDED_NOISE_METRICS,
  type DiagnosticQuadrantEvaluation,
  type DiagnosticQuadrantMeta,
  type ExcludedNoiseMetric,
  type MemberQuadrantDistribution,
  type SingleMatchFourPillarSummary,
  type SingleMatchPillarEval,
  type TeamPillarEvidenceStat,
  toMatchFourPillarsView,
  toQuadrantDistributionView,
  toQuadrantView,
  toTeamPillarEvidenceView,
} from '@riftpulse/web/entities/win-pillar';
import type { AnalyzedMatch, PlayerRoleScorecard } from '../types/analytics.ts';
import { evaluateTwoLayerRoleScorecard } from './twoLayerBenchmarks.ts';

export {
  DIAGNOSTIC_QUADRANTS_META,
  EXCLUDED_NOISE_METRICS,
  type DiagnosticQuadrantEvaluation,
  type DiagnosticQuadrantId,
  type DiagnosticQuadrantMeta,
  type ExcludedNoiseMetric,
  type MemberQuadrantDistribution,
  type PillarStatus,
  type SingleMatchFourPillarSummary,
  type SingleMatchPillarEval,
  type TeamPillarEvidenceStat,
  type WinPillarId,
};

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
  const result = evaluateDomainMatchFourPillars(toWinPillarMatchInput(match));
  return toMatchFourPillarsView(result);
}

export function computeTeamPillarEvidence(matches: AnalyzedMatch[]): TeamPillarEvidenceStat[] {
  const items = computeDomainTeamPillarEvidence(matches.map(toWinPillarMatchInput));
  return toTeamPillarEvidenceView(items);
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
  // Legacy TeamFourPillarAggregate expects non-null numbers; new code should consume @riftpulse/domain directly.
  return {
    ...summary,
    avgGd15: summary.avgGd15 ?? 0,
    objSecureRate: summary.objSecureRate ?? 0,
    avgTfSurvival: summary.avgTfSurvival ?? 0,
    avgEffDmgRatio: summary.avgEffDmgRatio ?? 0,
  };
}

export function computeMemberQuadrantDistribution(
  matches: AnalyzedMatch[],
  memberKey: string
): MemberQuadrantDistribution {
  const entries: QuadrantEvalInput[] = [];
  for (const m of matches) {
    const me = m.players.find((p) => p.memberKey === memberKey);
    if (!me) continue;
    const enemy = (m.enemies || []).find((e) => e.role === me.role) || null;
    const fourPillars = evaluateDomainMatchFourPillars(toWinPillarMatchInput(m));
    const scorecard = evaluateTwoLayerRoleScorecard(me, enemy, m.gameDurationSec);
    entries.push({
      teamPassCount: fourPillars.passCount,
      playerScore: scorecard.totalScore,
      playerGrade: scorecard.grade ?? '',
      gradeCapped: Boolean(scorecard.gradeCapped),
    });
  }
  return toQuadrantDistributionView(aggregateQuadrantDistribution(entries));
}
