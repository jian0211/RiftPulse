import { z } from 'zod';
import { clampNumber, DomainError, round1 } from '../shared/index.ts';
import { KPI_DIAGNOSIS_POLICY } from './policy.ts';
import {
  type DualAxisPatternId,
  type DualAxisVerdictDomainResult,
  type KpiGrade,
  type ScoreBandDomainResult,
  type TeamScore100DomainResult,
  type TeamScoreRowInput,
  teamScoreRowInputSchema,
} from './schema.ts';

export const DUAL_AXIS_PASS_CUTOFF = KPI_DIAGNOSIS_POLICY.dualAxisPassCutoff;

const finiteNumberSchema = z.number().finite();
const teamScoreRowsArraySchema = z.array(teamScoreRowInputSchema);

export function scoreToGradeBand(score: number, cappedAtB = false): ScoreBandDomainResult {
  if (!Number.isFinite(score)) {
    throw new DomainError('INVALID_INPUT', `유효하지 않은 KPI 점수입니다: ${String(score)}`);
  }

  const normalized = clampNumber(Math.round(score), 0, 100);
  const g = KPI_DIAGNOSIS_POLICY.grades;
  let grade: KpiGrade = 'D';
  if (normalized >= g.S) grade = 'S';
  else if (normalized >= g.A) grade = 'A';
  else if (normalized >= g.B) grade = 'B';
  else if (normalized >= g.C) grade = 'C';

  if (cappedAtB && (grade === 'S' || grade === 'A')) {
    grade = 'B';
  }

  return { score: normalized, grade };
}

export function baselinePctToPoints(baselinePct: number | null, maxPoints: number): number {
  if (!Number.isFinite(maxPoints) || maxPoints < 0) {
    throw new DomainError('INVALID_INPUT', '변별 곡선 계산 입력이 유효하지 않습니다.');
  }
  if (baselinePct === null) return 0;
  if (!Number.isFinite(baselinePct)) {
    throw new DomainError('INVALID_INPUT', '변별 곡선 계산 입력이 유효하지 않습니다.');
  }

  const c = KPI_DIAGNOSIS_POLICY.discriminationCurve;
  const ratio =
    baselinePct >= c.baselineThresholdPct
      ? c.baselineWeightRatio +
        Math.min(1, (baselinePct - c.baselineThresholdPct) / c.stretchSpanPct) *
          c.stretchWeightRatio
      : Math.max(0, (baselinePct / c.baselineThresholdPct) * c.baselineWeightRatio);

  return round1(clampNumber(ratio * maxPoints, 0, maxPoints));
}

export function computeTeamScore100(
  rowsInput: readonly TeamScoreRowInput[]
): TeamScore100DomainResult {
  const parsed = teamScoreRowsArraySchema.safeParse(rowsInput);
  if (!parsed.success) {
    throw new DomainError('INVALID_INPUT', '팀 KPI 점수 행 입력이 스키마와 일치하지 않습니다.', {
      details: { issues: parsed.error.issues },
    });
  }

  const active = parsed.data.filter((r) => r.status !== 'missing');
  const itemPoints: Record<string, number> = {};
  if (active.length === 0) {
    return { totalScore: 0, grade: 'D', itemPoints };
  }

  const maxPerItem = KPI_DIAGNOSIS_POLICY.teamItemMaxPoints;
  let total = 0;
  for (const row of active) {
    const pts = baselinePctToPoints(row.baselinePct, maxPerItem);
    itemPoints[row.id] = Math.round(pts);
    total += pts;
  }

  const normalized = Math.round((total / (active.length * maxPerItem)) * 100);
  const band = scoreToGradeBand(normalized);
  return { totalScore: band.score, grade: band.grade, itemPoints };
}

export function classifyDualAxis70(
  individualScore: number,
  teamOrContribScore: number
): DualAxisPatternId {
  if (!finiteNumberSchema.safeParse(individualScore).success) {
    throw new DomainError(
      'INVALID_INPUT',
      `유효하지 않은 개인 점수입니다: ${String(individualScore)}`
    );
  }
  if (!finiteNumberSchema.safeParse(teamOrContribScore).success) {
    throw new DomainError(
      'INVALID_INPUT',
      `유효하지 않은 팀/기여 점수입니다: ${String(teamOrContribScore)}`
    );
  }

  const indGood = individualScore >= DUAL_AXIS_PASS_CUTOFF;
  const teamGood = teamOrContribScore >= DUAL_AXIS_PASS_CUTOFF;
  if (indGood && teamGood) return 'ideal_sync';
  if (indGood && !teamGood) return 'solo_play';
  if (!indGood && teamGood) return 'over_sacrifice';
  return 'both_low';
}

export function evaluateDualAxisVerdict(
  individualScore: number,
  contributionScore: number
): DualAxisVerdictDomainResult {
  const patternId = classifyDualAxis70(individualScore, contributionScore);
  const gapDelta = individualScore - contributionScore;
  return {
    patternId,
    individualScore,
    contributionScore,
    gapDelta,
    hasLargeGap: Math.abs(gapDelta) >= KPI_DIAGNOSIS_POLICY.dualAxisGapWarnDiff,
  };
}
