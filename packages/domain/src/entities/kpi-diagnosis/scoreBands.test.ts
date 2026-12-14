import { describe, expect, it } from 'vitest';
import { isDomainError } from '../shared/index.ts';
import {
  baselinePctToPoints,
  classifyDualAxis70,
  computeTeamScore100,
  DUAL_AXIS_PASS_CUTOFF,
  evaluateDualAxisVerdict,
  KPI_DIAGNOSIS_POLICY,
  scoreToGradeBand,
} from './index.ts';

describe('kpi-diagnosis 등급 · 변별 곡선 · 70점 2축 판정', () => {
  it('점수 구간 경계·클램프·반올림과 Guardrail B 상한을 정확히 등급화한다', () => {
    // Given
    const rawInputs = [90, 89, 80, 79, 70, 69, 55, 54, -10, 120, 89.5];

    // When
    const boundaries = rawInputs.map((s) => scoreToGradeBand(s));
    const cappedFromS = scoreToGradeBand(95, true);
    const cappedFromC = scoreToGradeBand(65, true);

    // Then
    expect(boundaries.map((b) => b.grade)).toEqual([
      'S',
      'A',
      'A',
      'B',
      'B',
      'C',
      'C',
      'D',
      'D',
      'S',
      'S',
    ]);
    expect(
      boundaries.every((b) => Number.isInteger(b.score) && b.score >= 0 && b.score <= 100)
    ).toBe(true);
    expect(cappedFromS).toEqual({ score: 95, grade: 'B' });
    expect(cappedFromC).toEqual({ score: 65, grade: 'C' });
  });

  it('변별 곡선(baselinePctToPoints)은 100% 기준 시 75%, 140% 달성 시 100% 배점을 부여한다', () => {
    // Given
    const maxPts = KPI_DIAGNOSIS_POLICY.teamItemMaxPoints;

    // When
    const nullPts = baselinePctToPoints(null, maxPts);
    const negPts = baselinePctToPoints(-20, maxPts);
    const zeroPts = baselinePctToPoints(0, maxPts);
    const basePts = baselinePctToPoints(100, maxPts);
    const halfStretchPts = baselinePctToPoints(120, maxPts);
    const fullStretchPts = baselinePctToPoints(140, maxPts);
    const overStretchPts = baselinePctToPoints(200, maxPts);

    // Then
    expect(nullPts).toBe(0);
    expect(negPts).toBe(0);
    expect(zeroPts).toBe(0);
    expect(basePts).toBe(15);
    expect(halfStretchPts).toBe(17.5);
    expect(fullStretchPts).toBe(20);
    expect(overStretchPts).toBe(20);
  });

  it('computeTeamScore100은 입력 변이 없이 누락 KPI를 제외하고 활성 KPI만으로 100점 환산한다', () => {
    // Given
    const rows = [
      { id: 'team_early_plates', status: 'pass' as const, baselinePct: 100 },
      { id: 'team_obj_setup', status: 'missing' as const, baselinePct: null },
      { id: 'team_vspm', status: 'pass' as const, baselinePct: 140 },
    ];
    const snapshot = JSON.stringify(rows);

    // When
    const emptyScore = computeTeamScore100([]);
    const onlyMissing = computeTeamScore100([
      { id: 'team_obj_setup', status: 'missing', baselinePct: null },
    ]);
    const mixedScore = computeTeamScore100(rows);

    // Then
    expect(JSON.stringify(rows)).toBe(snapshot);
    expect(emptyScore).toEqual({ totalScore: 0, grade: 'D', itemPoints: {} });
    expect(onlyMissing).toEqual({ totalScore: 0, grade: 'D', itemPoints: {} });
    expect(mixedScore.totalScore).toBe(88);
    expect(mixedScore.grade).toBe('A');
    expect(mixedScore.itemPoints).toEqual({ team_early_plates: 15, team_vspm: 20 });
  });

  it('단일 70점 2축 판정은 편차(15점+)가 있어도 숨겨진 덮어쓰기 없이 70점 기준으로 분류한다', () => {
    // Given
    const cutoff = DUAL_AXIS_PASS_CUTOFF;

    // When
    const verdict = evaluateDualAxisVerdict(86, 71);
    const boundaryExact = evaluateDualAxisVerdict(cutoff, cutoff);
    const narrowGap = evaluateDualAxisVerdict(84, 70);
    const soloPlay = classifyDualAxis70(cutoff, cutoff - 1);
    const overSacrifice = classifyDualAxis70(cutoff - 1, cutoff);
    const bothLow = classifyDualAxis70(cutoff - 1, cutoff - 1);

    // Then
    expect(verdict.patternId).toBe('ideal_sync');
    expect(verdict.gapDelta).toBe(15);
    expect(verdict.hasLargeGap).toBe(true);
    expect(boundaryExact.patternId).toBe('ideal_sync');
    expect(narrowGap.gapDelta).toBe(14);
    expect(narrowGap.hasLargeGap).toBe(false);
    expect(soloPlay).toBe('solo_play');
    expect(overSacrifice).toBe('over_sacrifice');
    expect(bothLow).toBe('both_low');
  });

  it('NaN·음수 maxPoints·잘못된 행 입력 전달 시 INVALID_INPUT DomainError를 던진다', () => {
    // Given
    const badCalls = [
      () => scoreToGradeBand(Number.NaN),
      () => baselinePctToPoints(null, -5),
      () => baselinePctToPoints(Number.NaN, 20),
      () => classifyDualAxis70(Number.POSITIVE_INFINITY, 70),
      () => evaluateDualAxisVerdict(Number.NaN, 70),
      () => computeTeamScore100([{ id: 'x', status: 'invalid' as never, baselinePct: 100 }]),
    ];

    // When
    const errors: unknown[] = [];
    for (const run of badCalls) {
      try {
        run();
      } catch (error) {
        errors.push(error);
      }
    }

    // Then
    expect(errors).toHaveLength(6);
    for (const err of errors) {
      expect(isDomainError(err)).toBe(true);
      if (isDomainError(err)) expect(err.code).toBe('INVALID_INPUT');
    }
  });
});
