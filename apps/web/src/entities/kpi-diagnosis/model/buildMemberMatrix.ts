import type { CrossDiagnosisPatternId, KpiHorizon } from '@riftpulse/domain';
import type {
  AnalyzedMatch,
  PlayerMatchMetrics,
  RosterMember,
} from '../../../shared/model/index.ts';
import { classifyCrossPattern } from './buildCrossDiagnosisInsights.ts';
import type { MemberCrossProfile, PersonalTeamContributionScore } from './crossDiagnosisTypes.ts';
import { evaluateIndividualKpis } from './evaluateIndividualKpis.ts';
import { buildIndividualThreeLayerScore } from './evaluateIndividualThreeLayer.ts';
import { buildPersonalTeamContributionScore } from './evaluatePersonalContribution.ts';
import { getPrimaryRoleFromPlayers } from './kpiMathHelpers.ts';
import type { KpiScorecardRow } from './kpiTypes.ts';

const MEMBER_PATTERN_LABELS: Readonly<Record<CrossDiagnosisPatternId, string>> = {
  ideal_sync: '이상적 싱크',
  ind_high_team_low: '개인플레이 경향',
  team_high_ind_low: '희생 · 과합류',
  both_low: '동시 교정 필요',
};

function selectHorizonMatchesForMatrix(
  sortedMatches: AnalyzedMatch[],
  horizon: KpiHorizon,
  resolvedMatchId: string | null
): AnalyzedMatch[] {
  if (horizon === 'recent10') return sortedMatches.slice(0, 10);
  if (horizon === 'recent5') return sortedMatches.slice(0, 5);
  if (horizon === 'single' && resolvedMatchId) {
    return sortedMatches.filter((m) => m.matchId === resolvedMatchId);
  }
  return sortedMatches;
}

function resolveMemberLeakage(
  matchCount: number,
  indRows: KpiScorecardRow[],
  contrib: PersonalTeamContributionScore | null
): string {
  if (matchCount === 0) return '출전 기록 없음';
  const worstInd = indRows
    .filter((r) => r.status !== 'missing')
    .sort((a, b) => b.severityScore - a.severityScore)[0];
  const worstContrib = contrib
    ? [...contrib.rows].sort((a, b) => b.severityScore - a.severityScore)[0]
    : null;

  if (worstContrib && (!worstInd || worstContrib.severityScore > worstInd.severityScore)) {
    return `${worstContrib.shortLabel} (${worstContrib.actualDisplay})`;
  }
  if (worstInd) {
    return `${worstInd.shortLabel} (${worstInd.actualDisplay})`;
  }
  return '기준 충족';
}

function evaluateSingleMemberProfile(
  member: RosterMember,
  horizonMatches: AnalyzedMatch[]
): MemberCrossProfile {
  const mMatches = horizonMatches.filter((m) =>
    m.players.some((p) => p.memberKey === member.memberKey)
  );
  const mPlayers = mMatches
    .map((m) => m.players.find((p) => p.memberKey === member.memberKey))
    .filter((p): p is PlayerMatchMetrics => Boolean(p));
  const pRole = getPrimaryRoleFromPlayers(mPlayers);
  const mIndRows = evaluateIndividualKpis(mMatches, member.memberKey, pRole);
  const mThreeLayer =
    mMatches.length > 0
      ? buildIndividualThreeLayerScore(mMatches, mIndRows, member.memberKey, pRole)
      : null;
  const mContrib =
    mMatches.length > 0
      ? buildPersonalTeamContributionScore(mMatches, member.memberKey, pRole)
      : null;
  const mIndScore = mThreeLayer ? mThreeLayer.totalScore : 0;
  const mContribScore = mContrib ? mContrib.totalScore : 0;
  const mPattern = classifyCrossPattern(mIndScore, mContribScore);
  const wins = mMatches.filter((m) => m.win).length;

  return {
    memberKey: member.memberKey,
    displayName: member.displayName,
    primaryRole: pRole,
    games: mMatches.length,
    wins,
    winRate: mMatches.length > 0 ? Math.round((wins / mMatches.length) * 100) : 0,
    indScorePct: mIndScore,
    teamScorePct: mContribScore,
    gap: mIndScore - mContribScore,
    patternId: mPattern.id,
    patternLabel: MEMBER_PATTERN_LABELS[mPattern.id],
    keyLeakage: resolveMemberLeakage(mMatches.length, mIndRows, mContrib),
  };
}

export function buildMemberMatrix(
  sortedMatches: AnalyzedMatch[],
  roster: RosterMember[],
  horizon: KpiHorizon,
  resolvedMatchId: string | null
): MemberCrossProfile[] {
  const horizonMatches = selectHorizonMatchesForMatrix(sortedMatches, horizon, resolvedMatchId);
  return roster.map((member) => evaluateSingleMemberProfile(member, horizonMatches));
}
