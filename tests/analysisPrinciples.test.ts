import { describe, expect, it } from 'vitest';
import {
  evaluateDiagnosticQuadrant,
  computeTeamFourPillarSummary,
  type SingleMatchFourPillarSummary,
} from '../src/lib/winPillars.ts';
import { computeMemberRoleMastery } from '../src/lib/roleBenchmarks.ts';
import { buildTeamCoachingDossier } from '../server/services/coach/dossierBuilder.ts';
import { FIXED_SQUAD_ROSTER } from '../server/config/roster.ts';
import type {
  AnalyzedMatch,
  PlayerMatchMetrics,
  PlayerRoleScorecard,
  Role,
} from '../src/types/analytics.ts';

const ROLE_ORDER: Role[] = ['TOP', 'JUG', 'MID', 'ADC', 'SUP'];

function makePlayer(
  role: Role,
  overrides: Partial<PlayerMatchMetrics> = {}
): PlayerMatchMetrics {
  const idx = ROLE_ORDER.indexOf(role);
  const member = FIXED_SQUAD_ROSTER[idx] ?? FIXED_SQUAD_ROSTER[0];
  return {
    memberKey: member.memberKey,
    isSquadMember: true,
    role,
    displayName: member.displayName,
    gameName: member.gameName,
    tagLine: member.tagLine,
    championName: 'Ahri',
    kills: 5,
    deaths: 3,
    assists: 8,
    win: true,
    csDiff10: 6,
    csDiff15: 10,
    goldDiff10: 250,
    goldDiff15: 450,
    xpDiff10: 150,
    xpDiff15: 300,
    turretPlates: 2,
    controlWardsBought: 3,
    wardsPlaced: 14,
    wardsKilled: 5,
    visionScore: 28,
    vspm: 0.93,
    trinketSwapSec: 540,
    isolatedDeaths: 0,
    preObjectiveDeaths: 0,
    totalDeaths: 3,
    firstCoreItemName: 'Malignance',
    firstCoreSec: 720,
    goldHoardMinutes: 4,
    goldShare: 21,
    damageShare: 22,
    tankShare: 18,
    damagePerGoldRatio: 1.5,
    killParticipation: 65,
    valueDeaths: 1,
    costlyDeaths: 1,
    effectiveDamage: 12000,
    totalChampionDamage: 22000,
    effectiveDamageRatio: 55,
    damageDealtToObjectives: 12000,
    damageDealtToTurrets: 4500,
    timeCCingOthers: 24,
    damageSelfMitigated: 14000,
    teamfightSurvivalRate: 72,
    cspm: 7.17,
    gpm: 450,
    soloKills: 1,
    firstBloodInvolved: false,
    ...overrides,
  };
}

function makeMatch(overrides: Partial<AnalyzedMatch> = {}): AnalyzedMatch {
  const champs: Record<Role, string> = {
    TOP: 'Jax',
    JUG: 'LeeSin',
    MID: 'Ahri',
    ADC: 'Jinx',
    SUP: 'Thresh',
  };
  const players =
    overrides.players ??
    ROLE_ORDER.map((role) =>
      makePlayer(role, {
        championName: champs[role],
        vspm: role === 'SUP' ? 2.4 : 0.9,
      })
    );

  return {
    matchId: 'KR_TEST_001',
    queueId: 440,
    queueLabel: '자유랭크',
    gameCreation: Date.now(),
    gameDurationSec: 1800,
    gameVersion: '15.10.1',
    win: true,
    ourTeamId: 100,
    matchedRosterCount: 5,
    compTag: '한타 조합',
    earlySkirmishes: [],
    note: '',
    source: 'riot',
    players,
    enemies: ROLE_ORDER.map((role) => ({
      role,
      championName: 'Garen',
      kills: 2,
      deaths: 5,
      assists: 4,
      goldEarned: 11000,
      damageToChampions: 16000,
      visionScore: 20,
      vspm: 0.67,
      controlWardsBought: 2,
      cspm: 6.33,
      damageDealtToObjectives: 6000,
      damageDealtToTurrets: 2000,
      timeCCingOthers: 15,
      wardsKilled: 3,
    })),
    goldDiff15: 1400,
    goldTimeline: [
      { minute: 0, teamGoldDiff: 0 },
      { minute: 15, teamGoldDiff: 1400 },
      { minute: 25, teamGoldDiff: 5000 },
    ],
    objectiveWindows: [
      {
        objectiveType: 'DRAGON',
        timestampSec: 600,
        securedByUs: true,
        allyWardsPlaced60s: 1,
        allyWardsCleared60s: 0,
        enemyWardsPlaced60s: 2,
        allyNearCount: 4,
        enemyNearCount: 3,
      },
      {
        objectiveType: 'BARON_NASHOR',
        timestampSec: 1440,
        securedByUs: true,
        allyWardsPlaced60s: 2,
        allyWardsCleared60s: 1,
        enemyWardsPlaced60s: 1,
        allyNearCount: 5,
        enemyNearCount: 3,
      },
    ],
    deathEvents: [],
    throwPoint: null,
    ...overrides,
  };
}

