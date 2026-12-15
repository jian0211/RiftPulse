import type { KpiHorizon } from '@riftpulse/domain';
import {
  type AnalyzedMatch,
  type PlayerMatchMetrics,
  ROLE_LABELS,
  type Role,
  type RosterMember,
} from '../../../shared/model/index.ts';
import {
  buildCompetencyEvaluations,
  buildDetailParagraphs,
  buildPhaseBreakdowns,
  classifyCrossPattern,
  summarizeRows,
} from './buildCrossDiagnosisInsights.ts';
import { buildDataGapSuggestions, buildTopActionItems } from './buildKpiTopActions.ts';
import { buildMemberMatrix } from './buildMemberMatrix.ts';
import { buildPersonalDualTopActions } from './buildPersonalDualActions.ts';
import { HORIZON_LABELS } from './crossDiagnosisSpecs.ts';
import type {
  AvailableRoleSummary,
  IndividualThreeLayerScore,
  KpiCrossDiagnosisReport,
  PersonalTeamContributionScore,
} from './crossDiagnosisTypes.ts';
import { evaluateIndividualKpis } from './evaluateIndividualKpis.ts';
import {
  buildDualAxisDiagnosis,
  buildIndividualThreeLayerScore,
  computeTeamScore100,
} from './evaluateIndividualThreeLayer.ts';
import { buildPersonalTeamContributionScore } from './evaluatePersonalContribution.ts';
import { evaluateTeamKpis } from './evaluateTeamKpis.ts';
import { fmtSigned, getPrimaryRoleFromPlayers, resolveDominantRole } from './kpiMathHelpers.ts';

function computeAvailableRoles(
  memberAllMatches: AnalyzedMatch[],
  targetScope: string,
  isTeam: boolean
): AvailableRoleSummary[] {
  if (isTeam) return [];
  const roleCountMap = new Map<Role, { games: number; wins: number }>();
  for (const m of memberAllMatches) {
    const p = m.players.find((pl) => pl.memberKey === targetScope);
    if (!p) continue;
    const cur = roleCountMap.get(p.role) ?? { games: 0, wins: 0 };
    cur.games += 1;
    if (m.win) cur.wins += 1;
    roleCountMap.set(p.role, cur);
  }
  return Array.from(roleCountMap.entries())
    .map(([role, stats]) => ({
      role,
      label: ROLE_LABELS[role],
      games: stats.games,
      wins: stats.wins,
      winRate: stats.games > 0 ? Math.round((stats.wins / stats.games) * 100) : 0,
    }))
    .sort((a, b) => b.games - a.games);
}

function sliceByHorizon(
  availableMatches: AnalyzedMatch[],
  horizon: KpiHorizon,
  selectedMatchId?: string | null
): { scopedMatches: AnalyzedMatch[]; resolvedMatchId: string | null } {
  if (horizon === 'recent10') {
    return { scopedMatches: availableMatches.slice(0, 10), resolvedMatchId: null };
  }
  if (horizon === 'recent5') {
    return { scopedMatches: availableMatches.slice(0, 5), resolvedMatchId: null };
  }
  if (horizon === 'single') {
    const picked =
      (selectedMatchId ? availableMatches.find((m) => m.matchId === selectedMatchId) : null) ??
      availableMatches[0];
    return {
      scopedMatches: picked ? [picked] : [],
      resolvedMatchId: picked ? picked.matchId : null,
    };
  }
  return { scopedMatches: availableMatches, resolvedMatchId: null };
}

interface ResolvedDiagnosisScope {
  targetScope: string;
  isTeam: boolean;
  horizon: KpiHorizon;
  sortedMatches: AnalyzedMatch[];
  availableRoles: AvailableRoleSummary[];
  effectiveRoleFilter: Role | 'ALL';
  availableMatches: AnalyzedMatch[];
  scopedMatches: AnalyzedMatch[];
  resolvedMatchId: string | null;
  targetRole: Role | null;
  targetLabel: string;
}

