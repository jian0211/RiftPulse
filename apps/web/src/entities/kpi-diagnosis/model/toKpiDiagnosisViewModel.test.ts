import { KPI_DIAGNOSIS_POLICY } from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import {
  DUAL_AXIS_PATTERNS_SPEC,
  presentDualAxisDiagnosis,
  presentScoreBand,
  presentTeamKpiWinEvidence,
  presentTeamScore100,
} from '../index.ts';

describe('web entities/kpi-diagnosis 뷰모델 변환', () => {
  it('점수 등급과 Guardrail B 상한에 맞는 한글 상태 라벨을 부여한다', () => {
    // Given
    const rawHigh = 94;

    // When
    const uncapped = presentScoreBand(rawHigh, false);
    const capped = presentScoreBand(rawHigh, true);

    // Then
    expect(uncapped).toEqual({ score: 94, grade: 'S', statusLabel: '최상' });
    expect(capped).toEqual({ score: 94, grade: 'B', statusLabel: '양호' });
  });

  it('팀 KPI 100점 환산 및 실측 승리 근거에 한국어 메타 라벨을 연결한다', () => {
    // Given
    const rows = [
      { id: 'team_early_plates', status: 'pass' as const, baselinePct: 100 },
      { id: 'team_vspm', status: 'pass' as const, baselinePct: 140 },
    ];
    const sampleMatches = [
      {
        win: true,
        goldDiff15: 1300,
        hasThrow: false,
        players: [
          { vspm: 2.0, controlWardsBought: 1, damageDealtToTurrets: 12000 },
          { vspm: 2.0, controlWardsBought: 1, damageDealtToTurrets: 11000 },
          { vspm: 1.5, controlWardsBought: 1, damageDealtToTurrets: 0 },
          { vspm: 1.5, controlWardsBought: 1, damageDealtToTurrets: 0 },
        ],
        objectives: [{ securedByUs: true, allyNearCount: 4, aftermathRating: 'snowball' }],
        missedConversionCount: 0,
      },
    ];

    // When
    const teamScore = presentTeamScore100(rows);
    const evidence = presentTeamKpiWinEvidence(sampleMatches);

    // Then
    expect(teamScore.totalScore).toBe(88);
    expect(teamScore.grade).toBe('A');
    expect(teamScore.statusLabel).toBe('안정');
    expect(evidence).toHaveLength(5);
    expect(evidence.every((ev) => ev.label.length > 0 && ev.targetLabel.length > 0)).toBe(true);
    expect(evidence.find((ev) => ev.kpiId === 'team_early_plates')?.metWinRate).toBe(100);
  });

  it('70점 2축 판독 뷰모델은 4사분면 패턴·레이어 내역·policy 기준선 문자열을 일관되게 반환한다', () => {
    // Given
    const targetLabel = '김탑솔';
    const cutoffText = `${KPI_DIAGNOSIS_POLICY.dualAxisPassCutoff}점`;

    // When
    const idealLargeGap = presentDualAxisDiagnosis({
      targetLabel,
      individualScore: 90,
      contributionScore: 71,
      layerBreakdown: { commonScore: 36, roleScore: 27, archetypeScore: 27 },
    });
    const soloPlay = presentDualAxisDiagnosis({
      targetLabel,
      individualScore: 86,
      contributionScore: 54,
      individualCapped: true,
      individualCapReason: '기본기 2개 미달로 B 상한',
    });
    const overSacrifice = presentDualAxisDiagnosis({
      targetLabel,
      individualScore: 60,
      contributionScore: 78,
    });
    const bothLow = presentDualAxisDiagnosis({
      targetLabel,
      individualScore: 52,
      contributionScore: 48,
      layerBreakdown: { commonScore: 18, roleScore: 18, archetypeScore: 16 },
    });

    // Then
    expect(DUAL_AXIS_PATTERNS_SPEC).toHaveLength(4);
    expect(idealLargeGap.patternId).toBe('ideal_sync');
    expect(idealLargeGap.summary).toContain(targetLabel);
    expect(idealLargeGap.summary).toContain('3계층 개인 수행(공통 36 · 역할 27 · 성향 27)');
    expect(idealLargeGap.summary).toContain('19점 편차');
    expect(soloPlay.patternId).toBe('solo_play');
    expect(soloPlay.headline).toContain(cutoffText);
    expect(soloPlay.individualGrade).toBe('B');
    expect(soloPlay.summary).toContain('기본기 2개 미달로 B 상한');
    expect(overSacrifice.patternId).toBe('over_sacrifice');
    expect(bothLow.patternId).toBe('both_low');
    expect(bothLow.summary).toContain('공통 18/40');
  });
});
