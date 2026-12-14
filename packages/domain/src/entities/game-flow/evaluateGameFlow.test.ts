import { describe, expect, it } from 'vitest';
import { evaluateGameFlow } from './evaluateGameFlow.ts';
import type { GameFlowMatchInput } from './schema.ts';

function createStrongMatch(overrides: Partial<GameFlowMatchInput> = {}): GameFlowMatchInput {
  return {
    win: true,
    goldDiff15: 1200,
    earlyDeathTimestampsSec: [200, 420, 610],
    earlySkirmishWins: 2,
    earlySkirmishTotal: 3,
    objectives: [
      {
        securedByUs: true,
        allyNearCount: 4,
        enemyNearCount: 3,
        setupStatus: 'controlled',
        aftermathRating: 'snowball',
      },
      {
        securedByUs: true,
        allyNearCount: 4,
        enemyNearCount: 2,
        setupStatus: 'controlled',
        aftermathRating: 'clean_reset',
      },
    ],
    players: [
      {
        role: 'TOP',
        vspm: 1.2,
        controlWardsBought: 2,
        wardsKilled: 3,
        preObjectiveDeaths: 0,
        isolatedDeaths: 1,
        valueDeaths: 1,
        totalDeaths: 2,
        teamfightSurvivalRate: 65,
        effectiveDamageRatio: 55,
        damageDealtToTurrets: 6000,
      },
      {
        role: 'JGL',
        vspm: 1.6,
        controlWardsBought: 3,
        wardsKilled: 5,
        preObjectiveDeaths: 1,
        isolatedDeaths: 0,
        valueDeaths: 1,
        totalDeaths: 2,
        teamfightSurvivalRate: 62,
        effectiveDamageRatio: 52,
        damageDealtToTurrets: 4000,
      },
      {
        role: 'MID',
        vspm: 1.1,
        controlWardsBought: 2,
        wardsKilled: 3,
        preObjectiveDeaths: 0,
        isolatedDeaths: 1,
        valueDeaths: 1,
        totalDeaths: 2,
        teamfightSurvivalRate: 68,
        effectiveDamageRatio: 58,
        damageDealtToTurrets: 5500,
      },
      {
        role: 'ADC',
        vspm: 1.0,
        controlWardsBought: 1,
        wardsKilled: 2,
        preObjectiveDeaths: 0,
        isolatedDeaths: 0,
        valueDeaths: 0,
        totalDeaths: 1,
        teamfightSurvivalRate: 72,
        effectiveDamageRatio: 60,
        damageDealtToTurrets: 8500,
      },
      {
        role: 'SUP',
        vspm: 2.2,
        controlWardsBought: 5,
        wardsKilled: 6,
        preObjectiveDeaths: 1,
        isolatedDeaths: 0,
        valueDeaths: 2,
        totalDeaths: 3,
        teamfightSurvivalRate: 60,
        effectiveDamageRatio: 30,
        damageDealtToTurrets: 1500,
      },
    ],
    hasThrow: false,
    missedOpportunityCount: 0,
    ...overrides,
  };
}

