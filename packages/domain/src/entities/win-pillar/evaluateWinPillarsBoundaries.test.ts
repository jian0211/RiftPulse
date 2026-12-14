import { describe, expect, it } from 'vitest';
import { isDomainError } from '../shared/index.ts';
import {
  aggregateQuadrantDistribution,
  computeTeamPillarEvidence,
  computeTeamPillarSummary,
  evaluateMatchFourPillars,
  evaluateQuadrant,
  WIN_PILLARS_POLICY,
  type WinPillarMatchInput,
} from './index.ts';

function makeBaseMatch(overrides: Partial<WinPillarMatchInput> = {}): WinPillarMatchInput {
  return {
    win: true,
    goldDiff15: 0,
    earlyDeathTimestampsSec: [],
    objectives: [{ securedByUs: true, allyNearCount: 3, enemyNearCount: 3 }],
    players: [
      {
        role: 'MID',
        preObjectiveDeaths: 0,
        costlyDeaths: 0,
        isolatedDeaths: 0,
        teamfightSurvivalRate: WIN_PILLARS_POLICY.combat.passMinSurvival,
        effectiveDamageRatio: WIN_PILLARS_POLICY.combat.passMinEffDmg,
        damageDealtToTurrets: 4000,
      },
    ],
    ...overrides,
  };
}

