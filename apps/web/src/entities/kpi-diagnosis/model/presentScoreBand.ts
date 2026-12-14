import {
  computeTeamKpiWinEvidence as computeDomainTeamKpiWinEvidence,
  computeTeamScore100 as computeDomainTeamScore100,
  type DualAxisPatternId,
  evaluateDualAxisVerdict,
  KPI_DIAGNOSIS_POLICY,
  type KpiGrade,
  scoreToGradeBand,
  type TeamKpiEvidenceMatchInput,
  type TeamScoreRowInput,
} from '@riftpulse/domain';
import {
  DUAL_AXIS_PATTERN_META_BY_ID,
  KPI_GRADE_BAND_LABELS,
  TEAM_KPI_EVIDENCE_META,
} from './kpiMeta.ts';
import type {
  DualAxisDiagnosis,
  ScoreBandLabel,
  ScoreBandResult,
  TeamKpiWinEvidence,
  TeamScore100,
} from './kpiTypes.ts';

const PASS_CUTOFF = KPI_DIAGNOSIS_POLICY.dualAxisPassCutoff;

export function gradeToStatusLabel(grade: KpiGrade): ScoreBandLabel {
  return KPI_GRADE_BAND_LABELS[grade];
}

export function presentScoreBand(score: number, cappedAtB = false): ScoreBandResult {
  const result = scoreToGradeBand(score, cappedAtB);
  return {
    score: result.score,
    grade: result.grade,
    statusLabel: gradeToStatusLabel(result.grade),
  };
}

export function presentTeamScore100(rows: readonly TeamScoreRowInput[]): TeamScore100 {
  const result = computeDomainTeamScore100(rows);
  return {
    totalScore: result.totalScore,
    grade: result.grade,
    statusLabel: gradeToStatusLabel(result.grade),
    itemPoints: result.itemPoints,
  };
}

export function presentTeamKpiWinEvidence(
  matches: readonly TeamKpiEvidenceMatchInput[]
): TeamKpiWinEvidence[] {
  const evidence = computeDomainTeamKpiWinEvidence(matches);
  return evidence.map((item) => {
    const meta = TEAM_KPI_EVIDENCE_META[item.kpiId];
    return {
      kpiId: item.kpiId,
      label: meta.label,
      targetLabel: meta.targetLabel,
      metWinRate: item.metWinRate,
      missWinRate: item.missWinRate,
      metSample: item.metSample,
      missSample: item.missSample,
      winRateGap: item.winRateGap,
      note: meta.note,
    };
  });
}

function findPatternMeta(patternId: DualAxisPatternId) {
  return DUAL_AXIS_PATTERN_META_BY_ID[patternId];
}

export interface PresentDualAxisInput {
  targetLabel: string;
  individualScore: number;
  contributionScore: number;
  individualCapped?: boolean;
  individualCapReason?: string | null;
  individualGradeOverride?: KpiGrade;
  contributionGradeOverride?: KpiGrade;
  layerBreakdown?: {
    commonScore: number;
    roleScore: number;
    archetypeScore: number;
  };
}

