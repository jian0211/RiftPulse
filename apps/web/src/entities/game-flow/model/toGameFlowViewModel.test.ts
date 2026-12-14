import { evaluateGameFlow, GAME_FLOW_POLICY } from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import { toGameFlowViewModel } from './toGameFlowViewModel.ts';

describe('toGameFlowViewModel', () => {
  it('경기 데이터가 0건이면 동기화 안내 헤드라인과 빈 단계 목록을 반환한다', () => {
    // Given
    const evaluation = evaluateGameFlow([]);

    // When
    const vm = toGameFlowViewModel(evaluation);

    // Then
    expect(vm.analyzedCount).toBe(0);
    expect(vm.stages).toEqual([]);
    expect(vm.headline).toContain('경기 데이터를 동기화');
    expect(vm.recommendations).toEqual([]);
  });

  it('한타 생존율 표본이 없는 경기이면 가짜 수치 대신 표본 없음 텍스트로 표시한다', () => {
    // Given
    const evaluation = evaluateGameFlow([
      {
        win: true,
        goldDiff15: 500,
        players: [{ role: 'TOP', vspm: 2.0, controlWardsBought: 1 }],
      },
    ]);

    // When
    const vm = toGameFlowViewModel(evaluation);
    const stage5 = vm.stages.find((s) => s.id === 'teamfight_closing');

    // Then
    expect(stage5?.primaryValue).toBe('표본 없음');
    expect(vm.recommendations).toHaveLength(3);
  });

  it('팀 전체 데스가 0회인 퍼펙트 게임이면 가치 데스 비율은 표본 없음이지만 met는 true이다', () => {
    // Given
    const evaluation = evaluateGameFlow([
      {
        win: true,
        goldDiff15: 1500,
        players: [{ role: 'TOP', vspm: 2.0, controlWardsBought: 2, totalDeaths: 0 }],
      },
    ]);

    // When
    const vm = toGameFlowViewModel(evaluation);
    const stage4 = vm.stages.find((s) => s.id === 'risk_management');
    const valueDeathMetric = stage4?.subMetrics.find((m) => m.label === '가치 데스 비율');

    // Then
    expect(valueDeathMetric?.value).toBe('표본 없음');
    expect(valueDeathMetric?.met).toBe(true);
  });

  it('약점 단계가 2개 이상이면 헤드라인은 우선순위(최저 점수) 순으로 약점 단계를 안내하고 정책 상수를 그대로 반영한다', () => {
    // Given
    const evaluation = evaluateGameFlow([
      {
        win: false,
        goldDiff15: -2000,
        earlyDeathTimestampsSec: Array.from({ length: 14 }, () => 300),
        hasThrow: true,
        players: [{ role: 'TOP', vspm: 1.0, preObjectiveDeaths: 8, isolatedDeaths: 9 }],
      },
    ]);

    // When
    const vm = toGameFlowViewModel(evaluation);
    const stage3 = vm.stages.find((s) => s.id === 'objective_setup');

    // Then
    expect(vm.weakCount).toBeGreaterThanOrEqual(2);
    expect(vm.headline).toContain('단계에서 흐름이 자주 끊기고 있습니다');
    expect(stage3?.targetLabel).toContain(
      `${GAME_FLOW_POLICY.objectiveSetup.scoring.goodMinSecureRate}%`
    );
  });
});
