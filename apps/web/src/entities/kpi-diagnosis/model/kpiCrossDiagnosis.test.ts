import { describe, expect, it } from 'vitest';
import type {
  AnalyzedMatch,
  PlayerMatchMetrics,
  RosterMember,
} from '../../../shared/model/index.ts';
import {
  COMPETENCY_BLUEPRINTS,
  CROSS_DIAGNOSIS_RULES,
  computeKpiCrossDiagnosis,
  computeTeamKpiWinEvidence,
  DUAL_AXIS_PASS_CUTOFF,
  evaluateMemberContributionForMatches,
  evaluateMemberThreeLayerForMatches,
  KPI_BASELINE_SPEC,
  PERSONAL_CONTRIB_BASELINE_SPEC,
  ROLE_CORE_LAYER2_SPEC,
} from '../index.ts';

function makePlayer(overrides: Partial<PlayerMatchMetrics> = {}): PlayerMatchMetrics {
  return {
    memberKey: 'm_mid',
    displayName: '미드유저',
    gameName: 'Mid',
    tagLine: 'KR1',
    isSquadMember: true,
    role: 'MID',
    championName: 'Ahri',
    kills: 7,
    deaths: 2,
    assists: 8,
    win: true,
    totalDeaths: 2,
    isolatedDeaths: 0,
    preObjectiveDeaths: 0,
    costlyDeaths: 1,
    csDiff10: 6,
    csDiff15: 12,
    goldDiff10: 300,
    goldDiff15: 650,
    xpDiff10: 200,
    xpDiff15: 400,
    turretPlates: 2,
    visionScore: 42,
    vspm: 1.4,
    trinketSwapSec: 600,
    controlWardsBought: 3,
    wardsPlaced: 14,
    wardsKilled: 6,
    firstCoreItemName: 'Luden',
    firstCoreSec: 720,
    goldHoardMinutes: 0,
    killParticipation: 68,
    damageShare: 28,
    goldShare: 22,
    tankShare: 16,
    damagePerGoldRatio: 1.32,
    totalChampionDamage: 26000,
    cspm: 7.4,
    damageDealtToObjectives: 11500,
    damageDealtToTurrets: 6200,
    timeCCingOthers: 28,
    damageTakenOnTeamPercentage: 16,
    teamfightSurvivalRate: 72,
    effectiveDamageRatio: 62,
    soloKills: 2,
    ...overrides,
  };
}

function makeMatch(overrides: Partial<AnalyzedMatch> = {}): AnalyzedMatch {
  const players: PlayerMatchMetrics[] = [
    makePlayer({
      memberKey: 'm_top',
      displayName: '탑유저',
      role: 'TOP',
      championName: 'Garen',
      vspm: 1.2,
      controlWardsBought: 2,
      wardsKilled: 4,
      damageDealtToTurrets: 8500,
      damageDealtToObjectives: 11000,
      killParticipation: 52,
    }),
    makePlayer({
      memberKey: 'm_jug',
      displayName: '정글유저',
      role: 'JUG',
      championName: 'LeeSin',
      vspm: 2.1,
      controlWardsBought: 4,
      wardsKilled: 10,
      cspm: 6.2,
      jungleCsBefore10Minutes: 60,
      damageDealtToTurrets: 3000,
      damageDealtToObjectives: 26000,
      killParticipation: 70,
    }),
    makePlayer(),
    makePlayer({
      memberKey: 'm_adc',
      displayName: '원딜유저',
      role: 'ADC',
      championName: 'Jinx',
      vspm: 1.2,
      controlWardsBought: 2,
      wardsKilled: 6,
      damagePerGoldRatio: 1.38,
      damageDealtToTurrets: 7000,
      damageDealtToObjectives: 15000,
      killParticipation: 65,
    }),
    makePlayer({
      memberKey: 'm_sup',
      displayName: '서폿유저',
      role: 'SUP',
      championName: 'Thresh',
      vspm: 2.4,
      controlWardsBought: 6,
      wardsPlaced: 24,
      wardsKilled: 12,
      cspm: 1.1,
      damagePerGoldRatio: 0.72,
      damageDealtToTurrets: 1200,
      damageDealtToObjectives: 3200,
      killParticipation: 74,
    }),
  ];

  return {
    matchId: 'KR_1001',
    gameCreation: 1730000000000,
    gameDurationSec: 1800,
    queueId: 440,
    queueLabel: '자유 랭크',
    ourTeamId: 100,
    matchedRosterCount: 5,
    compTag: '밸런스 조합',
    win: true,
    goldDiff15: 1600,
    goldTimeline: [{ minute: 15, teamGoldDiff: 1600 }],
    throwPoint: null,
    earlySkirmishes: [],
    objectiveWindows: [
      {
        objectiveType: 'DRAGON',
        timestampSec: 600,
        securedByUs: true,
        allyNearCount: 4,
        enemyNearCount: 2,
        allyWardsPlaced60s: 3,
        allyWardsCleared60s: 2,
        enemyWardsPlaced60s: 1,
        aftermathRating: 'snowball',
        afterTurretsTaken: 1,
      },
      {
        objectiveType: 'BARON_NASHOR',
        timestampSec: 1400,
        securedByUs: true,
        allyNearCount: 5,
        enemyNearCount: 3,
        allyWardsPlaced60s: 4,
        allyWardsCleared60s: 2,
        enemyWardsPlaced60s: 1,
        aftermathRating: 'snowball',
        afterTurretsTaken: 2,
      },
    ],
    missedOpportunities: [],
    deathEvents: [],
    players,
    note: '',
    source: 'riot',
    ...overrides,
  };
}

