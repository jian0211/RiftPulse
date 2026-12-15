import {
  baselinePctToPoints,
  classifyDualAxis70 as classifyDomainDualAxis70,
  DUAL_AXIS_PASS_CUTOFF as DOMAIN_DUAL_AXIS_PASS_CUTOFF,
  type DualAxisPatternId,
  type KpiId,
} from '@riftpulse/domain';
import type { AnalyzedMatch, Role } from '../../../shared/model/index.ts';
import type {
  IndividualLayerMetricRow,
  IndividualThreeLayerScore,
  PersonalTeamContributionScore,
} from './crossDiagnosisTypes.ts';
import { evaluateArchetypeLayer3 } from './evaluateArchetypeLayer3.ts';
import { buildLayer2RoleScoreAndMetrics } from './evaluateLayer2Role.ts';
import { clamp, collectAppearances, getMatchGoldDiff15 } from './kpiMathHelpers.ts';
import type {
  DualAxisDiagnosis,
  KpiScorecardRow,
  ScoreBandResult,
  TeamKpiWinEvidence,
  TeamScore100,
} from './kpiTypes.ts';
import {
  presentDualAxisDiagnosis,
  presentScoreBand,
  presentTeamKpiWinEvidence,
  presentTeamScore100,
} from './presentScoreBand.ts';

export const DUAL_AXIS_PASS_CUTOFF = DOMAIN_DUAL_AXIS_PASS_CUTOFF;

export function scoreToBand(score: number, cappedAtB = false): ScoreBandResult {
  return presentScoreBand(score, cappedAtB);
}

export function computeTeamScore100(teamKpis: KpiScorecardRow[]): TeamScore100 {
  return presentTeamScore100(teamKpis);
}

export function computeTeamKpiWinEvidence(matches: AnalyzedMatch[]): TeamKpiWinEvidence[] {
  return presentTeamKpiWinEvidence(
    matches.map((m) => ({
      win: Boolean(m.win),
      goldDiff15: getMatchGoldDiff15(m),
      hasThrow: Boolean(m.throwPoint),
      players: (m.players || []).map((p) => ({
        vspm: p.vspm || 0,
        controlWardsBought: p.controlWardsBought || 0,
        damageDealtToTurrets: p.damageDealtToTurrets || 0,
      })),
      objectives: (m.objectiveWindows || []).map((o) => ({
        securedByUs: Boolean(o.securedByUs),
        allyNearCount: o.allyNearCount ?? 0,
        aftermathRating: o.aftermathRating,
      })),
      missedConversionCount: (m.missedOpportunities || []).filter(
        (mo) => mo.type === 'POST_FIGHT_OBJ_MISS' || mo.type === 'POST_KILL_TURRET_WASTE'
      ).length,
    }))
  );
}

export function classifyDualAxis70(
  individualScore: number,
  teamOrContribScore: number
): DualAxisPatternId {
  return classifyDomainDualAxis70(individualScore, teamOrContribScore);
}

export function buildDualAxisDiagnosis(
  targetLabel: string,
  individual: IndividualThreeLayerScore | null,
  contribution: PersonalTeamContributionScore | null
): DualAxisDiagnosis | null {
  if (!individual || !contribution) return null;
  return presentDualAxisDiagnosis({
    targetLabel,
    individualScore: individual.totalScore,
    contributionScore: contribution.totalScore,
    individualGradeOverride: individual.grade,
    contributionGradeOverride: contribution.grade,
    layerBreakdown: {
      commonScore: individual.commonScore,
      roleScore: individual.roleScore,
      archetypeScore: individual.archetypeScore,
    },
  });
}

export function buildIndividualThreeLayerScore(
  scopedMatches: AnalyzedMatch[],
  individualKpis: KpiScorecardRow[],
  targetScope: string,
  targetRole: Role | null
): IndividualThreeLayerScore | null {
  const apps = collectAppearances(scopedMatches, targetScope);
  if (apps.length === 0) return null;

  const commonIds: KpiId[] = ['ind_gd_csd_15', 'ind_cspm', 'ind_solo_deaths', 'ind_vspm'];
  const commonMetrics: IndividualLayerMetricRow[] = commonIds
    .map((id) => individualKpis.find((r) => r.id === id))
    .filter((r): r is KpiScorecardRow => Boolean(r))
    .map((r) => ({
      id: r.id,
      layer: 'common',
      label: r.label,
      shortLabel: r.shortLabel,
      actualDisplay: r.actualDisplay,
      baselineDisplay: r.baselineDisplay,
      points: Math.round(baselinePctToPoints(r.baselinePct, 10) * 10) / 10,
      maxPoints: 10,
      baselinePct: r.baselinePct ?? 0,
      status: r.status,
      statusLabel: r.statusLabel,
      winAvgDisplay: r.winAvgDisplay,
      lossAvgDisplay: r.lossAvgDisplay,
      note: r.measurementNote,
    }));

  const commonScore = Math.round(commonMetrics.reduce((s, m) => s + m.points, 0));
  const { roleScore, roleMetrics } = buildLayer2RoleScoreAndMetrics(apps, targetRole);
  const { archetypeScore, primaryArchetypes, archetypeMetrics } = evaluateArchetypeLayer3(apps);

  const coreFailures = [...commonMetrics, ...roleMetrics].filter((m) => m.status === 'fail').length;
  const gradeCapped = coreFailures >= 2;
  const rawTotal = clamp(commonScore + roleScore + archetypeScore, 0, 100);
  const band = scoreToBand(rawTotal, gradeCapped);

  return {
    totalScore: band.score,
    grade: band.grade,
    statusLabel: band.statusLabel,
    gradeCapped,
    capReason: gradeCapped
      ? `공통·역할 기본 지표 ${coreFailures}개 미달로 Guardrail 발동 (최고 B등급 제한)`
      : null,
    commonScore,
    roleScore,
    archetypeScore,
    primaryArchetypes,
    commonMetrics,
    roleMetrics,
    archetypeMetrics,
  };
}
