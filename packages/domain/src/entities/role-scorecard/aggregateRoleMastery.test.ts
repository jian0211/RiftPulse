import { describe, expect, it } from 'vitest';
import {
  computeMemberRoleMastery,
  type RoleMasteryAppearanceInput,
  type ScorecardPlayerInput,
} from './index.ts';

function makeAppearance(
  overrides: Partial<ScorecardPlayerInput> = {},
  gameDurationSec = 1800
): RoleMasteryAppearanceInput {
  return {
    gameDurationSec,
    player: {
      memberKey: 'm1',
      displayName: '김탑',
      role: 'TOP',
      championName: 'Jax',
      kills: 5,
      assists: 4,
      totalDeaths: 2,
      csDiff15: 6,
      goldDiff15: 500,
      vspm: 1.1,
      wardsKilled: 3,
      isolatedDeaths: 1,
      preObjectiveDeaths: 0,
      killParticipation: 55,
      damageShare: 24,
      damagePerGoldRatio: 1.1,
      totalChampionDamage: 20000,
      cspm: 7.4,
      damageDealtToObjectives: 12000,
      damageDealtToTurrets: 5500,
      timeCCingOthers: 18,
      damageTakenOnTeamPercentage: 22,
      teamfightSurvivalRate: 65,
      effectiveDamageRatio: 54,
      costlyDeaths: 1,
      soloKills: 1,
      ...overrides,
    },
  };
}

describe('role-scorecard 누적 2계층 역할 숙련도 (computeMemberRoleMastery)', () => {
  it('빈 출전 배열이면 null을 반환한다', () => {
    // Given
    const empty: RoleMasteryAppearanceInput[] = [];

    // When
    const result = computeMemberRoleMastery(empty);

    // Then
    expect(result).toBeNull();
  });

  it('같은 역할 내 다른 아키타입(Jax 스플릿 vs Ornn 탱커)의 특화 의무를 혼합하지 않고 분리 집계한다', () => {
    // Given
    const appearances: RoleMasteryAppearanceInput[] = [
      makeAppearance({ championName: 'Jax', damageDealtToTurrets: 6000 }),
      makeAppearance({ championName: 'Jax', damageDealtToTurrets: 4000 }),
      makeAppearance({ championName: 'Ornn', damageTakenOnTeamPercentage: 32 }),
    ];

    // When
    const mastery = computeMemberRoleMastery(appearances, 'TOP');

    // Then
    expect(mastery).not.toBeNull();
    expect(mastery?.games).toBe(3);
    expect(mastery?.archetypeBreakdown).toHaveLength(2);
    expect(mastery?.archetypeBreakdown[0]?.archetypeId).toBe('top_split');
    expect(mastery?.archetypeBreakdown[0]?.games).toBe(2);
    expect(mastery?.archetypeBreakdown[1]?.archetypeId).toBe('top_tank');
    const turretDuty = mastery?.duties.find((d) => d.key === 'top_arch_split_turret');
    expect(turretDuty?.sampleGames).toBe(2);
    expect(turretDuty?.avgMetrics.primary).toBe(5000);
  });

  it('누적 평균 계산 시 null 결측 경기를 제외하고 유효 경기만으로 평균을 낸다', () => {
    // Given
    const appearances: RoleMasteryAppearanceInput[] = [
      makeAppearance({ role: 'ADC', championName: 'Jinx', teamfightSurvivalRate: 80 }),
      makeAppearance({ role: 'ADC', championName: 'Jinx', teamfightSurvivalRate: null }),
    ];

    // When
    const mastery = computeMemberRoleMastery(appearances, 'ADC');
    const survDuty = mastery?.duties.find((d) => d.key === 'adc_core_surv');

    // Then
    expect(survDuty?.avgMetrics.primary).toBe(80);
  });

  it('roleFilter를 지정하면 해당 역할 경기만 집계하고 availableRoles는 전체 역할을 유지한다', () => {
    // Given
    const appearances: RoleMasteryAppearanceInput[] = [
      makeAppearance({ role: 'TOP', championName: 'Jax' }),
      makeAppearance({ role: 'TOP', championName: 'Ornn' }),
      makeAppearance({ role: 'MID', championName: 'Orianna' }),
    ];

    // When
    const midMastery = computeMemberRoleMastery(appearances, 'MID');

    // Then
    expect(midMastery?.role).toBe('MID');
    expect(midMastery?.games).toBe(1);
    expect(midMastery?.availableRoles).toEqual([
      { role: 'TOP', games: 2 },
      { role: 'MID', games: 1 },
    ]);
  });

  it('useAltMode가 경기마다 섞여도 primary 단위가 동일한 adc_arch_util_kp는 모든 경기를 평균하고 mid_arch_ass_pick은 soloKills와 kills를 섞지 않는다', () => {
    // Given
    const adcApps: RoleMasteryAppearanceInput[] = [
      makeAppearance({
        role: 'ADC',
        championName: 'Ashe',
        killParticipation: 70,
        immobilizeAndKillWithAlly: 4,
      }),
      makeAppearance({
        role: 'ADC',
        championName: 'Ashe',
        killParticipation: 40,
        immobilizeAndKillWithAlly: 0,
      }),
      makeAppearance({
        role: 'ADC',
        championName: 'Ashe',
        killParticipation: 40,
        immobilizeAndKillWithAlly: 0,
      }),
    ];
    const midApps: RoleMasteryAppearanceInput[] = [
      makeAppearance({
        role: 'MID',
        championName: 'Zed',
        kills: 10,
        soloKills: 2,
        pickKillWithAlly: 4,
      }),
      makeAppearance({
        role: 'MID',
        championName: 'Zed',
        kills: 8,
        soloKills: 1,
        pickKillWithAlly: 0,
      }),
    ];
    const midSnapshot = midApps.map((a) => ({ ...a, player: { ...a.player } }));

    // When
    const adcMastery = computeMemberRoleMastery(adcApps, 'ADC');
    const midMastery = computeMemberRoleMastery(midApps, 'MID');
    const utilKp = adcMastery?.duties.find((d) => d.key === 'adc_arch_util_kp');
    const assPick = midMastery?.duties.find((d) => d.key === 'mid_arch_ass_pick');

    // Then
    expect(utilKp?.avgMetrics.primary).toBe(50);
    expect(assPick?.avgMetrics.primary).toBe(4);
    expect(assPick?.avgMetrics.secondary).toBe(2);
    expect(midApps).toEqual(midSnapshot);
  });
});
