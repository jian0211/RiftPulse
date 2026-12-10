import { ROLE_LABELS, ROLES } from '../../types/analytics.ts';
import type {
  AnalyzedMatch,
  PlayerAggregate,
  QuickWinRecommendation,
  Role,
  RosterMember,
  TeamAggregateSummary,
  ZoneCluster,
} from '../../types/analytics.ts';
import {
  DIFFICULTY_LABELS,
  formatSigned,
  makeMemberKey,
  OBJECTIVE_LABELS,
  ROLE_CW_TARGETS,
} from './formatters.ts';
import { computeWinLossCommonAnalysis } from './winLossAnalysis.ts';

function createEmptyPlayerAggregate(member: RosterMember): PlayerAggregate {
  return {
    memberKey: member.memberKey,
    displayName: member.displayName || member.gameName,
    gameName: member.gameName,
    tagLine: member.tagLine,
    roleCounts: { TOP: 0, JUG: 0, MID: 0, ADC: 0, SUP: 0 },
    primaryRole: null,
    roleSummary: '출전 기록 없음',
    expectedControlWards: 2.5,
    games: 0,
    wins: 0,
    winRate: 0,
    avgKda: 0,
    avgKills: 0,
    avgDeaths: 0,
    avgAssists: 0,
    avgCsDiff10: 0,
    avgCsDiff15: 0,
    avgGoldDiff10: 0,
    avgGoldDiff15: 0,
    avgXpDiff10: 0,
    avgXpDiff15: 0,
    avgTurretPlates: 0,
    avgControlWards: 0,
    avgVspm: 0,
    avgWardsCleared: 0,
    avgTrinketSwapSec: null,
    avgIsolatedDeaths: 0,
    isolatedDeathRate: 0,
    avgPreObjectiveDeaths: 0,
    avgFirstCoreSec: null,
    avgGoldHoardMinutes: 0,
    avgGoldShare: 0,
    avgDamageShare: 0,
    avgTankShare: 0,
    avgDamagePerGold: 0,
    avgKp: 0,
    avgValueDeaths: 0,
    valueDeathRate: 0,
    avgCostlyDeaths: 0,
    avgEffectiveDamageRatio: 0,
    avgObjectiveDamage: 0,
    avgTurretDamage: 0,
    avgCcSeconds: 0,
    avgDamageMitigated: 0,
    avgTeamfightSurvivalRate: 0,
    avgCspm: 0,
    avgGpm: 0,
    avgSoloKills: 0,
    firstBloodRate: 0,
    champions: [],
    matchHistory: [],
  };
}

