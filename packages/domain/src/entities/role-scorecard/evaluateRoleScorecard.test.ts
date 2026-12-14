import { describe, expect, it } from 'vitest';
import { isDomainError } from '../shared/index.ts';
import {
  evaluateRoleScorecard,
  ROLE_SCORECARD_POLICY,
  type ScorecardPlayerInput,
  scoreToGrade,
} from './index.ts';

function makePlayer(overrides: Partial<ScorecardPlayerInput> = {}): ScorecardPlayerInput {
  return {
    memberKey: 'm1',
    displayName: '테스터',
    role: 'TOP',
    championName: 'Jax',
    kills: 5,
    assists: 6,
    totalDeaths: 2,
    csDiff15: 8,
    goldDiff15: 600,
    vspm: 1.2,
    wardsKilled: 4,
    isolatedDeaths: 0,
    preObjectiveDeaths: 0,
    killParticipation: 62,
    damageShare: 26,
    damagePerGoldRatio: 1.2,
    totalChampionDamage: 24000,
    cspm: 7.6,
    damageDealtToObjectives: 25000,
    damageDealtToTurrets: 6000,
    timeCCingOthers: 28,
    damageTakenOnTeamPercentage: 28,
    teamfightSurvivalRate: 68,
    effectiveDamageRatio: 56,
    costlyDeaths: 1,
    soloKills: 2,
    ...overrides,
  };
}

