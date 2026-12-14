import { describe, expect, it } from 'vitest';
import { isDomainError } from '../shared/index.ts';
import { computeTeamPillarEvidence, computeTeamPillarSummary } from './aggregateTeamPillars.ts';
import { evaluateMatchFourPillars } from './evaluateMatchPillars.ts';
import { aggregateQuadrantDistribution, evaluateQuadrant } from './evaluateQuadrant.ts';
import type { WinPillarMatchInput } from './schema.ts';

function makeStrongPillarMatch(overrides: Partial<WinPillarMatchInput> = {}): WinPillarMatchInput {
  return {
    win: true,
    goldDiff15: 1200,
    earlyDeathTimestampsSec: [210, 500, 840],
    objectives: [
      { securedByUs: true, allyNearCount: 4, enemyNearCount: 3 },
      { securedByUs: true, allyNearCount: 4, enemyNearCount: 2 },
    ],
    players: [
      {
        role: 'TOP',
        preObjectiveDeaths: 1,
        costlyDeaths: 2,
        isolatedDeaths: 1,
        teamfightSurvivalRate: 62,
        effectiveDamageRatio: 52,
        damageDealtToTurrets: 8000,
      },
      {
        role: 'ADC',
        preObjectiveDeaths: 0,
        costlyDeaths: 1,
        isolatedDeaths: 0,
        teamfightSurvivalRate: 66,
        effectiveDamageRatio: 54,
        damageDealtToTurrets: 12000,
      },
      {
        role: 'SUP',
        preObjectiveDeaths: 1,
        costlyDeaths: 1,
        isolatedDeaths: 0,
        teamfightSurvivalRate: 58,
        effectiveDamageRatio: 15,
        damageDealtToTurrets: 2000,
      },
    ],
    ...overrides,
  };
}

describe('win-pillars 도메인 평가', () => {
  it('모든 4대 기둥 기준을 충족한 경기이면 passCount 4를 반환한다', () => {
    // Given
    const match = Object.freeze(makeStrongPillarMatch());

    // When
    const result = evaluateMatchFourPillars(match);

    // Then
    expect(result.passCount).toBe(4);
    expect(result.pillars.map((p) => p.status)).toEqual(['pass', 'pass', 'pass', 'pass']);
  });

  it('통일된 combat 기준(생존 58%, 유효딜 50%)에서 유효딜이 49%이면 pass가 아니라 warn이다', () => {
    // Given
    const match = makeStrongPillarMatch({
      players: [
        {
          role: 'MID',
          teamfightSurvivalRate: 58,
          effectiveDamageRatio: 49,
        },
      ],
    });

    // When
    const result = evaluateMatchFourPillars(match);
    const combat = result.pillars.find((p) => p.id === 'combat');

    // Then
    expect(combat?.status).toBe('warn');
  });

  it('결측치(goldDiff15=null, 생존율/유효딜 없음, 오브젝트 0건)는 가짜 기본값 대신 null로 제외한다', () => {
    // Given
    const match = makeStrongPillarMatch({
      goldDiff15: null,
      objectives: [],
      players: [{ role: 'TOP', preObjectiveDeaths: 0, costlyDeaths: 0 }],
    });

    // When
    const evalRes = evaluateMatchFourPillars(match);
    const summary = computeTeamPillarSummary([match]);

    // Then
    expect(evalRes.metrics.gd15).toBeNull();
    expect(evalRes.metrics.tfSurvival).toBeNull();
    expect(evalRes.metrics.effDmgRatio).toBeNull();
    expect(summary.avgGd15).toBeNull();
    expect(summary.avgTfSurvival).toBeNull();
    expect(summary.avgEffDmgRatio).toBeNull();
    expect(summary.objSecureRate).toBeNull();
  });

  it('팀 실측 근거에서 승리 경기의 오브젝트 합류 인원차는 풀링 가중 평균으로 계산한다', () => {
    // Given
    const m1 = makeStrongPillarMatch({
      win: true,
      objectives: [{ securedByUs: true, allyNearCount: 5, enemyNearCount: 3 }], // +2 (1 obj)
    });
    const m2 = makeStrongPillarMatch({
      win: true,
      objectives: [
        { securedByUs: true, allyNearCount: 3, enemyNearCount: 4 },
        { securedByUs: true, allyNearCount: 3, enemyNearCount: 4 },
        { securedByUs: true, allyNearCount: 3, enemyNearCount: 4 },
      ], // -1 each (3 objs) -> pooled = (2 - 3) / 4 = -0.25
    });

    // When
    const evidence = computeTeamPillarEvidence([m1, m2]);
    const objItem = evidence.find((e) => e.id === 'objective');

    // Then
    expect(objItem?.winAvg).toBe(-0.25);
  });

  it('4사분면 개인 충족은 통일된 70점 기준이며 Guardrail 상한 발동 시 75점이어도 미달이다', () => {
    // Given
    const inputPass = { teamPassCount: 3, playerScore: 70, playerGrade: 'B', gradeCapped: false };

    // When
    const passAt70 = evaluateQuadrant(inputPass);
    const cappedAt75 = evaluateQuadrant({
      teamPassCount: 3,
      playerScore: 75,
      playerGrade: 'B',
      gradeCapped: true,
    });
    const failAt69 = evaluateQuadrant({
      teamPassCount: 2,
      playerScore: 69,
      playerGrade: 'C',
      gradeCapped: false,
    });

    // Then
    expect(passAt70.id).toBe('perfect');
    expect(cappedAt75.id).toBe('bus_ride');
    expect(failAt69.id).toBe('collapse');
  });

  it('aggregateQuadrantDistribution은 전체 경기 수와 4사분면 합계 불변식을 보장한다', () => {
    // Given
    const entries = [
      { teamPassCount: 4, playerScore: 82, gradeCapped: false },
      { teamPassCount: 3, playerScore: 70, gradeCapped: false },
      { teamPassCount: 1, playerScore: 80, gradeCapped: false },
      { teamPassCount: 3, playerScore: 76, gradeCapped: true },
    ];

    // When
    const dist = aggregateQuadrantDistribution(entries);

    // Then
    expect(dist.totalGames).toBe(4);
    expect(dist.guardrailCapCount).toBe(1);
    expect(
      dist.counts.perfect + dist.counts.ace_loss + dist.counts.bus_ride + dist.counts.collapse
    ).toBe(4);
    expect(dist.dominantQuadrantId).toBe('perfect');
  });

  it('음수 데스 등 잘못된 입력이면 DomainError(INVALID_MATCH_DATA)를 던진다', () => {
    // Given
    const invalid = makeStrongPillarMatch({
      players: [{ role: 'TOP', preObjectiveDeaths: -1 }],
    });

    // When & Then
    try {
      evaluateMatchFourPillars(invalid);
      expect.unreachable('DomainError가 발생해야 합니다.');
    } catch (error) {
      expect(isDomainError(error)).toBe(true);
      if (isDomainError(error)) {
        expect(error.code).toBe('INVALID_MATCH_DATA');
      }
    }
  });
});
