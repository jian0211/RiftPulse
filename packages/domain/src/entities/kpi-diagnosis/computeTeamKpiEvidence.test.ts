import { describe, expect, it } from 'vitest';
import { isDomainError } from '../shared/index.ts';
import { computeTeamKpiWinEvidence, type TeamKpiEvidenceMatchInput } from './index.ts';

function makeEvidenceMatch(
  overrides: Partial<TeamKpiEvidenceMatchInput> = {}
): TeamKpiEvidenceMatchInput {
  return {
    win: true,
    goldDiff15: 1200,
    hasThrow: false,
    players: [
      { vspm: 1.5, controlWardsBought: 1, damageDealtToTurrets: 6000 },
      { vspm: 2.0, controlWardsBought: 1, damageDealtToTurrets: 5000 },
      { vspm: 1.4, controlWardsBought: 1, damageDealtToTurrets: 5000 },
      { vspm: 2.2, controlWardsBought: 1, damageDealtToTurrets: 6000 },
      { vspm: 0.9, controlWardsBought: 0, damageDealtToTurrets: 2000 },
    ],
    objectives: [
      { securedByUs: true, allyNearCount: 4, aftermathRating: 'snowball' },
      { securedByUs: true, allyNearCount: 3, aftermathRating: 'clean_reset' },
    ],
    missedConversionCount: 0,
    ...overrides,
  };
}

describe('kpi-diagnosis 팀 5대 KPI 승리 근거 (computeTeamKpiWinEvidence)', () => {
  it('빈 경기 배열이면 5개 KPI 모두 null 승률·격차와 표본 0을 반환한다', () => {
    // Given
    const empty: TeamKpiEvidenceMatchInput[] = [];

    // When
    const evidence = computeTeamKpiWinEvidence(empty);

    // Then
    expect(evidence).toHaveLength(5);
    expect(evidence.every((item) => item.metSample === 0 && item.missSample === 0)).toBe(true);
    expect(
      evidence.every(
        (item) => item.metWinRate === null && item.missWinRate === null && item.winRateGap === null
      )
    ).toBe(true);
  });

  it('5종 팀 KPI(초반·오브젝트·전환·시야·굳히기) 모두 표본 제외와 승률 격차를 정확히 산출한다', () => {
    // Given
    const aheadWin = makeEvidenceMatch({ win: true, goldDiff15: 1200, hasThrow: false });
    const behindCleanLoss = makeEvidenceMatch({
      win: false,
      goldDiff15: -1500,
      hasThrow: false,
      players: [{ vspm: 2.0, controlWardsBought: 0, damageDealtToTurrets: 1000 }],
      objectives: [{ securedByUs: false, allyNearCount: 1, aftermathRating: 'wipe_collapse' }],
      missedConversionCount: 2,
    });
    const throwLoss = makeEvidenceMatch({
      win: false,
      goldDiff15: 1500,
      hasThrow: true,
    });
    const noObjectivesLoss = makeEvidenceMatch({
      win: false,
      goldDiff15: null,
      hasThrow: false,
      players: [{ vspm: 5.0, controlWardsBought: 1, damageDealtToTurrets: 22000 }],
      objectives: [],
      missedConversionCount: 0,
    });

    // When
    const evidence = computeTeamKpiWinEvidence([
      aheadWin,
      behindCleanLoss,
      throwLoss,
      noObjectivesLoss,
    ]);
    const byId = new Map(evidence.map((e) => [e.kpiId, e]));

    // Then
    expect(byId.get('team_early_plates')?.metSample).toBe(2);
    expect(byId.get('team_early_plates')?.missSample).toBe(1);
    expect(byId.get('team_early_plates')?.winRateGap).toBe(50);

    expect(byId.get('team_obj_setup')?.metSample).toBe(2);
    expect(byId.get('team_obj_setup')?.missSample).toBe(1);

    expect(byId.get('team_kill_obj_conv')?.metSample).toBe(3);
    expect(byId.get('team_kill_obj_conv')?.missSample).toBe(1);

    expect(byId.get('team_vspm')?.metSample).toBe(2);
    expect(byId.get('team_vspm')?.missSample).toBe(2);
    expect(byId.get('team_vspm')?.metWinRate).toBe(50);
    expect(byId.get('team_vspm')?.missWinRate).toBe(0);

    expect(byId.get('team_lead_closing')?.metSample).toBe(1);
    expect(byId.get('team_lead_closing')?.missSample).toBe(1);
    expect(byId.get('team_lead_closing')?.winRateGap).toBe(100);
  });

  it('순수 함수 불변식: 입력 경기 배열과 중첩 객체를 변이하지 않는다', () => {
    // Given
    const input = [makeEvidenceMatch({ win: true })];
    const snapshot = JSON.stringify(input);

    // When
    computeTeamKpiWinEvidence(input);

    // Then
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('음수 포탑 딜이나 NaN goldDiff15가 입력되면 INVALID_INPUT DomainError를 던진다', () => {
    // Given
    const badMatches: TeamKpiEvidenceMatchInput[] = [
      makeEvidenceMatch({ players: [{ damageDealtToTurrets: -100 }] }),
      makeEvidenceMatch({ goldDiff15: Number.NaN }),
    ];

    // When
    const errors: unknown[] = [];
    for (const match of badMatches) {
      try {
        computeTeamKpiWinEvidence([match]);
      } catch (error) {
        errors.push(error);
      }
    }

    // Then
    expect(errors).toHaveLength(2);
    for (const err of errors) {
      expect(isDomainError(err)).toBe(true);
      if (isDomainError(err)) expect(err.code).toBe('INVALID_INPUT');
    }
  });
});
