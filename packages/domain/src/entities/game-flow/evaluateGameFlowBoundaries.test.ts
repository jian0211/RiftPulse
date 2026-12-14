import { describe, expect, it } from 'vitest';
import { isDomainError } from '../shared/index.ts';
import { evaluateGameFlow } from './evaluateGameFlow.ts';
import type { GameFlowMatchInput } from './schema.ts';

function makeBaseMatch(overrides: Partial<GameFlowMatchInput> = {}): GameFlowMatchInput {
  return {
    win: true,
    goldDiff15: 800,
    earlyDeathTimestampsSec: [840, 841],
    earlySkirmishWins: 1,
    earlySkirmishTotal: 2,
    objectives: [
      {
        securedByUs: true,
        allyNearCount: 4,
        enemyNearCount: 3,
        setupStatus: 'controlled',
        aftermathRating: 'clean_reset',
      },
    ],
    players: [
      {
        role: 'TOP',
        vspm: 2.0,
        controlWardsBought: 1,
        wardsKilled: 4,
        preObjectiveDeaths: 0,
        isolatedDeaths: 1,
        valueDeaths: 1,
        totalDeaths: 2,
        teamfightSurvivalRate: 65,
        effectiveDamageRatio: 55,
        damageDealtToTurrets: 12000,
      },
      {
        role: 'JGL',
        vspm: 2.0,
        controlWardsBought: 1,
        wardsKilled: 4,
        teamfightSurvivalRate: 65,
        effectiveDamageRatio: 55,
        damageDealtToTurrets: 12000,
      },
      { role: 'MID', vspm: 1.5, controlWardsBought: 1, wardsKilled: 4 },
      { role: 'ADC', vspm: 1.5, controlWardsBought: 1, wardsKilled: 4 },
      {
        role: 'SUP',
        vspm: 2.0,
        controlWardsBought: 2,
        wardsKilled: 4,
        effectiveDamageRatio: 10,
      },
    ],
    hasThrow: false,
    missedOpportunityCount: 0,
    ...overrides,
  };
}

describe('evaluateGameFlow 경계값 및 불변식', () => {
  it('goldDiff15가 null인 경기는 0G 우세로 카운트하지 않고 결측으로 제외한다', () => {
    // Given
    const match = makeBaseMatch({ goldDiff15: null });

    // When
    const result = evaluateGameFlow([match]);
    const stage1 = result.stages.find((s) => s.id === 'early_lane');

    // Then
    expect(stage1?.id).toBe('early_lane');
    if (stage1?.id === 'early_lane') {
      expect(stage1.metrics.avgGd15).toBeNull();
      expect(stage1.metrics.gd15LeadRate).toBeNull();
      expect(stage1.split.metTotal).toBe(0);
      expect(stage1.split.missTotal).toBe(0);
    }
  });

  it('초반 데스 타임스탬프는 840초까지 포함하고 841초는 제외한다', () => {
    // Given
    const match = makeBaseMatch({ earlyDeathTimestampsSec: [120, 840, 841, 1000] });

    // When
    const result = evaluateGameFlow([match]);
    const stage1 = result.stages.find((s) => s.id === 'early_lane');

    // Then
    if (stage1?.id === 'early_lane') {
      expect(stage1.metrics.avgEarlyDeaths14m).toBe(2);
    }
  });

  it('13경기 중 2던짐(15.4%)이면 throwRatePct가 15.4로 표시되고 warn(69 이하)으로 일관 판정된다', () => {
    // Given
    const matches = [
      makeBaseMatch({ win: false, hasThrow: true }),
      makeBaseMatch({ win: false, hasThrow: true }),
      ...Array.from({ length: 11 }, () => makeBaseMatch({ win: true, hasThrow: false })),
    ];

    // When
    const result = evaluateGameFlow(matches);
    const stage4 = result.stages.find((s) => s.id === 'risk_management');

    // Then
    if (stage4?.id === 'risk_management') {
      expect(stage4.metrics.throwRatePct).toBe(15.4);
      expect(stage4.status).toBe('warn');
      expect(stage4.score).toBeLessThanOrEqual(69);
    }
  });

  it('오브젝트가 0건인 경기이면 blindRate는 null이고 Stage 3 점수는 50(warn)을 반환한다', () => {
    // Given
    const match = makeBaseMatch({ objectives: [] });

    // When
    const result = evaluateGameFlow([match]);
    const stage2 = result.stages.find((s) => s.id === 'vision_control');
    const stage3 = result.stages.find((s) => s.id === 'objective_setup');

    // Then
    if (stage2?.id === 'vision_control') {
      expect(stage2.metrics.blindRate).toBeNull();
    }
    if (stage3?.id === 'objective_setup') {
      expect(stage3.metrics.objSecureRate).toBeNull();
      expect(stage3.metrics.avgNumAdv).toBeNull();
      expect(stage3.score).toBe(50);
      expect(stage3.status).toBe('warn');
    }
  });

  it('유효 딜 평균 계산에서 SUP 포지션은 제외하고, scoped와 allMatches가 다르면 벤치마크 풀로 승률을 분기한다', () => {
    // Given
    const scoped = [makeBaseMatch({ win: true, goldDiff15: 1000 })];
    const all = [
      ...scoped,
      makeBaseMatch({ win: false, goldDiff15: -1200 }),
      makeBaseMatch({ win: true, goldDiff15: 600 }),
    ];

    // When
    const result = evaluateGameFlow(scoped, all);
    const stage1 = result.stages.find((s) => s.id === 'early_lane');
    const stage5 = result.stages.find((s) => s.id === 'teamfight_closing');

    // Then
    if (stage5?.id === 'teamfight_closing') {
      expect(stage5.metrics.avgEffDmgRatio).toBe(55);
    }
    if (stage1?.id === 'early_lane') {
      expect(stage1.split.metTotal).toBe(2);
      expect(stage1.split.metWinRate).toBe(100);
      expect(stage1.split.missTotal).toBe(1);
      expect(stage1.split.missWinRate).toBe(0);
    }
  });

  it('입력 배열이 동결(Object.freeze)되어 있어도 변이 없이 순수하게 실행된다', () => {
    // Given
    const match = Object.freeze(makeBaseMatch());
    const matches = Object.freeze([match]);

    // When & Then
    expect(() => evaluateGameFlow(matches)).not.toThrow();
  });

  it('음수 데스 등 스키마 위반 입력이면 raw ZodError 대신 DomainError(INVALID_MATCH_DATA)를 던진다', () => {
    // Given
    const invalidMatch = makeBaseMatch({
      players: [{ role: 'TOP', preObjectiveDeaths: -3 }],
    });

    // When & Then
    try {
      evaluateGameFlow([invalidMatch]);
      expect.unreachable('DomainError가 발생해야 합니다.');
    } catch (error) {
      expect(isDomainError(error)).toBe(true);
      if (isDomainError(error)) {
        expect(error.code).toBe('INVALID_MATCH_DATA');
      }
    }
  });
});