const ROSTER: RosterMember[] = [
  { memberKey: 'm_top', displayName: '탑유저', gameName: 'Top', tagLine: 'KR1' },
  { memberKey: 'm_jug', displayName: '정글유저', gameName: 'Jug', tagLine: 'KR1' },
  { memberKey: 'm_mid', displayName: '미드유저', gameName: 'Mid', tagLine: 'KR1' },
  { memberKey: 'm_adc', displayName: '원딜유저', gameName: 'Adc', tagLine: 'KR1' },
  { memberKey: 'm_sup', displayName: '서폿유저', gameName: 'Sup', tagLine: 'KR1' },
];

describe('entities/kpi-diagnosis 교차 진단 및 2축 평가', () => {
  it('경기가 없으면 누락 상태의 5개 개인·팀 KPI와 빈 액션을 안전하게 반환한다', () => {
    // Given
    const emptyMatches: AnalyzedMatch[] = [];

    // When
    const report = computeKpiCrossDiagnosis(emptyMatches, ROSTER);

    // Then
    expect(report.matchCount).toBe(0);
    expect(report.individualKpis).toHaveLength(5);
    expect(report.teamKpis).toHaveLength(5);
    expect(report.individualKpis.every((r) => r.status === 'missing')).toBe(true);
    expect(report.teamKpis.every((r) => r.status === 'missing')).toBe(true);
    expect(report.topActions).toHaveLength(0);
    expect(report.individualThreeLayer).toBeNull();
    expect(report.personalTeamContribution).toBeNull();
  });

  it('우수한 팀 경기 표본을 진단하면 이상적 싱크 패턴과 70점 이상 점수를 산출한다', () => {
    // Given
    const matches = [makeMatch({ matchId: 'KR_1' }), makeMatch({ matchId: 'KR_2' })];

    // When
    const report = computeKpiCrossDiagnosis(matches, ROSTER, {
      targetScope: 'TEAM',
      horizon: 'all',
    });

    // Then
    expect(report.matchCount).toBe(2);
    expect(report.winRate).toBe(100);
    expect(report.teamScore100.totalScore).toBeGreaterThanOrEqual(DUAL_AXIS_PASS_CUTOFF);
    expect(report.crossDiagnosis.patternId).toBe('ideal_sync');
    expect(report.crossDiagnosis.memberMatrix).toHaveLength(5);
    expect(report.crossDiagnosis.phaseBreakdowns).toHaveLength(3);
    expect(report.competencies).toHaveLength(5);
  });

  it('개인 3계층 및 팀 기여도 단축 평가기가 0~100 범위 점수와 등급을 반환한다', () => {
    // Given
    const matches = [makeMatch()];

    // When
    const threeLayer = evaluateMemberThreeLayerForMatches(matches, 'm_mid', 'MID');
    const contrib = evaluateMemberContributionForMatches(matches, 'm_mid', 'MID');

    // Then
    expect(threeLayer).not.toBeNull();
    expect(threeLayer?.totalScore).toBeGreaterThanOrEqual(70);
    expect(threeLayer?.totalScore).toBeLessThanOrEqual(100);
    expect(threeLayer?.commonMetrics).toHaveLength(4);
    expect(threeLayer?.roleMetrics).toHaveLength(2);
    expect(contrib).not.toBeNull();
    expect(contrib?.totalScore).toBeGreaterThanOrEqual(70);
    expect(contrib?.rows).toHaveLength(5);
  });

  it('명세 카탈로그와 팀 KPI 승리 근거 분석이 모든 필수 항목을 노출한다', () => {
    // Given
    const matches = [makeMatch()];

    // When
    const evidence = computeTeamKpiWinEvidence(matches);

    // Then
    expect(COMPETENCY_BLUEPRINTS).toHaveLength(5);
    expect(KPI_BASELINE_SPEC).toHaveLength(10);
    expect(CROSS_DIAGNOSIS_RULES).toHaveLength(4);
    expect(PERSONAL_CONTRIB_BASELINE_SPEC).toHaveLength(5);
    expect(Object.keys(ROLE_CORE_LAYER2_SPEC)).toHaveLength(5);
    expect(evidence).toHaveLength(5);
  });
});
