import { describe, expect, it } from 'vitest';
import {
  averageNumbers,
  averageOptional,
  clampNumber,
  computeWinRateSplit,
  round1,
  round2,
} from './matchMath.ts';

describe('shared/matchMath 순수 수학·승률 분기 유틸', () => {
  it('빈 배열 및 null 혼합 배열의 평균을 안전하게 계산한다', () => {
    // Given
    const empty: number[] = [];
    const mixed: Array<number | null> = [10, null, 20, null];
    const allNull: Array<number | null> = [null, null];

    // When
    const emptyAvg = averageNumbers(empty);
    const mixedAvg = averageOptional(mixed);
    const nullAvg = averageOptional(allNull);

    // Then
    expect(emptyAvg).toBe(0);
    expect(mixedAvg).toBe(15);
    expect(nullAvg).toBeNull();
  });

  it('clampNumber와 반올림(round1/round2)이 경계값을 정확히 처리한다', () => {
    // Given / When / Then
    expect(clampNumber(-5, 0, 100)).toBe(0);
    expect(clampNumber(120, 0, 100)).toBe(100);
    expect(clampNumber(42, 0, 100)).toBe(42);
    expect(round1(3.456)).toBe(3.5);
    expect(round2(3.456)).toBe(3.46);
  });

  it('computeWinRateSplit은 null 판정 경기를 제외하고 충족/미달 승률과 격차를 계산한다', () => {
    // Given
    const rows = [
      { win: true, flag: true },
      { win: false, flag: false },
      { win: true, flag: null },
    ];

    // When
    const split = computeWinRateSplit(rows, (r) => r.flag);

    // Then
    expect(split.metTotal).toBe(1);
    expect(split.missTotal).toBe(1);
    expect(split.metWinRate).toBe(100);
    expect(split.missWinRate).toBe(0);
    expect(split.winRateGap).toBe(100);
  });
});