describe('role-scorecard 단일 경기 2계층 채점 & Guardrail', () => {
  it('5역할 × 16아키타입 조합 모두 기본 3종 + 특화 2종(총 5개 의무)을 빠짐없이 채점한다', () => {
    // Given
    const samples: Array<{ role: ScorecardPlayerInput['role']; champ: string; expected: string }> =
      [
        { role: 'TOP', champ: 'Ornn', expected: 'top_tank' },
        { role: 'TOP', champ: 'Jayce', expected: 'top_ranged' },
        { role: 'TOP', champ: 'Jax', expected: 'top_split' },
        { role: 'JUG', champ: 'Sejuani', expected: 'jug_tank' },
        { role: 'JUG', champ: 'Graves', expected: 'jug_carry' },
        { role: 'JUG', champ: 'LeeSin', expected: 'jug_bruiser' },
        { role: 'MID', champ: 'Zed', expected: 'mid_assassin' },
        { role: 'MID', champ: 'TwistedFate', expected: 'mid_roam' },
        { role: 'MID', champ: 'Orianna', expected: 'mid_mage' },
        { role: 'ADC', champ: 'Ashe', expected: 'adc_utility' },
        { role: 'ADC', champ: 'Caitlyn', expected: 'adc_lane' },
        { role: 'ADC', champ: 'Jinx', expected: 'adc_hyper' },
        { role: 'SUP', champ: 'Lulu', expected: 'sup_enchanter' },
        { role: 'SUP', champ: 'Thresh', expected: 'sup_catcher' },
        { role: 'SUP', champ: 'Lux', expected: 'sup_mage' },
        { role: 'SUP', champ: 'Nautilus', expected: 'sup_tank' },
      ];

    // When
    const cards = samples.map((s) =>
      evaluateRoleScorecard(makePlayer({ role: s.role, championName: s.champ }))
    );

    // Then
    expect(cards).toHaveLength(16);
    cards.forEach((card, idx) => {
      expect(card.archetypeId).toBe(samples[idx]?.expected);
      expect(card.duties).toHaveLength(5);
      expect(card.duties.filter((d) => d.tier === 'core')).toHaveLength(3);
      expect(card.duties.filter((d) => d.tier === 'archetype')).toHaveLength(2);
    });
  });

  it('기본 의무 2개 이상 fail이면 Guardrail B 상한(gradeCapped=true)이 발동하고 점수는 79점 이하이다', () => {
    // Given
    const player = makePlayer({
      role: 'TOP',
      championName: 'Jax',
      csDiff15: -25,
      goldDiff15: -1500,
      isolatedDeaths: 5,
      costlyDeaths: 1,
      damageDealtToTurrets: 8000,
      soloKills: 2,
    });

    // When
    const card = evaluateRoleScorecard(player);

    // Then
    expect(card.coreFailCount).toBe(2);
    expect(card.gradeCapped).toBe(true);
    expect(card.totalScore).toBeLessThanOrEqual(ROLE_SCORECARD_POLICY.guardrail.capScore);
    expect(['B', 'C', 'D']).toContain(card.grade);
  });

  it('표준 미달(fail)이어도 상대 비교에서 승리(win)하면 11점으로 warn 상태로 승격된다', () => {
    // Given
    const player = makePlayer({
      role: 'ADC',
      championName: 'Jinx',
      cspm: 5.0,
    });
    const enemy = { championName: 'KaiSa', cspm: 4.0, kills: 1, deaths: 5, assists: 2 };

    // When
    const card = evaluateRoleScorecard(player, enemy);
    const farmDuty = card.duties.find((d) => d.key === 'adc_core_farm');

    // Then
    expect(card.hasEnemyComparison).toBe(true);
    expect(farmDuty?.standardLevel).toBe('fail');
    expect(farmDuty?.vsEnemy).toBe('win');
    expect(farmDuty?.score).toBe(11);
    expect(farmDuty?.status).toBe('warn');
  });

  it('한타 생존율과 유효 딜이 null이면 가짜 기본값을 넣지 않고 중립 warn(12점)으로 처리한다', () => {
    // Given
    const player = makePlayer({
      role: 'MID',
      championName: 'Orianna',
      teamfightSurvivalRate: null,
      effectiveDamageRatio: null,
    });

    // When
    const card = evaluateRoleScorecard(player);
    const effDuty = card.duties.find((d) => d.key === 'mid_arch_mage_eff');
    const survDuty = card.duties.find((d) => d.key === 'mid_arch_mage_surv');

    // Then
    expect(effDuty?.metrics.primary).toBeNull();
    expect(effDuty?.standardLevel).toBe('warn');
    expect(effDuty?.score).toBe(12);
    expect(survDuty?.metrics.primary).toBeNull();
    expect(survDuty?.standardLevel).toBe('warn');
    expect(survDuty?.score).toBe(12);
  });

  it('암살자 미드(mid_arch_ass_pick)는 pickKills 존재 시 pickMetric 기준으로 warn을 일관 판정한다', () => {
    // Given
    const warnPlayer = makePlayer({
      role: 'MID',
      championName: 'Zed',
      kills: 2,
      soloKills: 0,
      pickKillWithAlly: 2,
    });
    const failPlayer = makePlayer({
      role: 'MID',
      championName: 'Zed',
      kills: 5,
      soloKills: 0,
      pickKillWithAlly: 1,
    });

    // When
    const warnCard = evaluateRoleScorecard(warnPlayer);
    const failCard = evaluateRoleScorecard(failPlayer);

    // Then
    expect(warnCard.duties.find((d) => d.key === 'mid_arch_ass_pick')?.standardLevel).toBe('warn');
    expect(failCard.duties.find((d) => d.key === 'mid_arch_ass_pick')?.standardLevel).toBe('fail');
    expect(scoreToGrade(90)).toBe('S');
    expect(scoreToGrade(80)).toBe('A');
    expect(scoreToGrade(70)).toBe('B');
    expect(scoreToGrade(55)).toBe('C');
    expect(scoreToGrade(54)).toBe('D');
  });

  it('표준 충족이어도 상대 비교에서 열세(lose)이면 standardPassButEnemyLost=true와 warn(14점)을 반환한다', () => {
    // Given
    const player = makePlayer({
      role: 'ADC',
      championName: 'Jinx',
      cspm: 7.5,
    });
    const enemy = { championName: 'KaiSa', cspm: 9.0, kills: 3, deaths: 1, assists: 4 };
    const basicEnemy = { championName: 'KaiSa', kills: 3, deaths: 1, assists: 4 };

    // When
    const extCard = evaluateRoleScorecard(player, enemy);
    const basicCard = evaluateRoleScorecard(player, basicEnemy);
    const farmDuty = extCard.duties.find((d) => d.key === 'adc_core_farm');

    // Then
    expect(extCard.hasEnemyComparison).toBe(true);
    expect(basicCard.hasEnemyComparison).toBe(false);
    expect(farmDuty?.standardMet).toBe(true);
    expect(farmDuty?.standardPassButEnemyLost).toBe(true);
    expect(farmDuty?.score).toBe(14);
    expect(farmDuty?.status).toBe('warn');
    expect(extCard.totalScore).toBeGreaterThanOrEqual(0);
    expect(extCard.totalScore).toBeLessThanOrEqual(100);
    expect(Number.isFinite(extCard.totalScore)).toBe(true);
  });

  it('유효하지 않은 role·음수 수치·잘못된 enemy·NaN 경기 시간 전달 시 INVALID_INPUT DomainError를 던진다', () => {
    // Given
    const badRolePlayer = makePlayer({ role: 'INVALID' as never });
    const negativeKillsPlayer = makePlayer({ kills: -1 });
    const validPlayer = makePlayer();
    const badEnemy = { championName: 'Garen', kills: -2, deaths: 0, assists: 0 };

    // When
    const errors: unknown[] = [];
    for (const run of [
      () => evaluateRoleScorecard(badRolePlayer),
      () => evaluateRoleScorecard(negativeKillsPlayer),
      () => evaluateRoleScorecard(validPlayer, badEnemy),
      () => evaluateRoleScorecard(validPlayer, null, Number.NaN),
    ]) {
      try {
        run();
      } catch (error) {
        errors.push(error);
      }
    }

    // Then
    expect(errors).toHaveLength(4);
    for (const err of errors) {
      expect(isDomainError(err)).toBe(true);
      if (isDomainError(err)) expect(err.code).toBe('INVALID_INPUT');
    }
  });
});
