import {
  type ChampionArchetypeId,
  computeMemberRoleMastery,
  evaluateRoleScorecard,
  ROLE_SCORECARD_POLICY,
} from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import { type ArchetypeSummaryRef, toRoleMasteryView, toRoleScorecardView } from '../index.ts';

function stubArchetypeResolver(id: ChampionArchetypeId): ArchetypeSummaryRef {
  return {
    id,
    role: 'TOP',
    label: `라벨:${id}`,
    shortTag: `태그:${id}`,
    summary: '요약',
    keyMetrics: ['지표1', '지표2'],
  };
}

describe('web entities/role-scorecard ViewModel 변환', () => {
  it('결측 한타 생존율·유효 딜은 label을 유지한 채 myDisplay만 집계 없음으로 표시한다', () => {
    // Given
    const domainCard = evaluateRoleScorecard({
      memberKey: 'm1',
      displayName: '미드유저',
      role: 'MID',
      championName: 'Orianna',
      totalChampionDamage: 18000,
      teamfightSurvivalRate: null,
      effectiveDamageRatio: null,
    });

    // When
    const view = toRoleScorecardView(domainCard, stubArchetypeResolver);
    const eff = view.duties.find((d) => d.key === 'mid_arch_mage_eff');
    const surv = view.duties.find((d) => d.key === 'mid_arch_mage_surv');

    // Then
    expect(eff?.label).toBe('유효 딜 비율');
    expect(eff?.myDisplay).toContain('집계 없음');
    expect(surv?.label).toBe('한타 생존율');
    expect(surv?.myDisplay).toBe('집계 없음');
  });

  it('Guardrail 발동 시 gradeCapReason에 ROLE_SCORECARD_POLICY의 B 상한이 동적으로 표시된다', () => {
    // Given
    const domainCard = evaluateRoleScorecard({
      memberKey: 'm1',
      displayName: '탑유저',
      role: 'TOP',
      championName: 'Jax',
      csDiff15: -25,
      goldDiff15: -1500,
      isolatedDeaths: 5,
      costlyDeaths: 1,
    });

    // When
    const view = toRoleScorecardView(domainCard, stubArchetypeResolver);

    // Then
    expect(view.gradeCapped).toBe(true);
    expect(view.gradeCapReason).toContain(
      `최고 등급 ${ROLE_SCORECARD_POLICY.guardrail.capGrade} 제한`
    );
  });

  it('누적 역할 숙련도 결과를 주입된 아키타입 리졸버로 ViewModel로 변환한다', () => {
    // Given
    const domainMastery = computeMemberRoleMastery([
      {
        gameDurationSec: 1800,
        player: {
          memberKey: 'm1',
          displayName: '탑유저',
          role: 'TOP',
          championName: 'Jax',
          damageDealtToTurrets: 5500,
        },
      },
    ]);
    if (!domainMastery) throw new Error('expected mastery');

    // When
    const view = toRoleMasteryView(domainMastery, stubArchetypeResolver);

    // Then
    expect(view.roleTitle).toBe('사이드 주도권 · 고립 억제');
    expect(view.archetypeBreakdown[0]?.label).toBe('라벨:top_split');
    expect(view.duties).toHaveLength(5);
  });
});
