import { describe, expect, it } from 'vitest';
import { formatMemberMasteryForPrompt, formatRoleScorecardForPrompt } from './index.ts';

describe('server adapters/coach roleScorecardPrompt', () => {
  it('단일 경기 2계층 역할 스코어카드를 AI 프롬프트 문자열로 포맷한다', () => {
    // Given
    const scorecard = {
      role: 'TOP' as const,
      displayName: '김탑',
      championName: 'Jax',
      enemyChampionName: 'Garen',
      archetype: { label: '스플릿 · 브루저 탑' },
      totalScore: 84,
      coreScore: 48,
      archetypeScore: 36,
      grade: 'A',
      gradeCapped: false,
      gradeCapReason: null,
      passCount: 4,
      warnCount: 1,
      failCount: 0,
      duties: [
        {
          tier: 'core' as const,
          statusLabel: '충족·상대우위',
          label: '15분 라인전 기반',
          myDisplay: 'CS +8 · +600G',
          standardDisplay: 'CS ≥ -8 · 골드 ≥ -400G',
          enemyDisplay: '맞라이너 기준 0',
          enemyDiffDisplay: '+8 CS',
          score: 20,
        },
      ],
    };

    // When
    const text = formatRoleScorecardForPrompt(scorecard);

    // Then
    expect(text).toContain('탑 김탑(Jax vs Garen · 아키타입: 스플릿 · 브루저 탑)');
    expect(text).toContain('84점(A) (기본 48/60 + 특화 36/40)');
    expect(text).toContain('[기본의무 · 충족·상대우위] 15분 라인전 기반');
  });

  it('누적 역할 숙련도 요약을 Guardrail 상한과 주력 아키타입을 포함해 포맷한다', () => {
    // Given
    const mastery = {
      displayName: '이서폿',
      role: 'SUP' as const,
      games: 10,
      avgScore: 76,
      avgCoreScore: 44,
      avgArchetypeScore: 32,
      guardrailCapCount: 2,
      grade: 'B',
      archetypeBreakdown: [{ shortTag: '탱커/이니시', games: 7, avgScore: 78, grade: 'B' }],
      duties: [
        {
          tier: 'core' as const,
          label: '시야 장악 (VSPM)',
          avgMyDisplay: '2.10/분 (제거 5.0)',
          standardDisplay: '≥ 1.80/분',
          standardPassRate: 80,
          avgEnemyDisplay: '1.70/분',
          avgDiffDisplay: '+0.40/분',
          enemyWinRate: 70,
          statusLabel: '역할 안정',
        },
      ],
      weakestDuty: { label: '손해 · 직전 데스 억제' },
    };

    // When
    const text = formatMemberMasteryForPrompt(mastery);

    // Then
    expect(text).toContain('이서폿 (주포지션 서폿 10판 · 2계층 평균 76점 B');
    expect(text).toContain('Guardrail B상한 2/10판');
    expect(text).toContain('주력아키타입: 탱커/이니시(7판 78점/B)');
    expect(text).toContain('최우선 교정 항목: 손해 · 직전 데스 억제');
  });
});
