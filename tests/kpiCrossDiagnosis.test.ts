import { describe, expect, it } from 'vitest';
import {
  classifyDualAxis70,
  computeKpiCrossDiagnosis,
  computeTeamKpiWinEvidence,
  evaluateMemberThreeLayerForMatches,
} from '../src/lib/kpiCrossDiagnosis.ts';
import { computeTeamAnalytics } from '../src/lib/analyticsEngine.ts';
import { computeMemberProfileDeepDive } from '../src/lib/memberProfileAnalytics.ts';
import { FIXED_SQUAD_ROSTER } from '../server/config/roster.ts';
import type {
  AnalyzedMatch,
  PlayerMatchMetrics,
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
    kills: 6,
    deaths: 2,
    assists: 8,
    win: true,
    csDiff10: 5,
    csDiff15: 12,
    goldDiff10: 300,
    goldDiff15: 550,
    xpDiff10: 150,
    xpDiff15: 320,
    turretPlates: 1,
    controlWardsBought: 2,
    wardsPlaced: 14,
    wardsKilled: 5,
    visionScore: 36,
    vspm: role === 'JUG' || role === 'SUP' ? 2.2 : 1.15,
    trinketSwapSec: 540,
    isolatedDeaths: 0,
    preObjectiveDeaths: 0,
    totalDeaths: 2,
    firstCoreItemName: 'Malignance',
    firstCoreSec: 720,
    goldHoardMinutes: 3,
    goldShare: 20,
    damageShare: 22,
    tankShare: 18,
    damagePerGoldRatio: 1.35,
    killParticipation: 68,
    valueDeaths: 1,
    costlyDeaths: 0,
    effectiveDamage: 14000,
    totalChampionDamage: 24000,
    effectiveDamageRatio: 58,
    damageDealtToObjectives: 12000,
    damageDealtToTurrets: 5000,
    timeCCingOthers: 22,
    damageSelfMitigated: 14000,
    teamfightSurvivalRate: 76,
    cspm: role === 'SUP' ? 1.1 : role === 'JUG' ? 6.2 : 7.4,
    gpm: 440,
    soloKills: 1,
    firstBloodInvolved: false,
    ...overrides,
  };
}

function makeMatch(overrides: Partial<AnalyzedMatch> = {}): AnalyzedMatch {
  const players =
    overrides.players ?? ROLE_ORDER.map((role) => makePlayer(role));

  return {
    matchId: 'KR_KPI_001',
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
    missedOpportunities: [],
    note: '',
    source: 'riot',
    players,
    goldDiff15: 1800,
    goldTimeline: [
      { minute: 0, teamGoldDiff: 0 },
      { minute: 15, teamGoldDiff: 1800 },
      { minute: 25, teamGoldDiff: 5200 },
    ],
    objectiveWindows: [
      {
        objectiveType: 'DRAGON',
        timestampSec: 600,
        securedByUs: true,
        allyWardsPlaced60s: 2,
        allyWardsCleared60s: 1,
        enemyWardsPlaced60s: 1,
        allyNearCount: 4,
        enemyNearCount: 3,
        afterTurretsTaken: 1,
        aftermathRating: 'snowball',
      },
      {
        objectiveType: 'BARON_NASHOR',
        timestampSec: 1440,
        securedByUs: true,
        allyWardsPlaced60s: 3,
        allyWardsCleared60s: 2,
        enemyWardsPlaced60s: 1,
        allyNearCount: 5,
        enemyNearCount: 2,
        afterTurretsTaken: 2,
        aftermathRating: 'snowball',
      },
    ],
    deathEvents: [],
    throwPoint: null,
    ...overrides,
  };
}