function resolveDiagnosisScope(
  allMatches: AnalyzedMatch[],
  roster: RosterMember[],
  options: {
    targetScope?: string;
    horizon?: KpiHorizon;
    selectedMatchId?: string | null;
    roleFilter?: Role | 'ALL';
  }
): ResolvedDiagnosisScope {
  const targetScope = options.targetScope || 'TEAM';
  const horizon: KpiHorizon = options.horizon || 'all';
  const requestedRoleFilter: Role | 'ALL' = options.roleFilter || 'ALL';
  const isTeam = targetScope === 'TEAM';

  const sortedMatches = [...allMatches].sort((a, b) => b.gameCreation - a.gameCreation);
  const memberAllMatches = isTeam
    ? sortedMatches
    : sortedMatches.filter((m) => m.players.some((p) => p.memberKey === targetScope));

  const availableRoles = computeAvailableRoles(memberAllMatches, targetScope, isTeam);
  const canApplyRole =
    !isTeam &&
    requestedRoleFilter !== 'ALL' &&
    availableRoles.some((r) => r.role === requestedRoleFilter);
  const effectiveRoleFilter: Role | 'ALL' = canApplyRole ? requestedRoleFilter : 'ALL';

  const availableMatches =
    effectiveRoleFilter !== 'ALL'
      ? memberAllMatches.filter((m) =>
          m.players.some((p) => p.memberKey === targetScope && p.role === effectiveRoleFilter)
        )
      : memberAllMatches;

  const { scopedMatches, resolvedMatchId } = sliceByHorizon(
    availableMatches,
    horizon,
    options.selectedMatchId
  );

  const targetPlayers = isTeam
    ? []
    : scopedMatches
        .map((m) => m.players.find((p) => p.memberKey === targetScope))
        .filter((p): p is PlayerMatchMetrics => Boolean(p));

  const targetRole = isTeam
    ? null
    : effectiveRoleFilter !== 'ALL'
      ? effectiveRoleFilter
      : getPrimaryRoleFromPlayers(targetPlayers);
  const matchedMember = isTeam ? null : (roster.find((r) => r.memberKey === targetScope) ?? null);
  const targetLabel = isTeam
    ? '팀 전체'
    : matchedMember?.displayName || targetPlayers[0]?.displayName || targetScope;

  return {
    targetScope,
    isTeam,
    horizon,
    sortedMatches,
    availableRoles,
    effectiveRoleFilter,
    availableMatches,
    scopedMatches,
    resolvedMatchId,
    targetRole,
    targetLabel,
  };
}