describe('win-pillar 경계값 · 빈 입력 · 결측치 · 집계 불변식', () => {
  it('빈 경기 배열이면 팀 요약·실측 근거·4사분면 분포가 안전한 기본값과 null을 반환한다', () => {
    // Given
    const emptyMatches: WinPillarMatchInput[] = [];

    // When
    const summary = computeTeamPillarSummary(emptyMatches);
    const evidence = computeTeamPillarEvidence(emptyMatches);
    const dist = aggregateQuadrantDistribution([]);

    // Then
    expect(summary.matchCount).toBe(0);
    expect(summary.avgPassCount).toBe(0);
    expect(summary.avgGd15).toBeNull();
    expect(summary.avgObjNumAdv).toBeNull();
    expect(summary.objSecureRate).toBeNull();
    expect(summary.avgTfSurvival).toBeNull();
    expect(summary.avgEffDmgRatio).toBeNull();
    expect(evidence).toHaveLength(4);
    expect(evidence.every((e) => e.winAvg === null && e.lossAvg === null)).toBe(true);
    expect(dist.totalGames).toBe(0);
    expect(dist.dominantQuadrantId).toBe('perfect');
  });

  it('초반 기반(early)은 840초 경계·골드 경계(0/-1/-1000/-1001)·gd15 결측을 명세대로 판정한다', () => {
    // Given
    const deaths10At840 = Array.from({ length: 10 }, () => 840);
    const deaths10Plus1At841 = [...deaths10At840, 841];
    const deaths11At840 = Array.from({ length: 11 }, () => 840);
    const deaths13At840 = Array.from({ length: 13 }, () => 840);

    // When
    const passExact = evaluateMatchFourPillars(
      makeBaseMatch({ goldDiff15: 0, earlyDeathTimestampsSec: deaths10Plus1At841 })
    );
    const warnAtMinus1 = evaluateMatchFourPillars(
      makeBaseMatch({ goldDiff15: -1, earlyDeathTimestampsSec: deaths10At840 })
    );
    const warnAtMinus1000 = evaluateMatchFourPillars(
      makeBaseMatch({ goldDiff15: -1000, earlyDeathTimestampsSec: deaths11At840 })
    );
    const failAtMinus1001 = evaluateMatchFourPillars(
      makeBaseMatch({ goldDiff15: -1001, earlyDeathTimestampsSec: [] })
    );
    const nullGdWarn = evaluateMatchFourPillars(
      makeBaseMatch({ goldDiff15: null, earlyDeathTimestampsSec: deaths11At840 })
    );
    const nullGdFail = evaluateMatchFourPillars(
      makeBaseMatch({ goldDiff15: null, earlyDeathTimestampsSec: deaths13At840 })
    );

    // Then
    expect(passExact.pillars[0].status).toBe('pass');
    expect(passExact.metrics.earlyDeaths14m).toBe(10);
    expect(warnAtMinus1.pillars[0].status).toBe('warn');
    expect(warnAtMinus1000.pillars[0].status).toBe('warn');
    expect(failAtMinus1001.pillars[0].status).toBe('fail');
    expect(nullGdWarn.pillars[0].status).toBe('warn');
    expect(nullGdFail.pillars[0].status).toBe('fail');
  });

  it('오브젝트(objective)와 리스크(risk) 기둥은 확보율·합류차·데스 경계값을 정확히 구분한다', () => {
    // Given
    const objWarnByRate = makeBaseMatch({
      objectives: [
        { securedByUs: true, allyNearCount: 2, enemyNearCount: 4 },
        { securedByUs: true, allyNearCount: 2, enemyNearCount: 4 },
        { securedByUs: false, allyNearCount: 2, enemyNearCount: 4 },
        { securedByUs: false, allyNearCount: 2, enemyNearCount: 4 },
        { securedByUs: false, allyNearCount: 2, enemyNearCount: 4 },
      ],
    });
    const objFail = makeBaseMatch({
      objectives: [
        { securedByUs: false, allyNearCount: 2, enemyNearCount: 4 },
        { securedByUs: false, allyNearCount: 2, enemyNearCount: 4 },
        { securedByUs: true, allyNearCount: 2, enemyNearCount: 4 },
      ],
    });
    const riskWarn = makeBaseMatch({
      players: [{ role: 'TOP', preObjectiveDeaths: 5, costlyDeaths: 12 }],
    });
    const riskFail = makeBaseMatch({
      players: [{ role: 'TOP', preObjectiveDeaths: 4, costlyDeaths: 16 }],
    });

    // When
    const rObjWarn = evaluateMatchFourPillars(objWarnByRate);
    const rObjFail = evaluateMatchFourPillars(objFail);
    const rRiskWarn = evaluateMatchFourPillars(riskWarn);
    const rRiskFail = evaluateMatchFourPillars(riskFail);

    // Then
    expect(rObjWarn.pillars[1].status).toBe('warn');
    expect(rObjFail.pillars[1].status).toBe('fail');
    expect(rRiskWarn.pillars[2].status).toBe('warn');
    expect(rRiskFail.pillars[2].status).toBe('fail');
  });

  it('전투(combat) 기둥은 부분 결측 시 최대 warn으로 제한되며 서폿의 유효 딜은 제외한다', () => {
    // Given
    const partialNullHighSurv = makeBaseMatch({
      players: [
        {
          role: 'SUP',
          teamfightSurvivalRate: 90,
          effectiveDamageRatio: 99,
        },
      ],
    });
    const partialNullLowSurv = makeBaseMatch({
      players: [
        {
          role: 'SUP',
          teamfightSurvivalRate: 30,
          effectiveDamageRatio: 99,
        },
      ],
    });

    // When
    const highResult = evaluateMatchFourPillars(partialNullHighSurv);
    const lowResult = evaluateMatchFourPillars(partialNullLowSurv);

    // Then
    expect(highResult.metrics.effDmgRatio).toBeNull();
    expect(highResult.pillars[3].status).toBe('warn');
    expect(lowResult.pillars[3].status).toBe('fail');
  });

  it('유효하지 않은 4사분면 입력이나 NaN/Infinity 수치 입력 시 지정된 DomainError 코드를 던진다', () => {
    // Given
    const badQuadrant = { teamPassCount: 5, playerScore: 80, playerGrade: 'A', gradeCapped: false };
    const badMatch = makeBaseMatch({ goldDiff15: Number.NaN });

    // When / Then
    try {
      evaluateQuadrant(badQuadrant);
      expect.fail('INVALID_INPUT 예외가 발생해야 한다');
    } catch (error) {
      expect(isDomainError(error)).toBe(true);
      if (isDomainError(error)) {
        expect(error.code).toBe('INVALID_INPUT');
      }
    }

    try {
      evaluateMatchFourPillars(badMatch);
      expect.fail('INVALID_MATCH_DATA 예외가 발생해야 한다');
    } catch (error) {
      expect(isDomainError(error)).toBe(true);
      if (isDomainError(error)) {
        expect(error.code).toBe('INVALID_MATCH_DATA');
      }
    }
  });

  it('다경기 집계 시 3개 이상 충족 승률과 결측 제외 승률 분기(winRateGap)를 정확히 계산한다', () => {
    // Given
    const winAllPass = makeBaseMatch({ win: true, goldDiff15: 1500 });
    const lossAllFail = makeBaseMatch({
      win: false,
      goldDiff15: -2000,
      earlyDeathTimestampsSec: Array.from({ length: 13 }, () => 400),
      objectives: [{ securedByUs: false, allyNearCount: 1, enemyNearCount: 4 }],
      players: [
        {
          role: 'ADC',
          preObjectiveDeaths: 7,
          costlyDeaths: 16,
          teamfightSurvivalRate: 30,
          effectiveDamageRatio: 30,
        },
      ],
    });
    const lossNullGd = makeBaseMatch({ win: false, goldDiff15: null });

    // When
    const summary = computeTeamPillarSummary([winAllPass, lossAllFail, lossNullGd]);
    const evidence = computeTeamPillarEvidence([winAllPass, lossAllFail, lossNullGd]);
    const earlyEvidence = evidence.find((e) => e.id === 'early');

    // Then
    expect(summary.matchCount).toBe(3);
    expect(summary.threePlusCount).toBe(2);
    expect(summary.threePlusWinRate).toBe(50);
    expect(summary.underThreeWinRate).toBe(0);
    expect(earlyEvidence?.split.metTotal).toBe(1);
    expect(earlyEvidence?.split.missTotal).toBe(1);
    expect(earlyEvidence?.split.winRateGap).toBe(100);
  });
});
