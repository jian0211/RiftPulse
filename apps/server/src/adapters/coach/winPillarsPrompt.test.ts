import { WIN_PILLARS_POLICY } from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import {
  ANALYSIS_PRINCIPLES_AGENT_RULES,
  formatFourPillarsForPrompt,
  formatTeamPillarEvidenceForPrompt,
} from './index.ts';

describe('server adapters/coach winPillarsPrompt', () => {
  it('단일 경기 4대 기둥 요약을 AI 프롬프트 문자열로 포맷한다', () => {
    // Given
    const summary = {
      passCount: 3,
      verdict: '승리 기준 4대 기둥 중 3개 충족',
      subVerdict: '핵심 승요인: 초반 기반(+1,200G)',
      pillars: [
        {
          order: 1,
          title: '초반 기반',
          phaseLabel: '0~14분',
          statusLabel: '충족',
          primaryMetricLabel: '15분 팀 골드차',
          primaryValueDisplay: '+1,200G',
          targetDisplay: '≥ 0G · 14분 전 데스 ≤ 10',
          secondaryDetail: '14분 전 팀 데스 4회',
        },
      ],
    };

    // When
    const text = formatFourPillarsForPrompt(summary);

    // Then
    expect(text).toContain('[팀 승리 기준 · 4대 기둥 판정: 3/4 충족]');
    expect(text).toContain('[01 초반 기반 (0~14분) · 충족]');
    expect(text).toContain('+1,200G');
  });

  it('팀 4대 기둥 실측 요약 프롬프트에 합류·승률 격차와 실행 규칙을 포함한다', () => {
    // Given
    const evidence = [
      {
        order: 2,
        title: '오브젝트 설계',
        metricName: '오브젝트 합류 인원 우세',
        targetDisplay: '아군 ≥ 상대',
        winAvgDisplay: '+0.80명',
        lossAvgDisplay: '-0.40명',
        metWinRate: 80,
        metSample: '4/5',
        missWinRate: 20,
        missSample: '1/5',
        winRateGap: 60,
        actionRule: '오브젝트 40~60초 전 라인 정리 후 먼저 합류',
      },
    ];
    const aggregate = {
      matchCount: 10,
      avgPassCount: 2.8,
      threePlusCount: 6,
      threePlusRate: 60,
      threePlusWinRate: 83,
      underThreeWinRate: 25,
    };

    // When
    const text = formatTeamPillarEvidenceForPrompt(evidence, aggregate);

    // Then
    expect(text).toContain('4대 기둥 실측 요약 (10경기)');
    expect(text).toContain('합류');
    expect(text).toContain('[+60%p]');
  });

  it('승률·격차 지표가 null이면 하이픈(-)으로 안전하게 표시한다', () => {
    // Given
    const evidence = [
      {
        order: 1,
        title: '초반 기반',
        metricName: '15분 팀 골드차',
        targetDisplay: '≥ 0G',
        winAvgDisplay: '집계 없음',
        lossAvgDisplay: '집계 없음',
        metWinRate: null,
        metSample: '0/0',
        missWinRate: null,
        missSample: '0/0',
        winRateGap: null,
        actionRule: '14분 전 데스 억제',
      },
    ];
    const aggregate = {
      matchCount: 0,
      avgPassCount: 0,
      threePlusCount: 0,
      threePlusRate: 0,
      threePlusWinRate: null,
      underThreeWinRate: null,
    };

    // When
    const text = formatTeamPillarEvidenceForPrompt(evidence, aggregate);

    // Then
    expect(text).toContain('충족 시 승률 -% vs 미달 시 승률 -%');
    expect(text).toContain('[-]');
  });

  it('AI 코치 평가 기준서에 WIN_PILLARS_POLICY 임계값과 핵심 키워드가 포함된다', () => {
    // Given
    const rules = ANALYSIS_PRINCIPLES_AGENT_RULES;

    // When
    const expectedQuadrant = `단일 ${WIN_PILLARS_POLICY.quadrant.individualMinScore}점 4사분면`;
    const expectedSurvival = `한타 생존율(≥${WIN_PILLARS_POLICY.combat.passMinSurvival}%)`;
    const expectedEffDmg = `유효 딜(≥${WIN_PILLARS_POLICY.combat.passMinEffDmg}%)`;

    // Then
    expect(rules).toContain(expectedQuadrant);
    expect(rules).toContain(expectedSurvival);
    expect(rules).toContain(expectedEffDmg);
  });
});
