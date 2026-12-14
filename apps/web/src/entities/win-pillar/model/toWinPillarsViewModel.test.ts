import {
  aggregateQuadrantDistribution,
  computeTeamPillarEvidence,
  evaluateMatchFourPillars,
  evaluateQuadrant,
  WIN_PILLARS_POLICY,
  type WinPillarMatchInput,
} from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import {
  DIAGNOSTIC_QUADRANTS_META,
  EXCLUDED_NOISE_METRICS,
  toMatchFourPillarsView,
  toQuadrantDistributionView,
  toQuadrantView,
  toTeamPillarEvidenceView,
} from '../index.ts';

function makeMatch(overrides: Partial<WinPillarMatchInput> = {}): WinPillarMatchInput {
  return {
    win: true,
    goldDiff15: 1200,
    earlyDeathTimestampsSec: [240, 500],
    objectives: [
      { securedByUs: true, allyNearCount: 4, enemyNearCount: 3 },
      { securedByUs: true, allyNearCount: 4, enemyNearCount: 2 },
    ],
    players: [
      {
        role: 'MID',
        preObjectiveDeaths: 0,
        costlyDeaths: 1,
        isolatedDeaths: 0,
        teamfightSurvivalRate: 70,
        effectiveDamageRatio: 55,
        damageDealtToTurrets: 5000,
      },
    ],
    ...overrides,
  };
}

describe('web entities/win-pillars ViewModel 변환', () => {
  it('단일 경기의 결측 지표(null)를 기본 숫자로 채우지 않고 집계 없음으로 표시한다', () => {
    // Given
    const domainResult = evaluateMatchFourPillars({
      win: false,
      goldDiff15: null,
      earlyDeathTimestampsSec: [],
      objectives: [],
      players: [],
    });

    // When
    const view = toMatchFourPillarsView(domainResult);

    // Then
    expect(view.pillars[0]?.primaryValueDisplay).toBe('집계 없음');
    expect(view.pillars[1]?.primaryValueDisplay).toBe('집계 없음');
    expect(view.pillars[3]?.primaryValueDisplay).toBe('집계 없음');
    expect(view.pillars[3]?.secondaryDetail).toContain('유효 딜 집계 없음');
  });

  it('전투·마무리 기둥의 목표 문자열을 WIN_PILLARS_POLICY 임계값과 동기화해 표시한다', () => {
    // Given
    const domainResult = evaluateMatchFourPillars(makeMatch());

    // When
    const view = toMatchFourPillarsView(domainResult);

    // Then
    const combat = view.pillars[3];
    expect(combat?.targetDisplay).toBe(
      `≥ ${WIN_PILLARS_POLICY.combat.passMinSurvival}% · 유효 딜 ≥ ${WIN_PILLARS_POLICY.combat.passMinEffDmg}%`
    );
  });

  it('15분 리드 상태에서 패배하면 역전패 총평을 생성한다', () => {
    // Given
    const domainResult = evaluateMatchFourPillars(
      makeMatch({ win: false, goldDiff15: WIN_PILLARS_POLICY.early.throwLeadMinGd15 })
    );

    // When
    const view = toMatchFourPillarsView(domainResult);

    // Then
    expect(view.verdict).toContain('역전패');
  });

  it('오브젝트 합류 인원차 승리 평균이 음수이면 +- 기호 중복 없이 음수 부호만 표시한다', () => {
    // Given
    const evidence = computeTeamPillarEvidence([
      makeMatch({
        win: true,
        objectives: [{ securedByUs: true, allyNearCount: 2, enemyNearCount: 3 }],
      }),
    ]);

    // When
    const view = toTeamPillarEvidenceView(evidence);

    // Then
    const objStat = view.find((item) => item.id === 'objective');
    expect(objStat?.winAvgDisplay).toBe('-1.00명');
    expect(objStat?.winAvgDisplay).not.toContain('+-');
    expect(objStat?.lossAvgDisplay).toBe('집계 없음');
  });

  it('4사분면 도메인 결과와 분포를 UI 메타데이터가 포함된 ViewModel로 변환한다', () => {
    // Given
    const q1 = evaluateQuadrant({
      teamPassCount: 3,
      playerScore: WIN_PILLARS_POLICY.quadrant.individualMinScore,
      playerGrade: 'B',
      gradeCapped: false,
    });
    const q2 = evaluateQuadrant({
      teamPassCount: 1,
      playerScore: 80,
      playerGrade: 'A',
      gradeCapped: false,
    });
    const dist = aggregateQuadrantDistribution([q1, q2, q2]);

    // When
    const qView = toQuadrantView(q1);
    const distView = toQuadrantDistributionView(dist);

    // Then
    expect(qView.id).toBe('perfect');
    expect(qView.shortLabel).toBe('이상적 싱크');
    expect(distView.dominantQuadrant.id).toBe('ace_loss');
    expect(distView.dominantQuadrant.howToRead).toContain(
      `${WIN_PILLARS_POLICY.quadrant.individualMinScore}점+`
    );
    expect(DIAGNOSTIC_QUADRANTS_META).toHaveLength(4);
    expect(EXCLUDED_NOISE_METRICS).toHaveLength(3);
  });
});