export function computeTeamAnalytics(
  matches: AnalyzedMatch[],
  roster: RosterMember[]
): TeamAggregateSummary {
  const sorted = [...matches].sort((a, b) => b.gameCreation - a.gameCreation);
  const totalMatches = sorted.length;

  const memberOrder = roster.map((r) => r.memberKey);
  const memberAggregates: Record<string, PlayerAggregate> = {};
  const memberByLowerKey = new Map<string, string>();
  const memberDisplayByKey = new Map<string, string>();

  roster.forEach((member) => {
    memberAggregates[member.memberKey] = createEmptyPlayerAggregate(member);
    memberByLowerKey.set(member.memberKey.toLowerCase(), member.memberKey);
    memberByLowerKey.set(
      makeMemberKey(member.gameName, member.tagLine).toLowerCase(),
      member.memberKey
    );
    memberDisplayByKey.set(member.memberKey, member.displayName || member.gameName);
  });

  const resolveMemberKey = (
    memberKey: string | null | undefined,
    gameName?: string,
    tagLine?: string
  ): string | null => {
    if (memberKey && memberAggregates[memberKey]) return memberKey;
    if (memberKey) {
      const found = memberByLowerKey.get(memberKey.toLowerCase());
      if (found) return found;
    }
    if (gameName && tagLine) {
      const found = memberByLowerKey.get(
        makeMemberKey(gameName, tagLine).toLowerCase()
      );
      if (found) return found;
    }
    return null;
  };

  if (totalMatches === 0) {
    const emptySkirmishRates: Record<string, number> = {};
    memberOrder.forEach((k) => {
      emptySkirmishRates[k] = 0;
    });
    return {
      totalMatches: 0,
      wins: 0,
      winRate: 0,
      avgDurationSec: 0,
      avgGoldDiff15: 0,
      avgControlWardsPerGame: 0,
      objectiveVisionScoreRate: 0,
      avgAllyWardsBeforeObj: 0,
      avgAllyClearsBeforeObj: 0,
      objectiveSecureRate: 0,
      avgObjNumAdv: null,
      avgTeamfightSurvivalRate: 0,
      avgPreObjectiveDeathsPerGame: 0,
      objectiveBreakdown: (
        ['VOID_GRUB', 'DRAGON', 'RIFT_HERALD', 'BARON_NASHOR'] as const
      ).map((t) => ({
        objectiveType: t,
        label: OBJECTIVE_LABELS[t],
        total: 0,
        secured: 0,
        avgWards60s: 0,
        avgClears60s: 0,
        avgNumAdv: null,
        numAdvRate: null,
      })),
      earlySkirmishTotal: 0,
      earlySkirmishWinRate: 0,
      avgSkirmishAllyJoiners: 0,
      memberSkirmishJoinRates: emptySkirmishRates,
      leadAt15Count: 0,
      leadAt15Wins: 0,
      leadConversionRate: 0,
      throwMatchesCount: 0,
      compSynergies: [],
      duoSynergies: [],
      vulnerableZones: [],
      memberOrder,
      memberAggregates,
      quickWins: [],
      winLossAnalysis: {
        winCount: 0,
        lossCount: 0,
        winCommonPatterns: [],
        lossCommonPatterns: [],
        metricComparisons: [],
      },
    };
  }

  let wins = 0;
  let durationSum = 0;
  let goldDiff15Sum = 0;
  let totalTeamControlWards = 0;
  let totalTeamPreObjDeaths = 0;
  let totalTeamTfSurvivalSum = 0;
  let totalTeamTfSurvivalMatches = 0;

  // Objective tracking (including numerical advantage — Pillar 2)
  const objStats = {
    VOID_GRUB: { total: 0, secured: 0, wards: 0, clears: 0, numAdvSum: 0, numAdvCount: 0, numAdvWins: 0 },
    DRAGON: { total: 0, secured: 0, wards: 0, clears: 0, numAdvSum: 0, numAdvCount: 0, numAdvWins: 0 },
    RIFT_HERALD: { total: 0, secured: 0, wards: 0, clears: 0, numAdvSum: 0, numAdvCount: 0, numAdvWins: 0 },
    BARON_NASHOR: { total: 0, secured: 0, wards: 0, clears: 0, numAdvSum: 0, numAdvCount: 0, numAdvWins: 0 },
  };
  let objWindowsTotal = 0;
  let objWindowsPrepared = 0;
  let objWardsSum = 0;
  let objClearsSum = 0;
  let objSecuredSum = 0;
  let objNumAdvSum = 0;
  let objNumAdvCount = 0;

  // Early skirmish tracking (per-member eligibility & participation)
  let earlySkirmishTotal = 0;
  let earlySkirmishWins = 0;
  let earlySkirmishAllySum = 0;
  const memberSkirmishJoined: Record<string, number> = {};
  const memberSkirmishEligible: Record<string, number> = {};
  memberOrder.forEach((k) => {
    memberSkirmishJoined[k] = 0;
    memberSkirmishEligible[k] = 0;
  });

  // Lead conversion & Throw tracking
  let leadAt15Count = 0;
  let leadAt15Wins = 0;
  let throwMatchesCount = 0;

  // Comp & Duo synergies
  const compMap = new Map<string, { games: number; wins: number }>();
  const duoMap = new Map<
    string,
    { members: [string, string]; games: number; wins: number; kpSum: number }
  >();

  // Death zone clusters
  const zoneMap = new Map<
    string,
    {
      count: number;
      isolatedCount: number;
      preObjectiveCount: number;
      victimCounts: Map<string, number>;
      minuteSum: number;
    }
  >();

  // Per-member accumulators
  const pAcc: Record<
    string,
    {
      games: number;
      wins: number;
      roleCounts: Record<Role, number>;
      cwTargetSum: number;
      kills: number;
      deaths: number;
      assists: number;
      csDiff10: number;
      csDiff15: number;
      goldDiff10: number;
      goldDiff15: number;
      xpDiff10: number;
      xpDiff15: number;
      turretPlates: number;
      controlWards: number;
      vspm: number;
      wardsCleared: number;
      trinketSwapSum: number;
      trinketSwapCount: number;
      isolatedDeaths: number;
      preObjectiveDeaths: number;
      totalDeaths: number;
      firstCoreSum: number;
      firstCoreCount: number;
      goldHoardMin: number;
      goldShare: number;
      damageShare: number;
      tankShare: number;
      damagePerGold: number;
      kp: number;
      valueDeaths: number;
      costlyDeaths: number;
      effectiveDmgRatioSum: number;
      objDmgSum: number;
      turretDmgSum: number;
      ccSecSum: number;
      mitigatedSum: number;
      tfSurvivalSum: number;
      cspmSum: number;
      gpmSum: number;
      soloKillsSum: number;
      firstBloodCount: number;
      champMap: Map<
        string,
        { games: number; wins: number; k: number; d: number; a: number }
      >;
      history: PlayerAggregate['matchHistory'];
    }
  > = {};

  memberOrder.forEach((key) => {
    pAcc[key] = {
      games: 0,
      wins: 0,
      roleCounts: { TOP: 0, JUG: 0, MID: 0, ADC: 0, SUP: 0 },
      cwTargetSum: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      csDiff10: 0,
      csDiff15: 0,
      goldDiff10: 0,
      goldDiff15: 0,
      xpDiff10: 0,
      xpDiff15: 0,
      turretPlates: 0,
      controlWards: 0,
      vspm: 0,
      wardsCleared: 0,
      trinketSwapSum: 0,
      trinketSwapCount: 0,
      isolatedDeaths: 0,
      preObjectiveDeaths: 0,
      totalDeaths: 0,
      firstCoreSum: 0,
      firstCoreCount: 0,
      goldHoardMin: 0,
      goldShare: 0,
      damageShare: 0,
      tankShare: 0,
      damagePerGold: 0,
      kp: 0,
      valueDeaths: 0,
      costlyDeaths: 0,
      effectiveDmgRatioSum: 0,
      objDmgSum: 0,
      turretDmgSum: 0,
      ccSecSum: 0,
      mitigatedSum: 0,
      tfSurvivalSum: 0,
      cspmSum: 0,
      gpmSum: 0,
      soloKillsSum: 0,
      firstBloodCount: 0,
      champMap: new Map(),
      history: [],
    };
  });

  sorted.forEach((m, idx) => {
    if (m.win) wins += 1;
    durationSum += m.gameDurationSec;
    goldDiff15Sum += m.goldDiff15;

    if (m.goldDiff15 >= 500) {
      leadAt15Count += 1;
      if (m.win) leadAt15Wins += 1;
    }
    if (m.throwPoint) {
      throwMatchesCount += 1;
    }

    const compEntry = compMap.get(m.compTag) || { games: 0, wins: 0 };
    compEntry.games += 1;
    if (m.win) compEntry.wins += 1;
    compMap.set(m.compTag, compEntry);

    // Objective windows
    m.objectiveWindows.forEach((ow) => {
      objWindowsTotal += 1;
      objWardsSum += ow.allyWardsPlaced60s;
      objClearsSum += ow.allyWardsCleared60s;
      if (ow.securedByUs) objSecuredSum += 1;
      if (
        ow.allyWardsPlaced60s >= 2 ||
        (ow.allyWardsPlaced60s >= 1 && ow.allyWardsCleared60s >= 1)
      ) {
        objWindowsPrepared += 1;
      }
      const hasCounts =
        typeof ow.allyNearCount === 'number' && typeof ow.enemyNearCount === 'number';
      const diff = hasCounts ? (ow.allyNearCount || 0) - (ow.enemyNearCount || 0) : null;
      if (diff !== null) {
        objNumAdvSum += diff;
        objNumAdvCount += 1;
      }
      const bucket = objStats[ow.objectiveType];
      if (bucket) {
        bucket.total += 1;
        if (ow.securedByUs) bucket.secured += 1;
        bucket.wards += ow.allyWardsPlaced60s;
        bucket.clears += ow.allyWardsCleared60s;
        if (diff !== null) {
          bucket.numAdvSum += diff;
          bucket.numAdvCount += 1;
          if (diff >= 0) bucket.numAdvWins += 1;
        }
      }
    });

    // Team-level Pillar 3 & Pillar 4 per-match stats
    totalTeamPreObjDeaths += m.players.reduce((s, p) => s + (p.preObjectiveDeaths || 0), 0);
    const matchSurvVals = m.players
      .map((p) => p.teamfightSurvivalRate)
      .filter((v): v is number => typeof v === 'number');
    if (matchSurvVals.length > 0) {
      totalTeamTfSurvivalSum +=
        matchSurvVals.reduce((s, v) => s + v, 0) / matchSurvVals.length;
      totalTeamTfSurvivalMatches += 1;
    }

    // Identify which squad members played in this match
    const activeMembersInMatch: Array<{ key: string; kp: number }> = [];
    const roleToMemberInMatch = new Map<Role, string>();

    let matchCw = 0;
    const matchLabel = `#${totalMatches - idx}`;

    m.players.forEach((p) => {
      matchCw += p.controlWardsBought;
      const mKey = resolveMemberKey(p.memberKey, p.gameName, p.tagLine);
      if (!mKey || !pAcc[mKey]) return;

      roleToMemberInMatch.set(p.role, mKey);
      activeMembersInMatch.push({ key: mKey, kp: p.killParticipation });

      const acc = pAcc[mKey];
      acc.games += 1;
      if (p.win) acc.wins += 1;
      acc.roleCounts[p.role] = (acc.roleCounts[p.role] || 0) + 1;
      acc.cwTargetSum += ROLE_CW_TARGETS[p.role] || 2.5;
      acc.kills += p.kills;
      acc.deaths += p.deaths;
      acc.assists += p.assists;
      acc.csDiff10 += p.csDiff10;
      acc.csDiff15 += p.csDiff15;
      acc.goldDiff10 += p.goldDiff10;
      acc.goldDiff15 += p.goldDiff15;
      acc.xpDiff10 += p.xpDiff10;
      acc.xpDiff15 += p.xpDiff15;
      acc.turretPlates += p.turretPlates;
      acc.controlWards += p.controlWardsBought;
      acc.vspm += p.vspm;
      acc.wardsCleared += p.wardsKilled;
      if (p.trinketSwapSec !== null) {
        acc.trinketSwapSum += p.trinketSwapSec;
        acc.trinketSwapCount += 1;
      }
      acc.isolatedDeaths += p.isolatedDeaths;
      acc.preObjectiveDeaths += p.preObjectiveDeaths;
      acc.totalDeaths += p.totalDeaths;
      if (p.firstCoreSec !== null) {
        acc.firstCoreSum += p.firstCoreSec;
        acc.firstCoreCount += 1;
      }
      acc.goldHoardMin += p.goldHoardMinutes;
      acc.goldShare += p.goldShare;
      acc.damageShare += p.damageShare;
      acc.tankShare += p.tankShare;
      acc.damagePerGold += p.damagePerGoldRatio;
      acc.kp += p.killParticipation;

      const nonFatalDeaths = Math.max(
        0,
        p.deaths - Math.max(p.isolatedDeaths, p.preObjectiveDeaths)
      );
      const valDeaths =
        typeof p.valueDeaths === 'number'
          ? p.valueDeaths
          : Math.min(
              p.deaths,
              Math.round(
                nonFatalDeaths * (p.win ? 0.68 : 0.35) +
                  (p.tankShare >= 26 && p.killParticipation >= 60 ? 0.5 : 0)
              )
            );
      const costDeaths =
        typeof p.costlyDeaths === 'number'
          ? p.costlyDeaths
          : Math.min(
              Math.max(0, p.deaths - valDeaths),
              Math.max(p.isolatedDeaths, p.preObjectiveDeaths)
            );
      const effDmgRatio =
        typeof p.effectiveDamageRatio === 'number'
          ? p.effectiveDamageRatio
          : Math.min(
              86,
              Math.max(
                32,
                Math.round(
                  34 +
                    p.killParticipation * 0.4 +
                    (p.damagePerGoldRatio - 0.9) * 14 +
                    (p.win ? 5 : -3)
                )
              )
            );
      acc.valueDeaths += valDeaths;
      acc.costlyDeaths += costDeaths;
      acc.effectiveDmgRatioSum += effDmgRatio;
      acc.objDmgSum += typeof p.damageDealtToObjectives === 'number' ? p.damageDealtToObjectives : 0;
      acc.turretDmgSum += typeof p.damageDealtToTurrets === 'number' ? p.damageDealtToTurrets : 0;
      acc.ccSecSum += typeof p.timeCCingOthers === 'number' ? p.timeCCingOthers : 0;
      acc.mitigatedSum += typeof p.damageSelfMitigated === 'number' ? p.damageSelfMitigated : 0;
      acc.tfSurvivalSum +=
        typeof p.teamfightSurvivalRate === 'number'
          ? p.teamfightSurvivalRate
          : Math.max(20, Math.min(92, Math.round(78 - p.deaths * 7 + (p.win ? 6 : -4))));
      acc.cspmSum += typeof p.cspm === 'number' ? p.cspm : 0;
      acc.gpmSum += typeof p.gpm === 'number' ? p.gpm : 0;
      acc.soloKillsSum += typeof p.soloKills === 'number' ? p.soloKills : 0;
      if (p.firstBloodInvolved) acc.firstBloodCount += 1;

      const c = acc.champMap.get(p.championName) || {
        games: 0,
        wins: 0,
        k: 0,
        d: 0,
        a: 0,
      };
      c.games += 1;
      if (p.win) c.wins += 1;
      c.k += p.kills;
      c.d += p.deaths;
      c.a += p.assists;
      acc.champMap.set(p.championName, c);

      acc.history.push({
        matchId: m.matchId,
        label: matchLabel,
        role: p.role,
        championName: p.championName,
        win: p.win,
        csDiff15: p.csDiff15,
        goldDiff15: p.goldDiff15,
        controlWards: p.controlWardsBought,
        isolatedDeaths: p.isolatedDeaths,
        goldHoardMinutes: p.goldHoardMinutes,
        damagePerGoldRatio: p.damagePerGoldRatio,
      });
    });

    totalTeamControlWards += matchCw;

    // Duo synergies among our squad members who played together in this match
    for (let i = 0; i < activeMembersInMatch.length; i++) {
      for (let j = i + 1; j < activeMembersInMatch.length; j++) {
        const a = activeMembersInMatch[i];
        const b = activeMembersInMatch[j];
        const ordered: [string, string] =
          memberOrder.indexOf(a.key) <= memberOrder.indexOf(b.key)
            ? [a.key, b.key]
            : [b.key, a.key];
        const pairKey = `${ordered[0]}|${ordered[1]}`;
        const existing = duoMap.get(pairKey) || {
          members: ordered,
          games: 0,
          wins: 0,
          kpSum: 0,
        };
        existing.games += 1;
        if (m.win) existing.wins += 1;
        existing.kpSum += (a.kp + b.kp) / 2;
        duoMap.set(pairKey, existing);
      }
    }

    // Early skirmishes (track per-member participation in matches they played)
    m.earlySkirmishes.forEach((sk) => {
      earlySkirmishTotal += 1;
      if (sk.wonSkirmish) earlySkirmishWins += 1;
      earlySkirmishAllySum += sk.allyParticipants;

      activeMembersInMatch.forEach((am) => {
        memberSkirmishEligible[am.key] = (memberSkirmishEligible[am.key] || 0) + 1;
      });

      const joinedKeys = new Set<string>();
      (sk.allyMemberKeys || []).forEach((mk) => {
        const resolved = resolveMemberKey(mk);
        if (resolved) joinedKeys.add(resolved);
      });
      if (joinedKeys.size === 0) {
        sk.allyRoles.forEach((r) => {
          const mk = roleToMemberInMatch.get(r);
          if (mk) joinedKeys.add(mk);
        });
      }
      joinedKeys.forEach((mk) => {
        memberSkirmishJoined[mk] = (memberSkirmishJoined[mk] || 0) + 1;
      });
    });

    // Death events
    m.deathEvents.forEach((de) => {
      const z = zoneMap.get(de.zoneLabel) || {
        count: 0,
        isolatedCount: 0,
        preObjectiveCount: 0,
        victimCounts: new Map<string, number>(),
        minuteSum: 0,
      };
      z.count += 1;
      if (de.isIsolated) z.isolatedCount += 1;
      if (de.nearObjective) z.preObjectiveCount += 1;
      const resolvedKey = resolveMemberKey(de.victimMemberKey);
      const victimDisplay =
        (resolvedKey && memberDisplayByKey.get(resolvedKey)) || de.victimName;
      z.victimCounts.set(
        victimDisplay,
        (z.victimCounts.get(victimDisplay) || 0) + 1
      );
      z.minuteSum += de.timestampSec / 60;
      zoneMap.set(de.zoneLabel, z);
    });
  });

  // Finalize per-member aggregates
  memberOrder.forEach((key) => {
    const acc = pAcc[key];
    const target = memberAggregates[key];
    if (!acc || acc.games === 0) return;

    const g = acc.games;
    target.games = g;
    target.wins = acc.wins;
    target.winRate = Math.round((acc.wins / g) * 100);
    target.roleCounts = acc.roleCounts;

    const playedRoles = ROLES.filter((r) => acc.roleCounts[r] > 0).sort(
      (a, b) => acc.roleCounts[b] - acc.roleCounts[a]
    );
    target.primaryRole = playedRoles[0] || null;
    target.roleSummary =
      playedRoles.length > 0
        ? playedRoles
            .map((r) => `${ROLE_LABELS[r]} ${acc.roleCounts[r]}`)
            .join(' · ')
        : '출전 기록 없음';
    target.expectedControlWards = Number((acc.cwTargetSum / g).toFixed(1));

    target.avgKills = Number((acc.kills / g).toFixed(1));
    target.avgDeaths = Number((acc.deaths / g).toFixed(1));
    target.avgAssists = Number((acc.assists / g).toFixed(1));
    target.avgKda = Number(
      ((acc.kills + acc.assists) / Math.max(1, acc.deaths)).toFixed(2)
    );
    target.avgCsDiff10 = Number((acc.csDiff10 / g).toFixed(1));
    target.avgCsDiff15 = Number((acc.csDiff15 / g).toFixed(1));
    target.avgGoldDiff10 = Math.round(acc.goldDiff10 / g);
    target.avgGoldDiff15 = Math.round(acc.goldDiff15 / g);
    target.avgXpDiff10 = Math.round(acc.xpDiff10 / g);
    target.avgXpDiff15 = Math.round(acc.xpDiff15 / g);
    target.avgTurretPlates = Number((acc.turretPlates / g).toFixed(1));
    target.avgControlWards = Number((acc.controlWards / g).toFixed(1));
    target.avgVspm = Number((acc.vspm / g).toFixed(2));
    target.avgWardsCleared = Number((acc.wardsCleared / g).toFixed(1));
    target.avgTrinketSwapSec =
      acc.trinketSwapCount > 0
        ? Math.round(acc.trinketSwapSum / acc.trinketSwapCount)
        : null;
    target.avgIsolatedDeaths = Number((acc.isolatedDeaths / g).toFixed(1));
    target.isolatedDeathRate =
      acc.totalDeaths > 0
        ? Math.round((acc.isolatedDeaths / acc.totalDeaths) * 100)
        : 0;
    target.avgPreObjectiveDeaths = Number(
      (acc.preObjectiveDeaths / g).toFixed(1)
    );
    target.avgFirstCoreSec =
      acc.firstCoreCount > 0
        ? Math.round(acc.firstCoreSum / acc.firstCoreCount)
        : null;
    target.avgGoldHoardMinutes = Number((acc.goldHoardMin / g).toFixed(1));
    target.avgGoldShare = Number((acc.goldShare / g).toFixed(1));
    target.avgDamageShare = Number((acc.damageShare / g).toFixed(1));
    target.avgTankShare = Number((acc.tankShare / g).toFixed(1));
    target.avgDamagePerGold = Number((acc.damagePerGold / g).toFixed(2));
    target.avgKp = Math.round(acc.kp / g);
    target.avgValueDeaths = Number((acc.valueDeaths / g).toFixed(1));
    target.valueDeathRate =
      acc.totalDeaths > 0
        ? Math.min(100, Math.round((acc.valueDeaths / acc.totalDeaths) * 100))
        : 0;
    target.avgCostlyDeaths = Number((acc.costlyDeaths / g).toFixed(1));
    target.avgEffectiveDamageRatio = Math.round(acc.effectiveDmgRatioSum / g);
    target.avgObjectiveDamage = Math.round(acc.objDmgSum / g);
    target.avgTurretDamage = Math.round(acc.turretDmgSum / g);
    target.avgCcSeconds = Math.round(acc.ccSecSum / g);
    target.avgDamageMitigated = Math.round(acc.mitigatedSum / g);
    target.avgTeamfightSurvivalRate = Math.round(acc.tfSurvivalSum / g);
    target.avgCspm = Number((acc.cspmSum / g).toFixed(1));
    target.avgGpm = Math.round(acc.gpmSum / g);
    target.avgSoloKills = Number((acc.soloKillsSum / g).toFixed(1));
    target.firstBloodRate = Math.round((acc.firstBloodCount / g) * 100);

    target.champions = Array.from(acc.champMap.entries())
      .map(([championName, c]) => ({
        championName,
        games: c.games,
        wins: c.wins,
        winRate: Math.round((c.wins / c.games) * 100),
        kda: Number(((c.k + c.a) / Math.max(1, c.d)).toFixed(2)),
      }))
      .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

    target.matchHistory = [...acc.history].reverse();
  });

  // Vulnerable zones sorted
  const vulnerableZones: ZoneCluster[] = Array.from(zoneMap.entries())
    .map(([zoneLabel, z]) => {
      let topVictim = '-';
      let maxV = 0;
      z.victimCounts.forEach((cnt, name) => {
        if (cnt > maxV) {
          maxV = cnt;
          topVictim = name;
        }
      });
      return {
        zoneLabel,
        count: z.count,
        isolatedCount: z.isolatedCount,
        preObjectiveCount: z.preObjectiveCount,
        topVictim,
        avgMinute: Number((z.minuteSum / z.count).toFixed(1)),
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Top actual squad duo synergies
  const duoSynergies = Array.from(duoMap.values())
    .filter((d) => d.games >= 2)
    .map((d) => {
      const n1 = memberDisplayByKey.get(d.members[0]) || d.members[0];
      const n2 = memberDisplayByKey.get(d.members[1]) || d.members[1];
      return {
        pairLabel: `${n1} · ${n2}`,
        members: d.members,
        games: d.games,
        wins: d.wins,
        winRate: Math.round((d.wins / d.games) * 100),
        avgCombinedKp: Math.round(d.kpSum / d.games),
      };
    })
    .sort((a, b) => b.winRate - a.winRate || b.games - a.games)
    .slice(0, 6);

  const compSynergies = Array.from(compMap.entries())
    .map(([compTag, c]) => ({
      compTag,
      games: c.games,
      wins: c.wins,
      winRate: Math.round((c.wins / c.games) * 100),
    }))
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

  const memberSkirmishJoinRates: Record<string, number> = {};
  memberOrder.forEach((k) => {
    const elig = memberSkirmishEligible[k] || 0;
    memberSkirmishJoinRates[k] =
      elig > 0 ? Math.round(((memberSkirmishJoined[k] || 0) / elig) * 100) : 0;
  });

  const objectiveVisionScoreRate =
    objWindowsTotal > 0
      ? Math.round((objWindowsPrepared / objWindowsTotal) * 100)
      : 0;
  const avgAllyWardsBeforeObj =
    objWindowsTotal > 0
      ? Number((objWardsSum / objWindowsTotal).toFixed(1))
      : 0;
  const avgAllyClearsBeforeObj =
    objWindowsTotal > 0
      ? Number((objClearsSum / objWindowsTotal).toFixed(1))
      : 0;
  const objectiveSecureRate =
    objWindowsTotal > 0
      ? Math.round((objSecuredSum / objWindowsTotal) * 100)
      : 0;

  const leadConversionRate =
    leadAt15Count > 0 ? Math.round((leadAt15Wins / leadAt15Count) * 100) : 0;

  const avgObjNumAdv =
    objNumAdvCount > 0 ? Number((objNumAdvSum / objNumAdvCount).toFixed(2)) : null;
  const avgTeamfightSurvivalRate =
    totalTeamTfSurvivalMatches > 0
      ? Math.round(totalTeamTfSurvivalSum / totalTeamTfSurvivalMatches)
      : 50;
  const avgPreObjectiveDeathsPerGame = Number(
    (totalTeamPreObjDeaths / totalMatches).toFixed(1)
  );

  const quickWins = generateQuickWinRecommendations({
    memberOrder,
    memberAggregates,
    avgObjNumAdv,
    objectiveSecureRate,
    avgTeamfightSurvivalRate,
    avgPreObjectiveDeathsPerGame,
    earlySkirmishWinRate:
      earlySkirmishTotal > 0
        ? Math.round((earlySkirmishWins / earlySkirmishTotal) * 100)
        : 0,
    avgSkirmishAllyJoiners:
      earlySkirmishTotal > 0
        ? Number((earlySkirmishAllySum / earlySkirmishTotal).toFixed(1))
        : 0,
    leadAt15Count,
    leadConversionRate,
    throwMatchesCount,
    vulnerableZones,
  });

  return {
    totalMatches,
    wins,
    winRate: Math.round((wins / totalMatches) * 100),
    avgDurationSec: Math.round(durationSum / totalMatches),
    avgGoldDiff15: Math.round(goldDiff15Sum / totalMatches),
    avgControlWardsPerGame: Number(
      (totalTeamControlWards / totalMatches).toFixed(1)
    ),
    objectiveVisionScoreRate,
    avgAllyWardsBeforeObj,
    avgAllyClearsBeforeObj,
    objectiveSecureRate,
    avgObjNumAdv,
    avgTeamfightSurvivalRate,
    avgPreObjectiveDeathsPerGame,
    objectiveBreakdown: (
      ['VOID_GRUB', 'DRAGON', 'RIFT_HERALD', 'BARON_NASHOR'] as const
    ).map((t) => {
      const b = objStats[t];
      return {
        objectiveType: t,
        label: OBJECTIVE_LABELS[t],
        total: b.total,
        secured: b.secured,
        avgWards60s: b.total > 0 ? Number((b.wards / b.total).toFixed(1)) : 0,
        avgClears60s: b.total > 0 ? Number((b.clears / b.total).toFixed(1)) : 0,
        avgNumAdv:
          b.numAdvCount > 0 ? Number((b.numAdvSum / b.numAdvCount).toFixed(2)) : null,
        numAdvRate:
          b.numAdvCount > 0 ? Math.round((b.numAdvWins / b.numAdvCount) * 100) : null,
      };
    }),
    earlySkirmishTotal,
    earlySkirmishWinRate:
      earlySkirmishTotal > 0
        ? Math.round((earlySkirmishWins / earlySkirmishTotal) * 100)
        : 0,
    avgSkirmishAllyJoiners:
      earlySkirmishTotal > 0
        ? Number((earlySkirmishAllySum / earlySkirmishTotal).toFixed(1))
        : 0,
    memberSkirmishJoinRates,
    leadAt15Count,
    leadAt15Wins,
    leadConversionRate,
    throwMatchesCount,
    compSynergies,
    duoSynergies,
    vulnerableZones,
    memberOrder,
    memberAggregates,
    quickWins,
    winLossAnalysis: computeWinLossCommonAnalysis(matches),
  };
}

function generateQuickWinRecommendations(ctx: {
  memberOrder: string[];
  memberAggregates: Record<string, PlayerAggregate>;
  avgObjNumAdv: number | null;
  objectiveSecureRate: number;
  avgTeamfightSurvivalRate: number;
  avgPreObjectiveDeathsPerGame: number;
  earlySkirmishWinRate: number;
  avgSkirmishAllyJoiners: number;
  leadAt15Count: number;
  leadConversionRate: number;
  throwMatchesCount: number;
  vulnerableZones: ZoneCluster[];
}): QuickWinRecommendation[] {
  const recs: QuickWinRecommendation[] = [];

  const pushRec = (
    item: Omit<QuickWinRecommendation, 'difficultyLabel' | 'priorityScore'>
  ) => {
    const easeBonus =
      item.difficulty === 'easy' ? 100 : item.difficulty === 'medium' ? 50 : 0;
    recs.push({
      ...item,
      difficultyLabel: DIFFICULTY_LABELS[item.difficulty],
      priorityScore: easeBonus + item.impactScore,
    });
  };

  // 1. Pillar 2: Objective Numerical Advantage (EASY — replaces excluded 60s ward count)
  if (
    (ctx.avgObjNumAdv !== null && ctx.avgObjNumAdv < 0.2) ||
    ctx.objectiveSecureRate < 55
  ) {
    const numAdvStr =
      ctx.avgObjNumAdv !== null
        ? `${ctx.avgObjNumAdv >= 0 ? '+' : ''}${ctx.avgObjNumAdv.toFixed(2)}명`
        : '집계 중';
    pushRec({
      key: 'obj_num_adv',
      metricKey: 'early_skirmish_join',
      metricLabel: '② 오브젝트 합류 인원 우세',
      difficulty: 'easy',
      targetScope: 'TEAM',
      targetName: '팀 전체',
      title: '오브젝트 40~60초 전 웨이브 선푸시 후 수적 우세 선합류',
      currentValue: `평균 합류 인원차 ${numAdvStr} (확보 ${ctx.objectiveSecureRate}%)`,
      goalValue: '합류 인원차 ≥ +0.3명 · 확보율 55%+',
      howToExecute:
        '용·유충 생성 50초 전에 미드·사이드 웨이브를 먼저 밀고, 3~4명이 상대보다 먼저 강가에 모여 수적 우세 조건에서만 싸움을 여세요.',
      impactScore: 48,
    });
  }

  // 2. Pillar 3: Team Pre-Objective Deaths Suppression (EASY)
  if (ctx.avgPreObjectiveDeathsPerGame > 4) {
    pushRec({
      key: 'team_pre_obj_risk',
      metricKey: 'fatal_deaths',
      metricLabel: '③ 오브젝트 직전 데스 억제',
      difficulty: 'easy',
      targetScope: 'TEAM',
      targetName: '팀 전체',
      title: '오브젝트 1분 전 단독 시야 체크·사이드 전진 금지',
      currentValue: `경기당 직전 데스 ${ctx.avgPreObjectiveDeathsPerGame}회`,
      goalValue: '경기당 팀 합산 ≤ 4회',
      howToExecute:
        '오브젝트 60초 카운트다운이 시작되면 아무도 혼자 어두운 구역에 들어가지 않고 본대와 동선을 묶어 5:5 구도를 유지하세요.',
      impactScore: 46,
    });
  }

  // 3. Pillar 4: Teamfight Survival & Closing (MEDIUM — replaces excluded gold hoarding)
  if (ctx.avgTeamfightSurvivalRate < 60) {
    pushRec({
      key: 'team_tf_survival',
      metricKey: 'gold_efficiency_kp',
      metricLabel: '④ 한타 생존율 · 마무리 전환',
      difficulty: 'medium',
      targetScope: 'TEAM',
      targetName: '팀 전체',
      title: '한타 생존율 60%+ 유지 및 승리 직후 포탑·바론 전환',
      currentValue: `팀 평균 한타 생존율 ${ctx.avgTeamfightSurvivalRate}%`,
      goalValue: '팀 한타 생존율 ≥ 60%',
      howToExecute:
        '무리한 선진입·잔존 추격을 줄여 교전 생존 인원을 남기고, 한타 승리 직후 귀환 대신 가장 가까운 포탑·오브젝트를 즉시 타격하세요.',
      impactScore: Math.min(46, Math.round((62 - ctx.avgTeamfightSurvivalRate) * 2)),
    });
  }

  // 4. Individual Pre-Objective Fatal Deaths & Isolated Deaths (MEDIUM)
  let worstFatalKey: string | null = null;
  let worstFatalScore = 0;
  for (const key of ctx.memberOrder) {
    const p = ctx.memberAggregates[key];
    if (!p || p.games === 0) continue;
    const score = p.avgPreObjectiveDeaths * 2 + p.avgIsolatedDeaths;
    if (score > worstFatalScore) {
      worstFatalScore = score;
      worstFatalKey = key;
    }
  }
  if (worstFatalKey && worstFatalScore >= 1.8) {
    const p = ctx.memberAggregates[worstFatalKey];
    pushRec({
      key: `fatal_${worstFatalKey}`,
      metricKey: 'fatal_deaths',
      metricLabel: '고립사 · 오브젝트 직전 데스',
      difficulty: 'medium',
      targetScope: worstFatalKey,
      targetName: p.displayName,
      title: `${p.displayName}님 오브젝트 45초 전 사이드 단독 푸시 자제`,
      currentValue: `고립사 ${p.avgIsolatedDeaths}회 / 오브젝트 직전 ${p.avgPreObjectiveDeaths}회`,
      goalValue: '오브젝트 직전 데스 0.3회 이하',
      howToExecute:
        '용·바론 45초 전에는 아군 2명 이상이 시야에 없는 강가/사이드 라인을 넘지 않고 본대와 합류 라인을 맞춥니다.',
      impactScore: Math.min(46, Math.round(worstFatalScore * 12)),
    });
  }

  // 5. Vulnerable Death Zone (MEDIUM)
  const topZone = ctx.vulnerableZones[0];
  if (topZone && topZone.count >= 4) {
    pushRec({
      key: 'zone_cluster',
      metricKey: 'death_heatmap',
      metricLabel: '데스 히트맵 · 취약 구역',
      difficulty: 'medium',
      targetScope: 'TEAM',
      targetName: `팀 전체 (최다 피격: ${topZone.topVictim})`,
      title: `'${topZone.zoneLabel}' 구간 페이스체크 금지 룰 적용`,
      currentValue: `누적 ${topZone.count}데스 (고립사 ${topZone.isolatedCount}회)`,
      goalValue: '해당 구역 시야 확인 전 진입 0회',
      howToExecute: `가장 많은 데스가 반복된 ${topZone.zoneLabel}(평균 ${topZone.avgMinute}분대) 진입 전에는 반드시 망원/스킬 체크 또는 2인 동행을 원칙으로 하세요.`,
      impactScore: Math.min(44, topZone.count * 4),
    });
  }

  // 6. 15m Laning Gap (MEDIUM)
  let worstLaneKey: string | null = null;
  let worstLaneGold = 0;
  for (const key of ctx.memberOrder) {
    const p = ctx.memberAggregates[key];
    if (!p || p.games === 0) continue;
    if (p.avgGoldDiff15 < worstLaneGold) {
      worstLaneGold = p.avgGoldDiff15;
      worstLaneKey = key;
    }
  }
  if (worstLaneKey && worstLaneGold <= -350) {
    const p = ctx.memberAggregates[worstLaneKey];
    pushRec({
      key: `lane_${worstLaneKey}`,
      metricKey: 'lane_diff_15',
      metricLabel: '10·15분 라인전 격차',
      difficulty: 'medium',
      targetScope: worstLaneKey,
      targetName: p.displayName,
      title: `${p.displayName}님 초반 10분 CS 수급 및 방패 방어 집중`,
      currentValue: `15분 골드 ${formatSigned(p.avgGoldDiff15)}G / CS ${formatSigned(p.avgCsDiff15, 1)}`,
      goalValue: '15분 골드 격차 -150G 이내',
      howToExecute:
        '초반 1~6레벨 무리한 딜교환보다 안정적인 막타와 웨이브 받아먹기에 집중하고, 귀환 전 라인이 타워에 박히지 않도록 정글 커버를 요청하세요.',
      impactScore: Math.min(45, Math.round(Math.abs(worstLaneGold) / 20)),
    });
  }

  // 7. Lead Conversion / Throw Point (HARD)
  if (
    ctx.leadAt15Count >= 2 &&
    (ctx.leadConversionRate < 75 || ctx.throwMatchesCount >= 2)
  ) {
    pushRec({
      key: 'throw_prevention',
      metricKey: 'lead_conversion_throw',
      metricLabel: '굳히기 · 역전패 분기점',
      difficulty: 'hard',
      targetScope: 'TEAM',
      targetName: '팀 전체',
      title: '15분 리드 시 2차 타워·바론 시야 압박으로 안전 굳히기',
      currentValue: `15분 리드 승률 ${ctx.leadConversionRate}% (역전 분기 ${ctx.throwMatchesCount}회)`,
      goalValue: '리드 시 승리 전환율 85% 이상',
      howToExecute:
        '골드 우위 상태에서 4:5 억지 이니시나 시야 없는 바론 트라이를 멈추고, 1-3-1 사이드 압박 후 턴을 맞춰 오브젝트를 교환하세요.',
      impactScore: 44,
    });
  }

  // 8. Early Skirmish Join (HARD)
  if (ctx.earlySkirmishWinRate < 55 && ctx.avgSkirmishAllyJoiners < 2.6) {
    pushRec({
      key: 'early_skirmish',
      metricKey: 'early_skirmish_join',
      metricLabel: '15분 전 소규모 교전 합류',
      difficulty: 'hard',
      targetScope: 'TEAM',
      targetName: '팀 전체',
      title: '초반 강가·유충 교전 전 라인 주도권 콜 후 3인 합류',
      currentValue: `교전 승률 ${ctx.earlySkirmishWinRate}% (평균 ${ctx.avgSkirmishAllyJoiners}명 합류)`,
      goalValue: '교전 평균 2.8명 이상 합류',
      howToExecute:
        '바위게·유충 싸움을 열기 15초 전 미드·탑의 웨이브 상태를 먼저 확인해 선푸시 타이밍에만 교전을 여세요.',
      impactScore: 38,
    });
  }

  // 9. Gold Efficiency & KP% (MEDIUM)
  let worstEffKey: string | null = null;
  let worstEffVal = 1.0;
  for (const key of ctx.memberOrder) {
    const p = ctx.memberAggregates[key];
    if (!p || p.games === 0 || p.primaryRole === 'SUP') continue;
    if (p.avgDamagePerGold < worstEffVal) {
      worstEffVal = p.avgDamagePerGold;
      worstEffKey = key;
    }
  }
  if (worstEffKey && worstEffVal < 0.92) {
    const p = ctx.memberAggregates[worstEffKey];
    pushRec({
      key: `eff_${worstEffKey}`,
      metricKey: 'gold_efficiency_kp',
      metricLabel: '골드 대비 딜 효율 · KP%',
      difficulty: 'medium',
      targetScope: worstEffKey,
      targetName: p.displayName,
      title: `${p.displayName}님 한타 선진입 타이밍 개선 및 교전 합류 확대`,
      currentValue: `골드 대비 딜 효율 ${p.avgDamagePerGold}x (KP ${p.avgKp}%)`,
      goalValue: '딜 효율 1.05x 이상 · KP 60% 이상',
      howToExecute:
        '성장을 잘 먹은 판일수록 사이드 정리 후 오브젝트 한타에 먼저 도착해 스킬 쿨타임을 두 번 이상 돌릴 수 있는 포지션을 잡으세요.',
      impactScore: 34,
    });
  }

  return recs.sort((a, b) => b.priorityScore - a.priorityScore);
}