function buildDualAxisVerdictCopy(params: {
  patternId: DualAxisPatternId;
  targetLabel: string;
  indScore: number;
  contribScore: number;
  gapDelta: number;
  hasLargeGap: boolean;
  layerBreakdown?: PresentDualAxisInput['layerBreakdown'];
}): { headline: string; summary: string } {
  const { patternId, targetLabel, indScore, contribScore, gapDelta, hasLargeGap, layerBreakdown } =
    params;
  const layerSummary = layerBreakdown
    ? `3계층 개인 수행(공통 ${layerBreakdown.commonScore} · 역할 ${layerBreakdown.roleScore} · 성향 ${layerBreakdown.archetypeScore})`
    : `개인 토탈 수행(${indScore}점)`;

  switch (patternId) {
    case 'ideal_sync': {
      const suffix = hasLargeGap
        ? ` 다만 두 축 간 ${Math.abs(gapDelta)}점 편차가 있으므로 ${gapDelta > 0 ? '오브젝트 선합류·턴 환원' : '개인 라인전·CS 체급'}을 미세 조정하면 완성도가 더욱 올라갑니다.`
        : ' 두 축이 균형을 이루고 있습니다. 현재 루틴을 유지하세요.';
      return {
        headline: `개인 토탈(${indScore}점)과 팀 기여(${contribScore}점)가 모두 ${PASS_CUTOFF}점 이상 안정권 — 내 성장이 팀 이득으로 연결 중`,
        summary: `${targetLabel}의 ${layerSummary}과 본인 팀 기여(${contribScore}점)가 모두 ${PASS_CUTOFF}점 기준선을 넘었습니다.${suffix}`,
      };
    }
    case 'solo_play':
      return {
        headline: `개인 토탈(${indScore}점)은 ${PASS_CUTOFF}점 이상이나 본인 팀 기여(${contribScore}점)가 미달 — 턴 환원 필요`,
        summary: `라인전·체급·챔프 본분은 잘 수행했지만, 오브젝트 직전 생존·교전 합류·시야 분담·포탑 전환으로 연결되는 팀 공헌이 ${PASS_CUTOFF}점 기준선에 못 미칩니다. 개인플레이 비중을 줄이고 45초 전 선합류로 체급을 팀 턴에 실어주세요.`,
      };
    case 'over_sacrifice':
      return {
        headline: `본인 팀 기여(${contribScore}점)는 ${PASS_CUTOFF}점 이상이나 개인 토탈(${indScore}점)이 미달 — 체급 관리 필요`,
        summary: `팀 교전 합류와 시야·오브젝트 기여는 헌신적이지만, 조기 로밍·합류 과정에서 본인 CS·15분 격차·역할 기본기가 ${PASS_CUTOFF}점 아래로 떨어졌습니다. 움직이기 전 본인 웨이브 1턴 정리를 먼저 챙기세요.`,
      };
    case 'both_low': {
      const commonPart = layerBreakdown
        ? `공통 ${layerBreakdown.commonScore}/40`
        : `${indScore}/100`;
      return {
        headline: `개인 토탈(${indScore}점)과 본인 팀 기여(${contribScore}점)가 모두 ${PASS_CUTOFF}점 미만 — 핵심 마지노선부터 복구`,
        summary: `개인 체급 형성(${commonPart})과 팀 턴 합류(${contribScore}/100)가 동시에 흔들리고 있습니다. 15분 격차 방어·고립 데스 억제·오브젝트 60초 전 생존 3가지부터 단계적으로 회복하세요.`,
      };
    }
  }
}

export function presentDualAxisDiagnosis(input: PresentDualAxisInput): DualAxisDiagnosis {
  const indBand = presentScoreBand(input.individualScore, Boolean(input.individualCapped));
  const contribBand = presentScoreBand(input.contributionScore);
  const verdict = evaluateDualAxisVerdict(indBand.score, contribBand.score);
  const meta = findPatternMeta(verdict.patternId);
  const { headline, summary } = buildDualAxisVerdictCopy({
    patternId: verdict.patternId,
    targetLabel: input.targetLabel,
    indScore: indBand.score,
    contribScore: contribBand.score,
    gapDelta: verdict.gapDelta,
    hasLargeGap: verdict.hasLargeGap,
    layerBreakdown: input.layerBreakdown,
  });

  const capSuffix =
    input.individualCapped && input.individualCapReason ? ` (${input.individualCapReason})` : '';

  const indGrade = input.individualGradeOverride ?? indBand.grade;
  const contribGrade = input.contributionGradeOverride ?? contribBand.grade;

  return {
    patternId: verdict.patternId,
    tag: meta.tag,
    headline,
    summary: `${summary}${capSuffix}`,
    individualScore: indBand.score,
    individualGrade: indGrade,
    individualStatusLabel: gradeToStatusLabel(indGrade),
    contributionScore: contribBand.score,
    contributionGrade: contribGrade,
    contributionStatusLabel: gradeToStatusLabel(contribGrade),
    gapDelta: verdict.gapDelta,
  };
}
