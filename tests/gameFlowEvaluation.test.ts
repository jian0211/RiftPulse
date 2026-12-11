import { describe, expect, it } from 'vitest';
import { computeTeamGameFlowDiagnosis } from '../src/lib/gameFlowEvaluation.ts';
import type { AnalyzedMatch } from '../src/types/analytics.ts';

function makeMatch(overrides: Partial<AnalyzedMatch> = {}): AnalyzedMatch {
  return {
    matchId: 'KR_1',
    queueId: 440,
    queueLabel: '자유랭크 5:5',
    gameCreation: Date.now(),
    gameDurationSec: 1800,
    win: true,
    ourTeamId: 100,
    matchedRosterCount: 5,
    compTag: '한타 조합',
    players: [
      {
        memberKey: 'm1',
        isSquadMember: true,
        role: 'TOP',
        displayName: 'Top',
        gameName: 'Top',
        tagLine: 'KR1',
        championName: 'Gnar',
        kills: 4,
        deaths: 2,
        assists: 6,
        win: true,
        csDiff10: 5,
        csDiff15: 10,
        goldDiff10: 300,
        goldDiff15: 600,
        xpDiff10: 200,
        xpDiff15: 400,
        turretPlates: 2,
        controlWardsBought: 3,
        wardsPlaced: 12,
        wardsKilled: 4,
        visionScore: 35,
        vspm: 1.2,
        trinketSwapSec: 600,
        isolatedDeaths: 1,
        preObjectiveDeaths: 0,
        totalDeaths: 2,
        firstCoreItemName: 'Trinity Force',
        firstCoreSec: 720,
        goldHoardMinutes: 1,
        goldShare: 20,
        damageShare: 22,
        tankShare: 25,
        damagePerGoldRatio: 1.4,
        killParticipation: 65,
        valueDeaths: 1,
        costlyDeaths: 1,
        effectiveDamageRatio: 55,
        teamfightSurvivalRate: 70,
        damageDealtToTurrets: 5000,
      },
      {
        memberKey: 'm2',
        isSquadMember: true,
        role: 'JUG',
        displayName: 'Jug',
        gameName: 'Jug',
        tagLine: 'KR1',
        championName: 'LeeSin',
        kills: 5,
        deaths: 2,
        assists: 8,
        win: true,
        csDiff10: 4,
        csDiff15: 8,
        goldDiff10: 200,
        goldDiff15: 400,
        xpDiff10: 150,
        xpDiff15: 300,
        turretPlates: 1,
        controlWardsBought: 3,
        wardsPlaced: 14,
        wardsKilled: 5,
        visionScore: 42,
        vspm: 1.8,
        trinketSwapSec: 540,
        isolatedDeaths: 0,
        preObjectiveDeaths: 0,
        totalDeaths: 2,
        firstCoreItemName: 'Eclipse',
        firstCoreSec: 720,
        goldHoardMinutes: 0,
        goldShare: 18,
        damageShare: 18,
        tankShare: 20,
        damagePerGoldRatio: 1.2,
        killParticipation: 70,
        valueDeaths: 1,
        costlyDeaths: 1,
        effectiveDamageRatio: 54,
        teamfightSurvivalRate: 68,
        damageDealtToTurrets: 5500,
      },
      {
        memberKey: 'm3',
        isSquadMember: true,
        role: 'MID',
        displayName: 'Mid',
        gameName: 'Mid',
        tagLine: 'KR1',
        championName: 'Ahri',
        kills: 6,
        deaths: 2,
        assists: 7,
        win: true,
        csDiff10: 5,
        csDiff15: 10,
        goldDiff10: 250,
        goldDiff15: 450,
        xpDiff10: 150,
        xpDiff15: 280,
        turretPlates: 1,
        controlWardsBought: 2,
        wardsPlaced: 12,
        wardsKilled: 4,
        visionScore: 34,
        vspm: 1.2,
        trinketSwapSec: 600,
        isolatedDeaths: 0,
        preObjectiveDeaths: 0,
        totalDeaths: 2,
        firstCoreItemName: 'Malignance',
        firstCoreSec: 720,
        goldHoardMinutes: 0,
        goldShare: 21,
        damageShare: 25,
        tankShare: 10,
        damagePerGoldRatio: 1.35,
        killParticipation: 70,
        valueDeaths: 1,
        costlyDeaths: 1,
        effectiveDamageRatio: 58,
        teamfightSurvivalRate: 72,
        damageDealtToTurrets: 5500,
      },
      {
        memberKey: 'm4',
        isSquadMember: true,
        role: 'ADC',
        displayName: 'Adc',
        gameName: 'Adc',
        tagLine: 'KR1',
        championName: 'Jinx',
        kills: 7,
        deaths: 2,
        assists: 6,
        win: true,
        csDiff10: 6,
        csDiff15: 12,
        goldDiff10: 250,
        goldDiff15: 500,
        xpDiff10: 120,
        xpDiff15: 250,
        turretPlates: 1,
        controlWardsBought: 1,
        wardsPlaced: 10,
        wardsKilled: 3,
        visionScore: 30,
        vspm: 1.1,
        trinketSwapSec: 660,
        isolatedDeaths: 0,
        preObjectiveDeaths: 0,
        totalDeaths: 2,
        firstCoreItemName: 'Kraken Slayer',
        firstCoreSec: 750,
        goldHoardMinutes: 0,
        goldShare: 23,
        damageShare: 27,
        tankShare: 8,
        damagePerGoldRatio: 1.45,
        killParticipation: 68,
        valueDeaths: 1,
        costlyDeaths: 1,
        effectiveDamageRatio: 56,
        teamfightSurvivalRate: 70,
        damageDealtToTurrets: 6500,
      },
      {
        memberKey: 'm5',
        isSquadMember: true,
        role: 'SUP',
        displayName: 'Sup',
        gameName: 'Sup',
        tagLine: 'KR1',
        championName: 'Nautilus',
        kills: 1,
        deaths: 3,
        assists: 12,
        win: true,
        csDiff10: 0,
        csDiff15: 0,
        goldDiff10: 100,
        goldDiff15: 200,
        xpDiff10: 100,
        xpDiff15: 200,
        turretPlates: 2,
        controlWardsBought: 6,
        wardsPlaced: 28,
        wardsKilled: 12,
        visionScore: 60,
        vspm: 2.1,
        trinketSwapSec: 540,
        isolatedDeaths: 0,
        preObjectiveDeaths: 1,
        totalDeaths: 3,
        firstCoreItemName: 'Locket',
        firstCoreSec: 780,
        goldHoardMinutes: 0,
        goldShare: 12,
        damageShare: 8,
        tankShare: 30,
        damagePerGoldRatio: 0.9,
        killParticipation: 75,
        valueDeaths: 2,
        costlyDeaths: 1,
        effectiveDamageRatio: 40,
        teamfightSurvivalRate: 65,
        damageDealtToTurrets: 2000,
      },
    ],
    deathEvents: [
      {
        id: 'd1',
        timestampSec: 400,
        victimMemberKey: 'm2',
        victimRole: 'SUP',
        victimName: 'Sup',
        championName: 'Nautilus',
        x: 7000,
        y: 7000,
        zoneLabel: '강가',
        isIsolated: false,
        nearObjective: false,
      },
    ],
    objectiveWindows: [
      {
        timestampSec: 900,
        objectiveType: 'DRAGON',
        securedByUs: true,
        allyWardsPlaced60s: 4,
        allyWardsCleared60s: 2,
        enemyWardsPlaced60s: 2,
        allyNearCount: 4,
        enemyNearCount: 3,
        setupPhase: { status: 'advantage', label: '선시야 우세', summary: '우세' },
        aftermathRating: 'clean_reset',
      },
    ],
    earlySkirmishes: [
      {
        timestampSec: 480,
        locationZone: '바위게',
        allyParticipants: 3,
        enemyParticipants: 2,
        allyRoles: ['TOP', 'JUG', 'MID'],
        allyMemberKeys: ['m1'],
        wonSkirmish: true,
        killsForUs: 2,
        killsForEnemy: 0,
      },
    ],
    goldTimeline: [{ minute: 15, teamGoldDiff: 1200 }],
    goldDiff15: 1200,
    throwPoint: null,
    missedOpportunities: [],
    note: '',
    source: 'riot',
    ...overrides,
  };
}