describe('Analysis Principles: 2x2 Diagnostic Quadrant', () => {
  const makePillars = (passCount: number): SingleMatchFourPillarSummary =>
    ({ passCount }) as unknown as SingleMatchFourPillarSummary;

  const makeScorecard = (
    totalScore: number,
    grade: PlayerRoleScorecard['grade'],
    gradeCapped = false
  ): PlayerRoleScorecard =>
    ({
      totalScore,
      grade,
      gradeCapped,
    }) as unknown as PlayerRoleScorecard;

  it('classifies all 4 quadrants accurately', () => {
    expect(evaluateDiagnosticQuadrant(makePillars(3), makeScorecard(80, 'A')).id).toBe('perfect');
    expect(evaluateDiagnosticQuadrant(makePillars(2), makeScorecard(82, 'A')).id).toBe('ace_loss');
    expect(evaluateDiagnosticQuadrant(makePillars(4), makeScorecard(68, 'B')).id).toBe('bus_ride');
    expect(evaluateDiagnosticQuadrant(makePillars(1), makeScorecard(60, 'C')).id).toBe('collapse');
  });

  it('forces individualMet=false when Guardrail B-cap is triggered even with high raw score', () => {
    const res = evaluateDiagnosticQuadrant(makePillars(4), makeScorecard(82, 'B', true));
    expect(res.gradeCapped).toBe(true);
    expect(res.individualMet).toBe(false);
    expect(res.id).toBe('bus_ride');
  });
});

describe('Analysis Principles: Team 4 Win Pillars Summary', () => {
  it('handles empty match list gracefully', () => {
    const empty = computeTeamFourPillarSummary([]);
    expect(empty.matchCount).toBe(0);
    expect(empty.threePlusRate).toBe(0);
    expect(empty.avgObjNumAdv).toBeNull();
  });

  it('aggregates 4-pillar fulfillment and joining headcount advantage across matches', () => {
    const strongWin = makeMatch({ matchId: 'KR_WIN_1', win: true, goldDiff15: 1600 });
    const roughLoss = makeMatch({
      matchId: 'KR_LOSS_1',
      win: false,
      goldDiff15: -2200,
      players: ROLE_ORDER.map((role) =>
        makePlayer(role, {
          win: false,
          deaths: 7,
          totalDeaths: 7,
          preObjectiveDeaths: 2,
          costlyDeaths: 4,
          teamfightSurvivalRate: 35,
          effectiveDamageRatio: 38,
        })
      ),
      objectiveWindows: [
        {
          objectiveType: 'DRAGON',
          timestampSec: 600,
          securedByUs: false,
          allyWardsPlaced60s: 0,
          allyWardsCleared60s: 0,
          enemyWardsPlaced60s: 2,
          allyNearCount: 2,
          enemyNearCount: 4,
        },
      ],
    });

    const summary = computeTeamFourPillarSummary([strongWin, roughLoss]);
    expect(summary.matchCount).toBe(2);
    expect(summary.threePlusCount).toBe(1);
    expect(summary.threePlusRate).toBe(50);
    expect(summary.threePlusWinRate).toBe(100);
    expect(summary.underThreeWinRate).toBe(0);
    expect(summary.avgObjNumAdv).not.toBeNull();
  });
});

describe('Analysis Principles: 2-Layer Cumulative Role Mastery', () => {
  it('computes true multi-game averages without mixing different champion archetypes', () => {
    const topKey = FIXED_SQUAD_ROSTER[0].memberKey;

    const m1 = makeMatch({
      matchId: 'KR_ARCH_1',
      players: ROLE_ORDER.map((role) =>
        makePlayer(role, {
          championName: role === 'TOP' ? 'Jax' : 'Ahri',
          cspm: role === 'TOP' ? 8.0 : 7.0,
          goldDiff15: role === 'TOP' ? 800 : 100,
        })
      ),
    });

    const m2 = makeMatch({
      matchId: 'KR_ARCH_2',
      players: ROLE_ORDER.map((role) =>
        makePlayer(role, {
          championName: role === 'TOP' ? 'Ornn' : 'Ahri',
          cspm: role === 'TOP' ? 6.0 : 7.0,
          goldDiff15: role === 'TOP' ? -200 : 100,
        })
      ),
    });

    const mastery = computeMemberRoleMastery([m1, m2], topKey, 'TOP');
    expect(mastery).not.toBeNull();
    expect(mastery!.games).toBe(2);
    expect(mastery!.avgCoreScore).toBeGreaterThan(0);
    expect(mastery!.avgArchetypeScore).toBeGreaterThan(0);
    // Jax (bruiser/fighter) and Ornn (tank) must be tracked as distinct archetypes
    expect(mastery!.archetypeBreakdown?.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Analysis Principles: AI Coach Dossier Noise Filter', () => {
  it('includes 4 Win Pillars & 2x2 Quadrant data and excludes filtered noise metrics', () => {
    const m1 = makeMatch({ matchId: 'KR_DOSSIER_1', win: true });
    const m2 = makeMatch({ matchId: 'KR_DOSSIER_2', win: false, goldDiff15: -1500 });

    const dossier = buildTeamCoachingDossier([m1, m2], FIXED_SQUAD_ROSTER);

    expect(dossier).toContain('단일 평가 기준서 · 2축 KPI 실측 성적표');
    expect(dossier).toContain('팀 운영 KPI 5종');
    expect(dossier).toContain('70점 4사분면');
    expect(dossier).toContain('4대 기둥');
    expect(dossier).toContain('기둥:');
    expect(dossier).toContain('사분면');
    expect(dossier).toContain('합류');

    // Noise-filtered & distorted metrics must never appear as dossier criteria
    expect(dossier).not.toContain('귀환지연(1300G+)');
    expect(dossier).not.toContain('퍼블관여');
    expect(dossier).not.toContain('오브젝트 60초 전 시야');
    expect(dossier).not.toContain('제어와드');
    expect(dossier).not.toContain('방패 ');
  });
});