export function computeKpiCrossDiagnosis(
  allMatches: AnalyzedMatch[],
  roster: RosterMember[],
  options: {
    targetScope?: string;
    horizon?: KpiHorizon;
    selectedMatchId?: string | null;
    roleFilter?: Role | 'ALL';
  } = {}
): KpiCrossDiagnosisReport {
  const scope = resolveDiagnosisScope(allMatches, roster, options);
  const { scopedMatches, targetScope, targetRole, targetLabel, isTeam, horizon } = scope;
  const hasMatches = scopedMatches.length > 0;

  const individualKpis = evaluateIndividualKpis(scopedMatches, targetScope, targetRole);
  const teamKpis = evaluateTeamKpis(scopedMatches);
  const individualSummary = summarizeRows(individualKpis);
  const teamSummary = summarizeRows(teamKpis);
  const competencies = buildCompetencyEvaluations(individualKpis, teamKpis);

  const teamScore100 = computeTeamScore100(teamKpis);
  const individualThreeLayer = hasMatches
    ? buildIndividualThreeLayerScore(scopedMatches, individualKpis, targetScope, targetRole)
    : null;
  const personalTeamContribution = hasMatches
    ? buildPersonalTeamContributionScore(scopedMatches, targetScope, targetRole)
    : null;
  const dualAxisVerdict = buildDualAxisDiagnosis(
    targetLabel,
    individualThreeLayer,
    personalTeamContribution
  );

  const indAxisScore100 = individualThreeLayer?.totalScore ?? individualSummary.scorePct;
  const teamAxisScore100 =
    !isTeam && personalTeamContribution
      ? personalTeamContribution.totalScore
      : teamScore100.totalScore;
  const pattern = classifyCrossPattern(indAxisScore100, teamAxisScore100);
  const memberMatrix = buildMemberMatrix(
    scope.sortedMatches,
    roster,
    horizon,
    scope.resolvedMatchId
  );
  const weakestComp =
    [...competencies]
      .filter((c) => c.status !== 'missing')
      .sort((a, b) => a.scorePct - b.scorePct)[0] ?? competencies[0];

  const wins = scopedMatches.filter((m) => m.win).length;
  const losses = scopedMatches.length - wins;
  const winRate = hasMatches ? Math.round((wins / scopedMatches.length) * 100) : 0;
  const axisBLabel = isTeam ? '팀 운영 KPI' : '본인 팀 기여 KPI';
  const gapSummary = hasMatches
    ? `개인 토탈 ${indAxisScore100}점 vs ${axisBLabel} ${teamAxisScore100}점 (격차 ${fmtSigned(
        indAxisScore100 - teamAxisScore100,
        '점'
      )})`
    : '선택된 필터에 해당하는 경기가 없습니다.';

  const individualTopActions = hasMatches
    ? buildTopActionItems(individualKpis, [], null, targetLabel)
    : [];

  return {
    targetScope,
    targetLabel,
    targetRole,
    roleFilter: scope.effectiveRoleFilter,
    availableRoles: scope.availableRoles,
    horizon,
    horizonLabel: HORIZON_LABELS[horizon],
    selectedMatchId: scope.resolvedMatchId,
    availableMatches: scope.availableMatches,
    scopedMatches,
    matchCount: scopedMatches.length,
    wins,
    losses,
    winRate,
    individualSummary,
    teamSummary,
    competencies,
    individualKpis,
    teamKpis,
    crossDiagnosis: {
      patternId: pattern.id,
      patternTitle: pattern.title,
      patternTag: pattern.tag,
      headline: hasMatches
        ? `${targetLabel} (${HORIZON_LABELS[horizon]} · ${scopedMatches.length}경기): ${pattern.title}`
        : '선택된 조건의 경기 데이터가 없습니다',
      gapSummary,
      primaryCompetencyLabel: weakestComp ? weakestComp.title : '-',
      detailParagraphs: hasMatches
        ? buildDetailParagraphs({
            patternId: pattern.id,
            targetLabel,
            axisBLabel,
            indAxisScore100,
            teamAxisScore100,
            wins,
            losses,
            winRate,
            individualKpis,
            teamKpis,
            weakestComp,
          })
        : [],
      phaseBreakdowns: buildPhaseBreakdowns(scopedMatches),
      memberMatrix,
    },
    topActions: hasMatches
      ? buildTopActionItems(individualKpis, teamKpis, pattern.id, targetLabel)
      : [],
    individualTopActions,
    personalDualTopActions: hasMatches
      ? buildPersonalDualTopActions(
          individualTopActions,
          personalTeamContribution,
          dualAxisVerdict,
          targetLabel
        )
      : [],
    teamScore100,
    individualThreeLayer,
    personalTeamContribution,
    dualAxisVerdict,
    dataGapSuggestions: buildDataGapSuggestions(individualKpis, teamKpis),
  };
}

export function evaluateMemberThreeLayerForMatches(
  matches: AnalyzedMatch[],
  memberKey: string | null,
  role?: Role | null
): IndividualThreeLayerScore | null {
  if (matches.length === 0) return null;
  const scoped = memberKey
    ? matches.filter((m) =>
        m.players.some((p) => p.memberKey === memberKey && (!role || p.role === role))
      )
    : matches;
  if (scoped.length === 0) return null;
  const targetRole = role ?? (memberKey ? resolveDominantRole(scoped, memberKey) : null);
  const indRows = evaluateIndividualKpis(scoped, memberKey ?? 'TEAM', targetRole);
  return buildIndividualThreeLayerScore(scoped, indRows, memberKey ?? 'TEAM', targetRole);
}

export function evaluateMemberContributionForMatches(
  matches: AnalyzedMatch[],
  memberKey: string,
  role?: Role | null
): PersonalTeamContributionScore | null {
  if (matches.length === 0) return null;
  const scoped = matches.filter((m) =>
    m.players.some((p) => p.memberKey === memberKey && (!role || p.role === role))
  );
  if (scoped.length === 0) return null;
  const targetRole = role ?? resolveDominantRole(scoped, memberKey);
  return buildPersonalTeamContributionScore(scoped, memberKey, targetRole);
}