describe('computeTeamGameFlowDiagnosis', () => {
  it('handles empty match list gracefully', () => {
    const res = computeTeamGameFlowDiagnosis([]);
    expect(res.analyzedCount).toBe(0);
    expect(res.stages).toHaveLength(0);
    expect(res.recommendations).toHaveLength(0);
  });

  it('evaluates all 5 sequential stages as good for strong matches', () => {
    const res = computeTeamGameFlowDiagnosis([makeMatch()]);
    expect(res.stages.map((s) => s.id)).toEqual([
      'early_lane',
      'vision_control',
      'objective_setup',
      'risk_management',
      'teamfight_closing',
    ]);
    expect(res.goodCount).toBe(5);
    expect(res.weakCount).toBe(0);
    expect(res.recommendations).toHaveLength(3);
  });

  it('prioritizes weak stages first in recommendations', () => {
    const weakVisionAndRiskMatch = makeMatch({
      win: false,
      goldDiff15: 400,
      objectiveWindows: [
        {
          timestampSec: 900,
          objectiveType: 'DRAGON',
          securedByUs: false,
          allyWardsPlaced60s: 0,
          allyWardsCleared60s: 0,
          enemyWardsPlaced60s: 4,
          allyNearCount: 2,
          enemyNearCount: 4,
          setupPhase: { status: 'blind', label: '블라인드', summary: '시야 없음' },
          aftermathRating: 'wipe_collapse',
        },
      ],
      throwPoint: {
        minute: 22,
        peakLeadGold: 3000,
        dropGold: 3500,
        summary: '바론 앞 역전',
      },
    });
    // Increase pre-objective deaths to trigger weak risk_management (> 6)
    weakVisionAndRiskMatch.players[0].preObjectiveDeaths = 7;
    weakVisionAndRiskMatch.players[0].isolatedDeaths = 8;

    const res = computeTeamGameFlowDiagnosis([weakVisionAndRiskMatch]);
    const visionStage = res.stages.find((s) => s.id === 'vision_control');
    const riskStage = res.stages.find((s) => s.id === 'risk_management');
    expect(visionStage?.status).toBe('weak');
    expect(riskStage?.status).toBe('weak');

    // Top recommendations should come from weak stages
    const recStatuses = res.recommendations.map((r) => r.stageStatus);
    expect(recStatuses[0]).toBe('weak');
    expect(recStatuses[1]).toBe('weak');
  });

  it('keeps risk_management score scale-invariant regardless of total match count', () => {
    const throwMatch = makeMatch({
      win: false,
      throwPoint: {
        minute: 24,
        peakLeadGold: 2800,
        dropGold: 3200,
        summary: '리드 소실',
      },
    });
    const cleanMatch = makeMatch({ win: true, throwPoint: null });
    const smallBatch = [throwMatch, cleanMatch, cleanMatch, cleanMatch, cleanMatch]; // 20% throw rate
    const largeBatch = Array.from({ length: 10 }, () => smallBatch).flat(); // 50 matches, same 20% throw rate

    const smallRisk = computeTeamGameFlowDiagnosis(smallBatch).stages.find(
      (s) => s.id === 'risk_management'
    );
    const largeRisk = computeTeamGameFlowDiagnosis(largeBatch).stages.find(
      (s) => s.id === 'risk_management'
    );

    expect(smallRisk?.score).toBe(largeRisk?.score);
    expect(largeRisk?.score).toBeGreaterThan(50);
  });

  it('never picks a weak (보완 필요) stage as strongestStage when a good or warn stage exists', () => {
    const match = makeMatch({
      win: false,
      goldDiff15: 300, // Stage 1 good
      objectiveWindows: [
        {
          timestampSec: 900,
          objectiveType: 'DRAGON',
          securedByUs: true,
          allyWardsPlaced60s: 0,
          allyWardsCleared60s: 0,
          enemyWardsPlaced60s: 3,
          allyNearCount: 4,
          enemyNearCount: 3,
          setupPhase: { status: 'blind', label: '블라인드', summary: '블라인드 진입' },
          aftermathRating: 'clean_reset',
        },
      ],
    });
    // Set team VSPM sum to ~5.65 while blindRate is 100% -> Stage 2 must be 'weak'
    match.players[0].vspm = 0.9;
    match.players[1].vspm = 1.4;
    match.players[2].vspm = 0.95;
    match.players[3].vspm = 0.8;
    match.players[4].vspm = 1.6;

    const res = computeTeamGameFlowDiagnosis([match]);
    const visionStage = res.stages.find((s) => s.id === 'vision_control');
    expect(visionStage?.status).toBe('weak');
    expect(visionStage?.score).toBeLessThan(50);
    expect(res.strongestStage?.id).not.toBe('vision_control');
    expect(res.strongestStage?.status).toBe('good');
  });
});