describe('KPI Cross-Diagnosis Engine', () => {
  it('handles empty match list gracefully with missing status', () => {
    const report = computeKpiCrossDiagnosis([], FIXED_SQUAD_ROSTER);
    expect(report.matchCount).toBe(0);
    expect(report.individualKpis).toHaveLength(5);
    expect(report.teamKpis).toHaveLength(5);
    expect(report.individualKpis.every((k) => k.status === 'missing')).toBe(true);
    expect(report.teamKpis.every((k) => k.status === 'missing')).toBe(true);
    expect(report.topActions).toHaveLength(0);
    expect(report.individualTopActions).toHaveLength(0);
  });

  it('classifies ideal_sync when both individual and team KPIs meet baseline', () => {
    const m1 = makeMatch({ matchId: 'KR_SYNC_1', gameCreation: 1000 });
    const m2 = makeMatch({ matchId: 'KR_SYNC_2', gameCreation: 2000 });

    const report = computeKpiCrossDiagnosis([m1, m2], FIXED_SQUAD_ROSTER);

    expect(report.matchCount).toBe(2);
    expect(report.individualSummary.pass).toBe(5);
    expect(report.teamSummary.pass).toBe(5);
    expect(report.individualKpis.every((k) => typeof k.baselinePct === 'number' && k.baselinePct >= 100)).toBe(true);
    expect(report.teamKpis.every((k) => typeof k.baselinePct === 'number' && k.baselinePct >= 100)).toBe(true);
    expect(report.crossDiagnosis.patternId).toBe('ideal_sync');
    expect(report.competencies).toHaveLength(5);
    expect(report.topActions).toHaveLength(3);
    expect(report.dataGapSuggestions.length).toBeGreaterThanOrEqual(1);
    expect(report.dataGapSuggestions.length).toBeLessThanOrEqual(2);
  });

  it('detects ind_high_team_low gap when individual KPIs pass but team KPIs collapse', () => {
    const teamCollapseMatch = makeMatch({
      matchId: 'KR_GAP_IND_HIGH',
      win: false,
      goldDiff15: 900,
      players: ROLE_ORDER.map((role) =>
        makePlayer(role, {
          win: false,
          turretPlates: 0,
          controlWardsBought: 0,
          vspm: role === 'JUG' || role === 'SUP' ? 2.1 : 1.05,
          goldDiff15: 350,
          csDiff15: 8,
          cspm: role === 'SUP' ? 1.0 : 7.3,
          isolatedDeaths: 0,
          damagePerGoldRatio: 1.25,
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
          allyNearCount: 1,
          enemyNearCount: 4,
        },
        {
          objectiveType: 'BARON_NASHOR',
          timestampSec: 1400,
          securedByUs: false,
          allyWardsPlaced60s: 0,
          allyWardsCleared60s: 0,
          enemyWardsPlaced60s: 3,
          allyNearCount: 2,
          enemyNearCount: 5,
        },
      ],
      missedOpportunities: [
        {
          id: 'miss_1',
          timestampSec: 900,
          type: 'POST_FIGHT_OBJ_MISS',
          typeLabel: '교전 후 오브젝트 미전환',
          targetLabel: '드래곤',
          situationEvidence: '교전 승 후 귀환',
          recommendedVoiceCall: '용 직행',
          severity: 'high',
        },
        {
          id: 'miss_2',
          timestampSec: 1200,
          type: 'POST_KILL_TURRET_WASTE',
          typeLabel: '킬 후 포탑 미철거',
          targetLabel: '미드 1차',
          situationEvidence: '킬 후 추격',
          recommendedVoiceCall: '포탑 철거',
          severity: 'high',
        },
      ],
      throwPoint: {
        minute: 22,
        peakLeadGold: 3200,
        dropGold: 3800,
        summary: '무리한 바론 트라이 패배',
      },
    });

    const report = computeKpiCrossDiagnosis(
      [teamCollapseMatch],
      FIXED_SQUAD_ROSTER
    );

    expect(report.crossDiagnosis.patternId).toBe('ind_high_team_low');
    expect(report.individualSummary.scorePct).toBeGreaterThan(
      report.teamSummary.scorePct
    );
    expect(report.crossDiagnosis.detailParagraphs[0]).toContain('개인플레이 경향');
    expect(report.topActions[0].situation.length).toBeGreaterThan(5);
    expect(report.topActions[0].problem.length).toBeGreaterThan(5);
    expect(report.topActions[0].action.length).toBeGreaterThan(5);
  });

  it('detects team_high_ind_low for a member who falls behind individually while team wins', () => {
    const midMember = FIXED_SQUAD_ROSTER[2];
    const busRideMatch = makeMatch({
      matchId: 'KR_GAP_TEAM_HIGH',
      win: true,
      players: ROLE_ORDER.map((role) =>
        role === 'MID'
          ? makePlayer('MID', {
              memberKey: midMember.memberKey,
              goldDiff15: -750,
              csDiff15: -22,
              cspm: 5.1,
              isolatedDeaths: 3,
              damagePerGoldRatio: 0.72,
              vspm: 0.55,
            })
          : makePlayer(role)
      ),
    });

    const report = computeKpiCrossDiagnosis([busRideMatch], FIXED_SQUAD_ROSTER, {
      targetScope: midMember.memberKey,
      horizon: 'single',
      selectedMatchId: 'KR_GAP_TEAM_HIGH',
    });

    expect(report.targetScope).toBe(midMember.memberKey);
    expect(report.targetRole).toBe('MID');
    expect(report.crossDiagnosis.patternId).toBe('team_high_ind_low');
    expect(report.teamSummary.scorePct).toBeGreaterThan(
      report.individualSummary.scorePct
    );
    expect(report.individualTopActions).toHaveLength(3);
    expect(
      report.individualTopActions.every((a) => a.kpiId.startsWith('ind_'))
    ).toBe(true);
    expect(
      report.individualTopActions.every((a) => !a.problem.includes('팀 운영'))
    ).toBe(true);
  });

  it('supports horizon slicing and flexible baseline rules for SUP role', () => {
    const supMember = FIXED_SQUAD_ROSTER[4];
    const matches = Array.from({ length: 7 }, (_, i) =>
      makeMatch({
        matchId: `KR_SUP_${i + 1}`,
        gameCreation: (i + 1) * 10000,
      })
    );

    const recent5 = computeKpiCrossDiagnosis(matches, FIXED_SQUAD_ROSTER, {
      targetScope: supMember.memberKey,
      horizon: 'recent5',
    });

    expect(recent5.matchCount).toBe(5);
    expect(recent5.targetRole).toBe('SUP');
    const cspmRow = recent5.individualKpis.find((r) => r.id === 'ind_cspm');
    expect(cspmRow?.status).toBe('pass');
    expect(cspmRow?.baselineDisplay).toContain('서포터 면제');

    const single = computeKpiCrossDiagnosis(matches, FIXED_SQUAD_ROSTER, {
      targetScope: 'TEAM',
      horizon: 'single',
      selectedMatchId: 'KR_SUP_3',
    });
    expect(single.matchCount).toBe(1);
    expect(single.selectedMatchId).toBe('KR_SUP_3');
  });

  it('computes 3-layer individual total KPI (40+30+30) and enforces Guardrail cap at B when >=2 core metrics fail', () => {
    const midMember = FIXED_SQUAD_ROSTER[2];
    const guardrailMatch = makeMatch({
      matchId: 'KR_GUARDRAIL_01',
      win: true,
      players: ROLE_ORDER.map((role) =>
        role === 'MID'
          ? makePlayer('MID', {
              memberKey: midMember.memberKey,
              championName: 'Ahri',
              goldDiff15: -900,
              csDiff15: -25,
              cspm: 4.5,
              isolatedDeaths: 3,
              vspm: 0.45,
              damagePerGoldRatio: 1.5,
              effectiveDamageRatio: 72,
              killParticipation: 78,
            })
          : makePlayer(role)
      ),
    });

    const report = computeKpiCrossDiagnosis([guardrailMatch], FIXED_SQUAD_ROSTER, {
      targetScope: midMember.memberKey,
    });

    expect(report.individualThreeLayer).not.toBeNull();
    const three = report.individualThreeLayer!;
    expect(three.commonScore).toBeLessThanOrEqual(40);
    expect(three.roleScore).toBeLessThanOrEqual(30);
    expect(three.archetypeScore).toBeLessThanOrEqual(30);
    expect(three.totalScore).toBeLessThanOrEqual(100);
    expect(three.gradeCapped).toBe(true);
    expect(['B', 'C', 'D']).toContain(three.grade);
  });

  it('detects solo_play pattern when 3-layer individual KPI is high but personal team contribution KPI is low', () => {
    const topMember = FIXED_SQUAD_ROSTER[0];
    const soloPlayMatch = makeMatch({
      matchId: 'KR_SOLO_PLAY_01',
      win: false,
      players: ROLE_ORDER.map((role) =>
        role === 'TOP'
          ? makePlayer('TOP', {
              memberKey: topMember.memberKey,
              championName: 'Garen',
              win: false,
              goldDiff15: 1100,
              csDiff15: 22,
              cspm: 8.4,
              isolatedDeaths: 0,
              vspm: 1.25,
              costlyDeaths: 0,
              turretPlates: 3,
              soloKills: 2,
              damagePerGoldRatio: 1.35,
              effectiveDamageRatio: 65,
              // Low personal team contribution across all 5 non-overlapping metrics
              preObjectiveDeaths: 3,
              killParticipation: 18,
              controlWardsBought: 0,
              wardsKilled: 0,
              damageDealtToObjectives: 800,
              damageDealtToTurrets: 500,
              teamfightSurvivalRate: 22,
            })
          : makePlayer(role, { win: false })
      ),
    });

    const report = computeKpiCrossDiagnosis([soloPlayMatch], FIXED_SQUAD_ROSTER, {
      targetScope: topMember.memberKey,
    });

    expect(report.individualThreeLayer).not.toBeNull();
    expect(report.personalTeamContribution).not.toBeNull();
    expect(report.dualAxisVerdict).not.toBeNull();
    expect(report.individualThreeLayer!.totalScore).toBeGreaterThanOrEqual(70);
    expect(report.personalTeamContribution!.totalScore).toBeLessThan(65);
    expect(report.dualAxisVerdict!.patternId).toBe('solo_play');
    expect(report.personalDualTopActions).toHaveLength(3);
    expect(report.personalDualTopActions[0].competencyLabel).toContain(
      '팀 기여'
    );
  });

  it('computes DB met-vs-miss win-rate evidence for team KPIs and reflects Throw/missed-conversion penalties in baselinePct', () => {
    const winMatch = makeMatch({ matchId: 'KR_EV_WIN', win: true });
    const lossMatch = makeMatch({
      matchId: 'KR_EV_LOSS',
      win: false,
      goldDiff15: -1200,
      players: ROLE_ORDER.map((role) =>
        makePlayer(role, {
          win: false,
          turretPlates: 0,
          damageDealtToTurrets: 1800,
          controlWardsBought: 0,
          vspm: 0.4,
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
          allyNearCount: 1,
          enemyNearCount: 4,
        },
      ],
      throwPoint: {
        minute: 24,
        peakLeadGold: 3000,
        dropGold: 3500,
        summary: '바론 교전 패배',
      },
    });

    const report = computeKpiCrossDiagnosis(
      [winMatch, lossMatch],
      FIXED_SQUAD_ROSTER
    );
    expect(report.teamScore100.totalScore).toBeGreaterThanOrEqual(0);
    expect(report.teamScore100.totalScore).toBeLessThanOrEqual(100);
    // Throw 50% (1/2 games) must fail team_lead_closing and keep baselinePct <= 75%
    const leadRow = report.teamKpis.find((r) => r.id === 'team_lead_closing');
    expect(leadRow?.status).toBe('fail');
    expect(leadRow?.baselinePct).toBeLessThanOrEqual(75);

    const evidence = computeTeamKpiWinEvidence([winMatch, lossMatch]);
    expect(evidence).toHaveLength(5);
    const earlyPlates = evidence.find((e) => e.kpiId === 'team_early_plates');
    expect(earlyPlates?.metWinRate).toBe(100);
    expect(earlyPlates?.missWinRate).toBe(0);
    expect(earlyPlates?.winRateGap).toBe(100);
  });

  it('filters individual KPI strictly by selected roleFilter and prevents SUP games from dragging down mixed-role CS/CSD', () => {
    const flexMember = FIXED_SQUAD_ROSTER[2]; // normally MID
    // 2 older SUP games + 2 newer MID games for flexMember
    const makeFlexMatch = (
      matchId: string,
      gameCreation: number,
      playedRole: Role,
      overrides: Partial<PlayerMatchMetrics>
    ) =>
      makeMatch({
        matchId,
        gameCreation,
        players: ROLE_ORDER.map((r) => {
          if (r === playedRole) {
            return makePlayer(playedRole, {
              memberKey: flexMember.memberKey,
              displayName: flexMember.displayName,
              ...overrides,
            });
          }
          // Avoid duplicate memberKey when flexMember plays off-role
          const p = makePlayer(r);
          if (p.memberKey === flexMember.memberKey) {
            return { ...p, memberKey: null, isSquadMember: false, displayName: 'Random' };
          }
          return p;
        }),
      });

    const matches: AnalyzedMatch[] = [
      makeFlexMatch('KR_FLEX_SUP_1', 1000, 'SUP', {
        championName: 'Thresh',
        cspm: 1.0,
        csDiff15: -18,
        goldDiff15: 250,
        vspm: 2.3,
        wardsPlaced: 22,
        costlyDeaths: 0,
      }),
      makeFlexMatch('KR_FLEX_MID_1', 2000, 'MID', {
        championName: 'Ahri',
        cspm: 7.6,
        csDiff15: 14,
        goldDiff15: 600,
        vspm: 1.2,
        damagePerGoldRatio: 1.3,
        effectiveDamageRatio: 60,
      }),
      makeFlexMatch('KR_FLEX_MID_2', 3000, 'MID', {
        championName: 'Orianna',
        cspm: 7.8,
        csDiff15: 16,
        goldDiff15: 700,
        vspm: 1.15,
        damagePerGoldRatio: 1.25,
        effectiveDamageRatio: 58,
      }),
    ];

    // ALL mode: lists both MID (2) and SUP (1), excludes SUP from CS/min & CSD@15 averages
    const allReport = computeKpiCrossDiagnosis(matches, FIXED_SQUAD_ROSTER, {
      targetScope: flexMember.memberKey,
      roleFilter: 'ALL',
    });
    expect(allReport.matchCount).toBe(3);
    expect(allReport.roleFilter).toBe('ALL');
    expect(allReport.availableRoles.map((r) => [r.role, r.games])).toEqual([
      ['MID', 2],
      ['SUP', 1],
    ]);
    const allCspm = allReport.individualKpis.find((k) => k.id === 'ind_cspm');
    expect(allCspm?.status).toBe('pass');
    expect(allCspm?.actualDisplay).toContain('7.7'); // Not dragged down to ~5.5 by SUP 1.0 CS/m

    // MID filter: 2 matches only, MID Layer 2 metrics
    const midReport = computeKpiCrossDiagnosis(matches, FIXED_SQUAD_ROSTER, {
      targetScope: flexMember.memberKey,
      roleFilter: 'MID',
    });
    expect(midReport.matchCount).toBe(2);
    expect(midReport.targetRole).toBe('MID');
    expect(midReport.roleFilter).toBe('MID');
    expect(midReport.individualThreeLayer?.roleMetrics.map((m) => m.id)).toEqual([
      'role_mid_dpg',
      'role_mid_effdmg',
    ]);

    // SUP filter: 1 match only, SUP CS exemption + SUP Layer 2 metrics
    const supReport = computeKpiCrossDiagnosis(matches, FIXED_SQUAD_ROSTER, {
      targetScope: flexMember.memberKey,
      roleFilter: 'SUP',
    });
    expect(supReport.matchCount).toBe(1);
    expect(supReport.targetRole).toBe('SUP');
    expect(supReport.roleFilter).toBe('SUP');
    const supCspm = supReport.individualKpis.find((k) => k.id === 'ind_cspm');
    expect(supCspm?.status).toBe('pass');
    expect(supCspm?.baselineDisplay).toContain('서포터 면제');
    expect(supReport.individualThreeLayer?.roleMetrics.map((m) => m.id)).toEqual([
      'role_sup_costly',
      'role_sup_wards',
    ]);
  });

  it('computes separate win/loss displays for TOP role_top_pressure, avoids turret damage double-counting, and keeps ind_gd_csd_15 baselinePct consistent with fail status', () => {
    const topMember = FIXED_SQUAD_ROSTER[0];
    const winMatch = makeMatch({
      matchId: 'KR_TOP_WIN',
      win: true,
      players: ROLE_ORDER.map((role) =>
        role === 'TOP'
          ? makePlayer('TOP', {
              memberKey: topMember.memberKey,
              win: true,
              damageDealtToObjectives: 10000,
              damageDealtToTurrets: 9000,
              soloKills: 2,
              goldDiff15: 150,
              csDiff15: -15,
            })
          : makePlayer(role, { win: true })
      ),
    });
    const lossMatch = makeMatch({
      matchId: 'KR_TOP_LOSS',
      win: false,
      players: ROLE_ORDER.map((role) =>
        role === 'TOP'
          ? makePlayer('TOP', {
              memberKey: topMember.memberKey,
              win: false,
              damageDealtToObjectives: 2000,
              damageDealtToTurrets: 0,
              soloKills: 0,
              goldDiff15: 150,
              csDiff15: -15,
            })
          : makePlayer(role, { win: false })
      ),
    });

    const report = computeKpiCrossDiagnosis([winMatch, lossMatch], FIXED_SQUAD_ROSTER, {
      targetScope: topMember.memberKey,
    });

    // Bug #1 regression check: winAvgDisplay and lossAvgDisplay must differ
    const topPressure = report.individualThreeLayer?.roleMetrics.find(
      (m) => m.id === 'role_top_pressure'
    );
    expect(topPressure?.winAvgDisplay).toBe('포탑 9.0k · 솔킬 2.0');
    expect(topPressure?.lossAvgDisplay).toBe('포탑 0 · 솔킬 0.0');

    // Objective/turret double-counting regression check: avg of 10k & 2k = 6.0k (NOT 10.5k)
    const objConv = report.personalTeamContribution?.rows.find(
      (r) => r.id === 'contrib_obj_turret_conv'
    );
    expect(objConv?.actualDisplay).toBe('6.0k');

    // Bug #5 regression check: +150G / -15CS is fail and baselinePct must NOT exceed 85%
    const gdCsd = report.individualKpis.find((k) => k.id === 'ind_gd_csd_15');
    expect(gdCsd?.status).toBe('fail');
    expect(gdCsd?.baselinePct).toBeLessThanOrEqual(85);
  });

  it('enforces strict 70-point 4-quadrant cutoff without hidden gap override, filters non-ahead non-throw losses from lead_closing evidence, and keeps memberProfileAnalytics in sync with 3-Layer S~D grading', () => {
    // Strict 70-pt 4-quadrant regression: (86, 71) must be ideal_sync even though gap = 15 >= 12
    expect(classifyDualAxis70(86, 71)).toBe('ideal_sync');
    expect(classifyDualAxis70(70, 70)).toBe('ideal_sync');
    expect(classifyDualAxis70(75, 69)).toBe('solo_play');
    expect(classifyDualAxis70(69, 75)).toBe('over_sacrifice');
    expect(classifyDualAxis70(69, 69)).toBe('both_low');

    // Non-ahead, non-throw loss must be excluded (null) from team_lead_closing evidence
    const aheadWin = makeMatch({ matchId: 'KR_LC_1', win: true, goldDiff15: 1200, throwPoint: null });
    const behindCleanLoss = makeMatch({
      matchId: 'KR_LC_2',
      win: false,
      goldDiff15: -1500,
      throwPoint: null,
    });
    const ev = computeTeamKpiWinEvidence([aheadWin, behindCleanLoss]);
    const leadClosingEv = ev.find((e) => e.kpiId === 'team_lead_closing');
    expect(leadClosingEv?.metSample).toBe(1);
    expect(leadClosingEv?.missSample).toBe(0);

    // memberProfileAnalytics parity with evaluateMemberThreeLayerForMatches (5-tier S~D only)
    const topKey = FIXED_SQUAD_ROSTER[0].memberKey;
    const summary = computeTeamAnalytics([aheadWin, behindCleanLoss], FIXED_SQUAD_ROSTER);
    const deepDive = computeMemberProfileDeepDive(
      topKey,
      [aheadWin, behindCleanLoss],
      summary,
      FIXED_SQUAD_ROSTER
    );
    const canonicalThreeLayer = evaluateMemberThreeLayerForMatches(
      [aheadWin, behindCleanLoss],
      topKey
    );
    expect(deepDive).not.toBeNull();
    expect(canonicalThreeLayer).not.toBeNull();
    expect(deepDive!.avgRoleScore).toBe(canonicalThreeLayer!.totalScore);
    expect(deepDive!.overallGrade).toBe(canonicalThreeLayer!.grade);
    expect(['S', 'A', 'B', 'C', 'D']).toContain(deepDive!.overallGrade);
  });
});