describe('evaluateGameFlow', () => {
  it('경기 목록이 비어 있으면 분석 건수 0과 빈 단계 목록을 반환한다', () => {
    // Given
    const matches: GameFlowMatchInput[] = [];

    // When
    const result = evaluateGameFlow(matches);

    // Then
    expect(result.analyzedCount).toBe(0);
    expect(result.stages).toEqual([]);
    expect(result.goodCount).toBe(0);
    expect(result.warnCount).toBe(0);
    expect(result.weakCount).toBe(0);
    expect(result.strongestStageId).toBeNull();
    expect(result.weakestStageId).toBeNull();
    expect(result.priorityStageIds).toEqual([]);
  });

  it('모든 지표가 기준을 충족한 강팀 경기이면 5단계 모두 good으로 판정한다', () => {
    // Given
    const matches = [createStrongMatch()];

    // When
    const result = evaluateGameFlow(matches);

    // Then
    expect(result.analyzedCount).toBe(1);
    expect(result.stages.map((s) => s.id)).toEqual([
      'early_lane',
      'vision_control',
      'objective_setup',
      'risk_management',
      'teamfight_closing',
    ]);
    expect(result.goodCount).toBe(5);
    expect(result.warnCount).toBe(0);
    expect(result.weakCount).toBe(0);
    expect(result.priorityStageIds).toHaveLength(3);
  });

  it('한타 생존율과 유효 딜이 결측된 경기이면 가짜 기본값(50/45) 대신 null을 반환한다', () => {
    // Given
    const missingTimelineMatch = createStrongMatch({
      players: [
        { role: 'TOP', vspm: 1.5, controlWardsBought: 1, wardsKilled: 3 },
        { role: 'MID', vspm: 1.5, controlWardsBought: 1, wardsKilled: 3 },
      ],
    });

    // When
    const result = evaluateGameFlow([missingTimelineMatch]);
    const stage5 = result.stages.find((s) => s.id === 'teamfight_closing');

    // Then
    expect(stage5?.id).toBe('teamfight_closing');
    if (stage5?.id === 'teamfight_closing') {
      expect(stage5.metrics.avgTfSurvival).toBeNull();
      expect(stage5.metrics.avgEffDmgRatio).toBeNull();
      expect(stage5.score).toBe(50);
      expect(stage5.status).toBe('warn');
    }
  });

  it('오브젝트 확보율 0%이고 3인 선합류 0%이면 인원차가 0명이어도 weak로 판정한다', () => {
    // Given
    const failedObjMatch = createStrongMatch({
      win: false,
      objectives: [
        {
          securedByUs: false,
          allyNearCount: 2,
          enemyNearCount: 2,
          setupStatus: 'contested',
          aftermathRating: 'wipe_collapse',
        },
      ],
    });

    // When
    const result = evaluateGameFlow([failedObjMatch]);
    const stage3 = result.stages.find((s) => s.id === 'objective_setup');

    // Then
    expect(stage3?.status).toBe('weak');
    expect(stage3?.score).toBeLessThan(50);
  });

  it('오브젝트 직전 데스와 고립사가 보통이어도 던짐 비율이 30%를 초과하면 risk_management는 weak로 판정한다', () => {
    // Given
    const throwMatch = createStrongMatch({
      win: false,
      hasThrow: true,
      players: [
        {
          role: 'TOP',
          vspm: 2.0,
          controlWardsBought: 2,
          preObjectiveDeaths: 3,
          isolatedDeaths: 4,
          totalDeaths: 5,
        },
      ],
    });

    // When
    const result = evaluateGameFlow([throwMatch]);
    const stage4 = result.stages.find((s) => s.id === 'risk_management');

    // Then
    expect(stage4?.status).toBe('weak');
    expect(stage4?.score).toBeLessThan(50);
  });

  it('극단적인 입력에서도 모든 단계 점수는 0~100 정수 불변식을 만족하고 NaN이 발생하지 않는다', () => {
    // Given
    const extremeMatches: GameFlowMatchInput[] = [
      createStrongMatch({
        goldDiff15: 99999,
        players: [
          {
            role: 'SUP',
            vspm: 50,
            controlWardsBought: 20,
            teamfightSurvivalRate: 100,
            effectiveDamageRatio: 100,
          },
        ],
      }),
      createStrongMatch({
        win: false,
        goldDiff15: -99999,
        earlyDeathTimestampsSec: Array.from({ length: 30 }, () => 300),
        hasThrow: true,
        missedOpportunityCount: 20,
        objectives: [],
        players: [],
      }),
    ];

    // When
    const result = evaluateGameFlow(extremeMatches);

    // Then
    expect(result.goodCount + result.warnCount + result.weakCount).toBe(5);
    for (const stage of result.stages) {
      expect(Number.isInteger(stage.score)).toBe(true);
      expect(Number.isFinite(stage.score)).toBe(true);
      expect(stage.score).toBeGreaterThanOrEqual(0);
      expect(stage.score).toBeLessThanOrEqual(100);
      if (stage.status === 'good') expect(stage.score).toBeGreaterThanOrEqual(70);
      if (stage.status === 'warn') {
        expect(stage.score).toBeGreaterThanOrEqual(50);
        expect(stage.score).toBeLessThanOrEqual(69);
      }
      if (stage.status === 'weak') expect(stage.score).toBeLessThan(50);
    }
  });
});
