import { ROLE_LABELS, ROLES } from '../types/analytics.ts';
import type {
  AnalyzedMatch,
  DifficultyLevel,
  LatestMatchLaneRow,
  LatestMatchPlayerCoaching,
  LatestMatchReport,
  MatchDiagnosis,
  MatchDriverFactor,
  MemberCoachingPoint,
  MemberCoreMetricCard,
  MemberGrowthProfile,
  MemberRadarAxis,
  MemberRecentMatchLog,
  MemberWinLossCompareRow,
  PlayerAggregate,
  QueueFilter,
  QuickWinRecommendation,
  Role,
  RosterMember,
  TeamAggregateSummary,
  TeamCoachingBriefing,
  TeamCoachingHorizon,
  TeamCoachingPoint,
  TeamGameStateCoaching,
  TeamLaneAsymmetryAnalysis,
  TeamMatchSnapshot,
  TeamPhaseCoachingItem,
  TeamVoiceCallPromise,
  WinLossCommonAnalysis,
  WinLossMetricCompareRow,
  WinLossPatternItem,
  ZoneCluster,
} from '../types/analytics.ts';

export const OBJECTIVE_LABELS: Record<
  'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR',
  string
> = {
  VOID_GRUB: '공허 유충',
  DRAGON: '드래곤',
  RIFT_HERALD: '협곡의 전령',
  BARON_NASHOR: '내셔 남작',
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  easy: '1단계 · 바로 실행',
  medium: '2단계 · 습관 교정',
  hard: '3단계 · 팀 운영',
};

const ROLE_CW_TARGETS: Record<Role, number> = {
  TOP: 2.0,
  JUG: 3.5,
  MID: 2.5,
  ADC: 1.5,
  SUP: 5.0,
};

export function makeMemberKey(gameName: string, tagLine: string): string {
  return `${gameName.trim()}#${tagLine.trim().replace(/^#/, '')}`;
}

export function formatSecToMinSec(sec: number | null): string {
  if (sec === null || Number.isNaN(sec)) return '-';
  const rounded = Math.max(0, Math.round(sec));
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatSigned(val: number, decimals = 0): string {
  const fixed = val.toFixed(decimals);
  return val > 0 ? `+${fixed}` : fixed;
}

export function filterMatchesByQueue(
  matches: AnalyzedMatch[],
  filter: QueueFilter
): AnalyzedMatch[] {
  if (filter === 'flex') {
    return matches.filter((m) => m.queueId === 440);
  }
  if (filter === 'five_stack') {
    return matches.filter((m) => m.queueId === 440 && m.matchedRosterCount >= 5);
  }
  return matches;
}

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
      objectiveBreakdown: (
        ['VOID_GRUB', 'DRAGON', 'RIFT_HERALD', 'BARON_NASHOR'] as const
      ).map((t) => ({
        objectiveType: t,
        label: OBJECTIVE_LABELS[t],
        total: 0,
        secured: 0,
        avgWards60s: 0,
        avgClears60s: 0,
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

  // Objective vision tracking
  const objStats = {
    VOID_GRUB: { total: 0, secured: 0, wards: 0, clears: 0 },
    DRAGON: { total: 0, secured: 0, wards: 0, clears: 0 },
    RIFT_HERALD: { total: 0, secured: 0, wards: 0, clears: 0 },
    BARON_NASHOR: { total: 0, secured: 0, wards: 0, clears: 0 },
  };
  let objWindowsTotal = 0;
  let objWindowsPrepared = 0;
  let objWardsSum = 0;
  let objClearsSum = 0;
  let objSecuredSum = 0;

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
      const bucket = objStats[ow.objectiveType];
      if (bucket) {
        bucket.total += 1;
        if (ow.securedByUs) bucket.secured += 1;
        bucket.wards += ow.allyWardsPlaced60s;
        bucket.clears += ow.allyWardsCleared60s;
      }
    });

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

  const quickWins = generateQuickWinRecommendations({
    memberOrder,
    memberAggregates,
    objectiveVisionScoreRate,
    avgAllyWardsBeforeObj,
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
  objectiveVisionScoreRate: number;
  avgAllyWardsBeforeObj: number;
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

  // 1. Control Ward Habit (EASY — immediate next game fix!)
  let worstCwKey: string | null = null;
  let worstCwGap = 0;
  for (const key of ctx.memberOrder) {
    const p = ctx.memberAggregates[key];
    if (!p || p.games === 0) continue;
    const gap = p.expectedControlWards - p.avgControlWards;
    if (gap > worstCwGap) {
      worstCwGap = gap;
      worstCwKey = key;
    }
  }
  if (worstCwKey && worstCwGap >= 0.7) {
    const p = ctx.memberAggregates[worstCwKey];
    pushRec({
      key: `cw_${worstCwKey}`,
      metricKey: 'vision_habits',
      metricLabel: '제어와드 · 시야 습관',
      difficulty: 'easy',
      targetScope: worstCwKey,
      targetName: p.displayName,
      title: `${p.displayName}님 귀환 시 제어와드 1개 고정 구매`,
      currentValue: `경기당 ${p.avgControlWards}개`,
      goalValue: `경기당 ${p.expectedControlWards.toFixed(1)}개 이상`,
      howToExecute:
        '첫 코어 전후 75골드가 남는 귀환마다 제어와드를 습관적으로 1개씩 구매해 강가 부시나 정글 입구에 설치하세요.',
      impactScore: Math.min(45, Math.round(worstCwGap * 16)),
    });
  }

  // 2. Objective 60s Pre-Vision (EASY)
  if (ctx.objectiveVisionScoreRate < 65) {
    pushRec({
      key: 'obj_vision_60s',
      metricKey: 'objective_vision_60s',
      metricLabel: '오브젝트 60초 전 시야',
      difficulty: 'easy',
      targetScope: 'TEAM',
      targetName: '팀 전체',
      title: '용·유충 60초 전 강가 와드 2개 선점 콜',
      currentValue: `선점률 ${ctx.objectiveVisionScoreRate}% (평균 ${ctx.avgAllyWardsBeforeObj}개)`,
      goalValue: '선점률 75% 이상 (오브젝트당 2.5개)',
      howToExecute:
        '오브젝트 생성 1분 10초 전 정글·서폿이 함께 귀환해 와드를 채우고, 생성 45초 전 강가 진입로 2곳에 와드를 먼저 박아둡니다.',
      impactScore: Math.min(
        48,
        Math.round((75 - ctx.objectiveVisionScoreRate) * 0.9)
      ),
    });
  }

  // 3. Gold Hoarding / Delayed Recall (EASY)
  let worstHoardKey: string | null = null;
  let worstHoardVal = 0;
  for (const key of ctx.memberOrder) {
    const p = ctx.memberAggregates[key];
    if (!p || p.games === 0) continue;
    if (p.avgGoldHoardMinutes > worstHoardVal) {
      worstHoardVal = p.avgGoldHoardMinutes;
      worstHoardKey = key;
    }
  }
  if (worstHoardKey && worstHoardVal >= 2.5) {
    const p = ctx.memberAggregates[worstHoardKey];
    pushRec({
      key: `hoard_${worstHoardKey}`,
      metricKey: 'core_and_gold_hoard',
      metricLabel: '1코어 & 골드 묵히기',
      difficulty: 'easy',
      targetScope: worstHoardKey,
      targetName: p.displayName,
      title: `${p.displayName}님 1,300G 이상 보유 시 즉시 귀환 타이밍 잡기`,
      currentValue: `평균 ${p.avgGoldHoardMinutes}분 지연`,
      goalValue: '경기당 1.5분 이하',
      howToExecute:
        '대포 웨이브를 밀어 넣은 뒤 1,300G 이상을 들고 있다면 욕심내지 말고 바로 귀환해 아이템 파워 스파이크를 교전에 반영하세요.',
      impactScore: Math.min(42, Math.round(worstHoardVal * 8)),
    });
  }

  // 4. Pre-Objective Fatal Deaths & Isolated Deaths (MEDIUM)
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

export function analyzeMatchDrivers(match: AnalyzedMatch): MatchDiagnosis {
  const positives: MatchDriverFactor[] = [];
  const negatives: MatchDriverFactor[] = [];

  const players = match.players || [];
  const totalCw = players.reduce((s, p) => s + p.controlWardsBought, 0);
  const isolatedDeathsTotal = players.reduce((s, p) => s + p.isolatedDeaths, 0);
  const preObjDeathsTotal = players.reduce((s, p) => s + p.preObjectiveDeaths, 0);

  const sortedByGold15 = [...players].sort((a, b) => b.goldDiff15 - a.goldDiff15);
  const bestLaner = sortedByGold15[0] || null;
  const worstLaner = sortedByGold15[sortedByGold15.length - 1] || null;

  // 1. Mid-game Throw Point or Snowball Control
  if (!match.win && match.throwPoint) {
    negatives.push({
      key: 'throw_point',
      category: '중반 역전 분기',
      headline: `${match.throwPoint.minute}분대 유리하던 리드를 한 번에 상실함`,
      evidence: `최대 +${match.throwPoint.peakLeadGold.toLocaleString()}G 우세에서 -${match.throwPoint.dropGold.toLocaleString()}G 급락 (${match.throwPoint.summary})`,
      impact: 'negative',
      weight: 99,
    });
  } else if (match.win && match.goldDiff15 >= 1200 && !match.throwPoint) {
    positives.push({
      key: 'clean_snowball',
      category: '중반 굳히기',
      headline: '15분 리드를 역전 위기 없이 안정적으로 굳힘',
      evidence: `15분 ${formatSigned(match.goldDiff15)}G 리드 확보 후 급락 분기(Throw Point) 0회로 승리`,
      impact: 'positive',
      weight: 91,
    });
  } else if (match.win && match.goldDiff15 <= -500) {
    positives.push({
      key: 'comeback_win',
      category: '중후반 역전',
      headline: '초반 골드 열세를 중후반 운영과 한타 집중력으로 뒤집음',
      evidence: `15분 ${formatSigned(match.goldDiff15)}G 열세에서 후반 오브젝트·한타 승리로 역전`,
      impact: 'positive',
      weight: 93,
    });
  }

  // 2. 15m Laning Dominance / Deficit
  if (match.goldDiff15 >= 900 && bestLaner) {
    positives.push({
      key: 'early_lane_lead',
      category: '초반 라인전',
      headline: `15분 라인전 주도권 확보 (${ROLE_LABELS[bestLaner.role]} ${bestLaner.displayName} 선도)`,
      evidence: `팀 15분 ${formatSigned(match.goldDiff15)}G · ${bestLaner.displayName}(${bestLaner.championName}) ${formatSigned(bestLaner.goldDiff15)}G / CS ${formatSigned(bestLaner.csDiff15)}`,
      impact: 'positive',
      weight: 87,
    });
  } else if (match.goldDiff15 <= -700 && worstLaner) {
    negatives.push({
      key: 'early_lane_deficit',
      category: '초반 라인전',
      headline: `초반 15분 라인전 열세로 맵 주도권 상실`,
      evidence: `팀 15분 ${formatSigned(match.goldDiff15)}G · ${worstLaner.displayName}(${ROLE_LABELS[worstLaner.role]} · ${worstLaner.championName}) ${formatSigned(worstLaner.goldDiff15)}G / CS ${formatSigned(worstLaner.csDiff15)}`,
      impact: 'negative',
      weight: 88,
    });
  } else if (worstLaner && worstLaner.goldDiff15 <= -350) {
    negatives.push({
      key: 'single_lane_gap',
      category: '라인전 격차',
      headline: `${ROLE_LABELS[worstLaner.role]} 구간 초반 격차 허용`,
      evidence: `${worstLaner.displayName}(${worstLaner.championName}) 15분 ${formatSigned(worstLaner.goldDiff15)}G · CS ${formatSigned(worstLaner.csDiff15)}`,
      impact: match.win ? 'warning' : 'negative',
      weight: 76,
    });
  }

  // 3. Objective 60s Pre-Vision & Secure Rate
  const totalObj = match.objectiveWindows.length;
  if (totalObj > 0) {
    const securedObj = match.objectiveWindows.filter((w) => w.securedByUs).length;
    const preparedObj = match.objectiveWindows.filter(
      (w) => w.allyWardsPlaced60s >= 2 || w.allyWardsCleared60s >= 2
    ).length;
    const avgWards = Number(
      (
        match.objectiveWindows.reduce((s, w) => s + w.allyWardsPlaced60s, 0) /
        totalObj
      ).toFixed(1)
    );
    const secureRate = securedObj / totalObj;

    if (secureRate >= 0.65) {
      positives.push({
        key: 'objective_control',
        category: '오브젝트 시야',
        headline: '오브젝트 60초 전 시야 선점으로 주요 오브젝트 장악',
        evidence: `오브젝트 ${securedObj}/${totalObj} 확보 · 60초 전 시야 선점 ${preparedObj}/${totalObj}회 (평균 설치 ${avgWards}개)`,
        impact: 'positive',
        weight: 90,
      });
    } else if (secureRate <= 0.5) {
      negatives.push({
        key: 'objective_vision_loss',
        category: '오브젝트 시야',
        headline: '오브젝트 60초 전 시야 열세로 용·바론 주도권 헌납',
        evidence: `오브젝트 ${securedObj}/${totalObj} 확보 · 60초 전 시야 선점 ${preparedObj}/${totalObj}회 (평균 설치 ${avgWards}개)`,
        impact: 'negative',
        weight: 92,
      });
    }
  }

  // 4. Fatal Deaths (Pre-Objective & Isolated)
  if (preObjDeathsTotal >= 2) {
    const victims = players
      .filter((p) => p.preObjectiveDeaths > 0)
      .sort((a, b) => b.preObjectiveDeaths - a.preObjectiveDeaths)
      .slice(0, 2)
      .map((p) => `${p.displayName} ${p.preObjectiveDeaths}회`)
      .join(', ');
    negatives.push({
      key: 'pre_obj_deaths',
      category: '치명적 데스',
      headline: '오브젝트 45초 전 치명적 데스로 한타·오브젝트 연쇄 손실',
      evidence: `오브젝트 직전 데스 총 ${preObjDeathsTotal}회 (${victims})`,
      impact: 'negative',
      weight: 95,
    });
  }

  if (isolatedDeathsTotal >= 4) {
    const zoneCount = new Map<string, number>();
    match.deathEvents
      .filter((d) => d.isIsolated)
      .forEach((d) =>
        zoneCount.set(d.zoneLabel, (zoneCount.get(d.zoneLabel) || 0) + 1)
      );
    const topZone =
      Array.from(zoneCount.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      '사이드 구간';
    const topVictims = players
      .filter((p) => p.isolatedDeaths > 0)
      .sort((a, b) => b.isolatedDeaths - a.isolatedDeaths)
      .slice(0, 2)
      .map((p) => `${p.displayName} ${p.isolatedDeaths}회`)
      .join(', ');
    negatives.push({
      key: 'isolated_deaths',
      category: '고립사 누적',
      headline: `${topZone} 중심의 단독 고립사가 누적되며 운영 템포 단절`,
      evidence: `경기 내 고립사 총 ${isolatedDeathsTotal}회 (${topVictims})`,
      impact: match.win ? 'warning' : 'negative',
      weight: 85,
    });
  } else if (preObjDeathsTotal === 0 && isolatedDeathsTotal <= 3) {
    positives.push({
      key: 'clean_positioning',
      category: '생존 · 포지셔닝',
      headline: '오브젝트 직전 치명적 데스 0회로 안정적 교전 구도 유지',
      evidence: `오브젝트 45초 전 데스 0회 · 전체 고립사 ${isolatedDeathsTotal}회 억제`,
      impact: 'positive',
      weight: 82,
    });
  }

  // 5. Early 15m Skirmish Join & Win Rate
  const skTotal = match.earlySkirmishes.length;
  if (skTotal > 0) {
    const skWins = match.earlySkirmishes.filter((s) => s.wonSkirmish).length;
    const avgAllies = Number(
      (
        match.earlySkirmishes.reduce((s, e) => s + e.allyParticipants, 0) /
        skTotal
      ).toFixed(1)
    );
    const avgEnemies = Number(
      (
        match.earlySkirmishes.reduce((s, e) => s + e.enemyParticipants, 0) /
        skTotal
      ).toFixed(1)
    );
    if (skWins / skTotal >= 0.6) {
      positives.push({
        key: 'early_skirmish_win',
        category: '초반 교전 합류',
        headline: '15분 전 소규모 교전 빠른 합류로 초반 기세 장악',
        evidence: `초반 교전 ${skWins}/${skTotal}승 · 평균 아군 ${avgAllies}명 합류 (상대 ${avgEnemies}명)`,
        impact: 'positive',
        weight: 84,
      });
    } else if (skWins / skTotal <= 0.4) {
      negatives.push({
        key: 'early_skirmish_loss',
        category: '초반 교전 합류',
        headline: '15분 전 소규모 교전 합류 열세 및 교전 패배',
        evidence: `초반 교전 ${skWins}/${skTotal}승 · 평균 아군 ${avgAllies}명 vs 상대 ${avgEnemies}명`,
        impact: 'negative',
        weight: 83,
      });
    }
  }

  // 6. Control Wards & Gold Hoarding Tempo
  if (totalCw <= 9) {
    const lowCw = players
      .filter((p) => p.controlWardsBought <= 1)
      .slice(0, 3)
      .map((p) => `${p.displayName}(${p.controlWardsBought})`)
      .join(', ');
    negatives.push({
      key: 'low_control_wards',
      category: '시야 투자',
      headline: '팀 제어와드 구매 부족으로 어두운 구간 진입 반복',
      evidence: `팀 합산 제어와드 ${totalCw}개 (권장 13개+) · ${lowCw}`,
      impact: match.win ? 'warning' : 'negative',
      weight: 74,
    });
  } else if (totalCw >= 13) {
    positives.push({
      key: 'strong_control_wards',
      category: '시야 투자',
      headline: '팀 전체의 꾸준한 제어와드 투자로 시야 주도권 확보',
      evidence: `팀 합산 제어와드 ${totalCw}개 구매 (5인 권장 기준 충족)`,
      impact: 'positive',
      weight: 77,
    });
  }

  const worstHoarder = [...players].sort(
    (a, b) => b.goldHoardMinutes - a.goldHoardMinutes
  )[0];
  if (worstHoarder && worstHoarder.goldHoardMinutes >= 3) {
    negatives.push({
      key: 'gold_hoard',
      category: '귀환 템포',
      headline: `${worstHoarder.displayName} 귀환 지연(골드 묵히기)으로 전투력 공백 발생`,
      evidence: `1,300G+ 미사용 ${worstHoarder.goldHoardMinutes}분 유지 · 1코어 완성 ${formatSecToMinSec(worstHoarder.firstCoreSec)}`,
      impact: match.win ? 'warning' : 'negative',
      weight: 71,
    });
  }

  // 7. Key Carry Performance Highlight
  const topCarry = [...players].sort((a, b) => {
    const scoreA =
      a.damagePerGoldRatio * 35 +
      a.killParticipation * 0.65 +
      ((a.kills + a.assists) / Math.max(1, a.deaths)) * 5;
    const scoreB =
      b.damagePerGoldRatio * 35 +
      b.killParticipation * 0.65 +
      ((b.kills + b.assists) / Math.max(1, b.deaths)) * 5;
    return scoreB - scoreA;
  })[0];

  if (topCarry) {
    positives.push({
      key: 'key_carry',
      category: '핵심 활약',
      headline: `${topCarry.displayName}(${topCarry.championName}) 중심의 높은 전투 기여`,
      evidence: `KDA ${topCarry.kills}/${topCarry.deaths}/${topCarry.assists} · KP ${topCarry.killParticipation}% · 골드 대비 딜효율 ${topCarry.damagePerGoldRatio}x`,
      impact: 'positive',
      weight: 80,
    });
  }

  positives.sort((a, b) => b.weight - a.weight);
  negatives.sort((a, b) => b.weight - a.weight);

  const primaryFactors = match.win
    ? positives.slice(0, 3)
    : negatives.slice(0, 3);
  const watchOutOrHighlight = match.win
    ? negatives[0] || null
    : positives[0] || null;

  let verdictLabel = match.win ? '안정적 운영 승리' : '중반 운영 열세 패배';
  if (match.win) {
    if (match.goldDiff15 >= 1500 && !match.throwPoint) {
      verdictLabel = '초반 주도권 + 오브젝트 완승';
    } else if (match.goldDiff15 <= -500) {
      verdictLabel = '초반 열세 극복 역전승';
    } else {
      verdictLabel = '시야·교전 우위 승리';
    }
  } else {
    if (match.throwPoint) {
      verdictLabel = '중반 리드 상실 역전패';
    } else if (preObjDeathsTotal >= 2) {
      verdictLabel = '오브젝트 직전 데스·시야 열세 패배';
    } else if (match.goldDiff15 <= -700) {
      verdictLabel = '초반 라인전·교전 열세 패배';
    }
  }

  const topDriver = primaryFactors[0];
  const summaryLine = match.win
    ? topDriver
      ? `${topDriver.headline} 흐름이 승리를 견인했습니다.`
      : '전반적인 팀 합과 안정적인 운영으로 승리했습니다.'
    : topDriver
      ? `${topDriver.headline} 요인이 패배의 가장 큰 분기점으로 작용했습니다.`
      : '중반 이후 시야와 교전 구도에서 밀리며 패배했습니다.';

  const cueSource = negatives[0];
  let nextGameCue =
    '현재 시야 선점과 합류 템포를 유지하며 다음 판 오브젝트 60초 전 콜을 동일하게 가져가세요.';
  if (cueSource) {
    if (cueSource.key === 'throw_point') {
      nextGameCue =
        '유리할 때 시야 없는 강가·바론 선진입을 멈추고, 1분 전 제어와드 2개 설치 후 한타를 여세요.';
    } else if (cueSource.key === 'pre_obj_deaths') {
      nextGameCue =
        '용·바론 45초 전에는 사이드 단독 푸시와 어두운 정글 체크를 중단하고 본대와 합류하세요.';
    } else if (cueSource.key === 'objective_vision_loss') {
      nextGameCue =
        '오브젝트 생성 75초 전 정글·서폿 동시 귀환 후 강가 제어와드 2개 선점을 팀 규칙으로 고정하세요.';
    } else if (cueSource.key === 'isolated_deaths') {
      nextGameCue =
        '상대 정글·서폿 위치가 미니맵에서 사라지면 즉시 2차 포탑 선까지 한 박자 물러나세요.';
    } else if (cueSource.key === 'early_skirmish_loss') {
      nextGameCue =
        '15분 전 강가 교전 직전 양쪽 라인 선푸시 여부를 먼저 콜하고 수적 우위일 때만 싸우세요.';
    } else if (cueSource.key === 'early_lane_deficit' || cueSource.key === 'single_lane_gap') {
      nextGameCue =
        '초반 상성이 불리한 라인은 무리한 딜교 대신 10분 전 정글 커버 타이밍에 맞춰 웨이브를 받아먹으세요.';
    } else if (cueSource.key === 'gold_hoard') {
      nextGameCue =
        '1,300G 이상 모이면 다음 대포 웨이브 직후 즉시 귀환해 아이템 격차를 전투력으로 전환하세요.';
    } else if (cueSource.key === 'low_control_wards') {
      nextGameCue =
        '5명 전원 귀환 시 75G 여유가 있으면 제어와드 1개를 상시 구비하는 습관부터 맞추세요.';
    }
  }

  return {
    verdictLabel,
    summaryLine,
    primaryFactors,
    watchOutOrHighlight,
    nextGameCue,
  };
}

function summarizeMatchSubset(list: AnalyzedMatch[]) {
  const n = list.length;
  if (n === 0) {
    return {
      n: 0,
      avgGold15: 0,
      avgCw: 0,
      objVisionRate: 0,
      objSecureRate: 0,
      avgObjWards: 0,
      avgIso: 0,
      avgPreObj: 0,
      skirmishWr: 0,
      avgSkJoin: 0,
      avgHoard: 0,
      throwCount: 0,
      topDeathZone: '-',
      topPreObjVictims: '-',
      topIsoVictims: '-',
    };
  }

  let gold15Sum = 0;
  let cwSum = 0;
  let objTotal = 0;
  let objPrep = 0;
  let objSecured = 0;
  let objWards = 0;
  let isoSum = 0;
  let preObjSum = 0;
  let skTotal = 0;
  let skWins = 0;
  let skAllies = 0;
  let hoardSum = 0;
  let throwCount = 0;

  const zoneCounts = new Map<string, number>();
  const preObjByPlayer = new Map<string, number>();
  const isoByPlayer = new Map<string, number>();

  for (const m of list) {
    gold15Sum += m.goldDiff15;
    if (m.throwPoint) throwCount += 1;
    for (const p of m.players) {
      cwSum += p.controlWardsBought;
      isoSum += p.isolatedDeaths;
      preObjSum += p.preObjectiveDeaths;
      hoardSum += p.goldHoardMinutes;
      if (p.preObjectiveDeaths > 0) {
        preObjByPlayer.set(
          p.displayName,
          (preObjByPlayer.get(p.displayName) || 0) + p.preObjectiveDeaths
        );
      }
      if (p.isolatedDeaths > 0) {
        isoByPlayer.set(
          p.displayName,
          (isoByPlayer.get(p.displayName) || 0) + p.isolatedDeaths
        );
      }
    }
    for (const w of m.objectiveWindows) {
      objTotal += 1;
      if (w.allyWardsPlaced60s >= 2 || w.allyWardsCleared60s >= 2) objPrep += 1;
      if (w.securedByUs) objSecured += 1;
      objWards += w.allyWardsPlaced60s;
    }
    for (const sk of m.earlySkirmishes) {
      skTotal += 1;
      if (sk.wonSkirmish) skWins += 1;
      skAllies += sk.allyParticipants;
    }
    for (const d of m.deathEvents) {
      if (d.isIsolated || d.nearObjective) {
        zoneCounts.set(d.zoneLabel, (zoneCounts.get(d.zoneLabel) || 0) + 1);
      }
    }
  }

  const topDeathZone =
    Array.from(zoneCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
    '강가 · 오브젝트 주변';
  const formatTopNames = (map: Map<string, number>) => {
    const sorted = Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2);
    if (sorted.length === 0) return '-';
    return sorted.map(([name, cnt]) => `${name} ${cnt}회`).join(', ');
  };

  return {
    n,
    avgGold15: Math.round(gold15Sum / n),
    avgCw: Number((cwSum / n).toFixed(1)),
    objVisionRate: objTotal > 0 ? Math.round((objPrep / objTotal) * 100) : 0,
    objSecureRate: objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : 0,
    avgObjWards: objTotal > 0 ? Number((objWards / objTotal).toFixed(1)) : 0,
    avgIso: Number((isoSum / n).toFixed(1)),
    avgPreObj: Number((preObjSum / n).toFixed(1)),
    skirmishWr: skTotal > 0 ? Math.round((skWins / skTotal) * 100) : 0,
    avgSkJoin: skTotal > 0 ? Number((skAllies / skTotal).toFixed(1)) : 0,
    avgHoard: Number((hoardSum / n).toFixed(1)),
    throwCount,
    topDeathZone,
    topPreObjVictims: formatTopNames(preObjByPlayer),
    topIsoVictims: formatTopNames(isoByPlayer),
  };
}

export function computeWinLossCommonAnalysis(
  matches: AnalyzedMatch[]
): WinLossCommonAnalysis {
  const winMatches = matches.filter((m) => m.win);
  const lossMatches = matches.filter((m) => !m.win);

  const w = summarizeMatchSubset(winMatches);
  const l = summarizeMatchSubset(lossMatches);

  const hasW = w.n > 0;
  const hasL = l.n > 0;

  const metricComparisons: WinLossMetricCompareRow[] = [
    {
      label: '15분 팀 골드 격차',
      winValue: hasW ? `${formatSigned(w.avgGold15)}G` : '-',
      lossValue: hasL ? `${formatSigned(l.avgGold15)}G` : '-',
      deltaNote:
        hasW && hasL ? `격차 ${formatSigned(w.avgGold15 - l.avgGold15)}G` : '-',
    },
    {
      label: '오브젝트 60초 전 시야 선점',
      winValue: hasW ? `${w.objVisionRate}%` : '-',
      lossValue: hasL ? `${l.objVisionRate}%` : '-',
      deltaNote:
        hasW && hasL ? `격차 ${formatSigned(w.objVisionRate - l.objVisionRate)}%p` : '-',
    },
    {
      label: '경기당 오브젝트 직전 데스',
      winValue: hasW ? `${w.avgPreObj}회` : '-',
      lossValue: hasL ? `${l.avgPreObj}회` : '-',
      deltaNote:
        hasW && hasL
          ? `패배 시 +${Number((l.avgPreObj - w.avgPreObj).toFixed(1))}회`
          : '-',
    },
    {
      label: '경기당 단독 고립사',
      winValue: hasW ? `${w.avgIso}회` : '-',
      lossValue: hasL ? `${l.avgIso}회` : '-',
      deltaNote:
        hasW && hasL
          ? `패배 시 +${Number((l.avgIso - w.avgIso).toFixed(1))}회`
          : '-',
    },
    {
      label: '경기당 팀 제어와드',
      winValue: hasW ? `${w.avgCw}개` : '-',
      lossValue: hasL ? `${l.avgCw}개` : '-',
      deltaNote:
        hasW && hasL
          ? `승리 시 +${Number((w.avgCw - l.avgCw).toFixed(1))}개`
          : '-',
    },
    {
      label: '15분 전 소규모 교전 승률',
      winValue: hasW ? `${w.skirmishWr}%` : '-',
      lossValue: hasL ? `${l.skirmishWr}%` : '-',
      deltaNote:
        hasW && hasL
          ? `합류 ${w.avgSkJoin}명 vs ${l.avgSkJoin}명`
          : '-',
    },
  ];

  const winCommonPatterns: WinLossPatternItem[] = [];
  const lossCommonPatterns: WinLossPatternItem[] = [];

  if (hasW) {
    // 1. Objective pre-vision dominance in wins
    const wObjGoodGames = winMatches.filter((m) => {
      const tot = m.objectiveWindows.length;
      if (tot === 0) return false;
      const prep = m.objectiveWindows.filter(
        (x) => x.allyWardsPlaced60s >= 2 || x.allyWardsCleared60s >= 2
      ).length;
      return prep / tot >= 0.7;
    }).length;
    if (wObjGoodGames > 0) {
      const pct = Math.round((wObjGoodGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_obj_vision',
        category: '오브젝트 시야 선점',
        headline: '오브젝트 60초 전 시야를 먼저 잡고 용·바론을 독식함',
        winAvg: `시야 선점 ${w.objVisionRate}% · 확보 ${w.objSecureRate}%`,
        lossAvg: hasL
          ? `시야 선점 ${l.objVisionRate}% · 확보 ${l.objSecureRate}%`
          : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wObjGoodGames}경기 공통 (${pct}%)`,
        detail: `승리한 판에서는 오브젝트 직전 평균 와드 ${w.avgObjWards}개를 먼저 깔아 한타 구도를 유리하게 열었습니다.`,
        gapScore: pct + Math.max(0, w.objVisionRate - l.objVisionRate),
      });
    }

    // 2. Early skirmish faster join & win rate in wins
    const wSkGoodGames = winMatches.filter((m) => {
      if (m.earlySkirmishes.length === 0) return false;
      const sw = m.earlySkirmishes.filter((s) => s.wonSkirmish).length;
      return sw / m.earlySkirmishes.length >= 0.6;
    }).length;
    if (wSkGoodGames > 0) {
      const pct = Math.round((wSkGoodGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_early_skirmish',
        category: '초반 교전 합류',
        headline: '15분 전 소규모 교전에서 먼저 합류해 수적 우위를 점함',
        winAvg: `승률 ${w.skirmishWr}% · 평균 ${w.avgSkJoin}명 합류`,
        lossAvg: hasL
          ? `승률 ${l.skirmishWr}% · 평균 ${l.avgSkJoin}명 합류`
          : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wSkGoodGames}경기 공통 (${pct}%)`,
        detail: `초반 강가·유충 교전에 3명 이상 빠르게 붙어 초반 주도권과 오브젝트를 함께 챙겼습니다.`,
        gapScore: pct + Math.max(0, w.skirmishWr - l.skirmishWr),
      });
    }

    // 3. Clean positioning (0 pre-objective fatal deaths) in wins
    const wCleanPosGames = winMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.preObjectiveDeaths, 0) === 0
    ).length;
    if (wCleanPosGames > 0) {
      const pct = Math.round((wCleanPosGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_zero_pre_obj',
        category: '생존 · 턴 관리',
        headline: '오브젝트 45초 전 치명적 데스 없이 5인 합류 구도를 유지함',
        winAvg: `직전 데스 ${w.avgPreObj}회 · 고립사 ${w.avgIso}회`,
        lossAvg: hasL
          ? `직전 데스 ${l.avgPreObj}회 · 고립사 ${l.avgIso}회`
          : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wCleanPosGames}경기 공통 (${pct}%)`,
        detail: `중요한 오브젝트 타이밍에 아무도 먼저 잘리지 않아 수적 열세 없이 한타를 설계했습니다.`,
        gapScore: pct + Math.max(0, (l.avgPreObj - w.avgPreObj) * 20),
      });
    }

    // 4. Strong 15m lead & zero throw snowball in wins
    const wLeadCleanGames = winMatches.filter(
      (m) => m.goldDiff15 >= 1000 && !m.throwPoint
    ).length;
    if (wLeadCleanGames > 0) {
      const pct = Math.round((wLeadCleanGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_clean_snowball',
        category: '라인전 · 굳히기',
        headline: '15분 골드 리드를 잡은 뒤 무리하지 않고 끝까지 굳힘',
        winAvg: `15분 ${formatSigned(w.avgGold15)}G · 급락 ${w.throwCount}회`,
        lossAvg: hasL
          ? `15분 ${formatSigned(l.avgGold15)}G · 급락 ${l.throwCount}회`
          : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wLeadCleanGames}경기 공통 (${pct}%)`,
        detail: `15분 시점 우위를 확보한 판에서는 무리한 선진입 없이 제어와드(${w.avgCw}개)로 시야를 조이며 마무리했습니다.`,
        gapScore: pct + (hasL ? Math.max(0, (w.avgGold15 - l.avgGold15) / 40) : 20),
      });
    }

    // 5. Consistent control ward investment in wins
    const wCwGames = winMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.controlWardsBought, 0) >= 12
    ).length;
    if (wCwGames > 0) {
      const pct = Math.round((wCwGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_control_wards',
        category: '팀 시야 투자',
        headline: '팀원 전체가 제어와드를 꾸준히 투자해 맵 장악력을 유지함',
        winAvg: `경기당 ${w.avgCw}개 구매`,
        lossAvg: hasL ? `경기당 ${l.avgCw}개 구매` : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wCwGames}경기 공통 (${pct}%)`,
        detail: `승리 경기에서는 서폿뿐 아니라 라이너·정글도 제어와드에 동참해 상대 기습을 원천 차단했습니다.`,
        gapScore: pct + Math.max(0, (w.avgCw - l.avgCw) * 8),
      });
    }
  }

  if (hasL) {
    // 1. Pre-objective fatal deaths repeated in losses
    const lPreObjGames = lossMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.preObjectiveDeaths, 0) >= 2
    ).length;
    if (lPreObjGames > 0) {
      const pct = Math.round((lPreObjGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_pre_obj_deaths',
        category: '치명적 데스 반복',
        headline: '오브젝트 45초 전 먼저 잘리며 한타·오브젝트를 연쇄 헌납함',
        winAvg: hasW ? `경기당 ${w.avgPreObj}회` : '승리 데이터 없음',
        lossAvg: `경기당 ${l.avgPreObj}회`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lPreObjGames}경기 반복 (${pct}%)`,
        detail: `패배 경기 주요 피격: ${l.topPreObjVictims}. 오브젝트 1분 전 합류 콜만 지켜도 가장 크게 줄일 수 있는 실수입니다.`,
        gapScore: pct + Math.max(0, (l.avgPreObj - w.avgPreObj) * 25),
      });
    }

    // 2. Objective 60s pre-vision deficit repeated in losses
    const lObjPoorGames = lossMatches.filter((m) => {
      const tot = m.objectiveWindows.length;
      if (tot === 0) return false;
      const prep = m.objectiveWindows.filter(
        (x) => x.allyWardsPlaced60s >= 2 || x.allyWardsCleared60s >= 2
      ).length;
      return prep / tot <= 0.5;
    }).length;
    if (lObjPoorGames > 0) {
      const pct = Math.round((lObjPoorGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_obj_vision',
        category: '오브젝트 시야 실수',
        headline: '오브젝트 60초 전 시야를 먼저 못 잡아 어두운 강가에 후진입함',
        winAvg: hasW
          ? `선점 ${w.objVisionRate}% · 와드 ${w.avgObjWards}개`
          : '승리 데이터 없음',
        lossAvg: `선점 ${l.objVisionRate}% · 와드 ${l.avgObjWards}개`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lObjPoorGames}경기 반복 (${pct}%)`,
        detail: `패배한 판의 오브젝트 확보율은 ${l.objSecureRate}%에 그쳤습니다. 오브젝트 75초 전 정글·서폿 동시 귀환이 핵심입니다.`,
        gapScore: pct + Math.max(0, w.objVisionRate - l.objVisionRate),
      });
    }

    // 3. Isolated deaths clustering in vulnerable zones
    const lIsoGames = lossMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.isolatedDeaths, 0) >= 5
    ).length;
    if (lIsoGames > 0) {
      const pct = Math.round((lIsoGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_isolated_deaths',
        category: '고립사 패턴',
        headline: `${l.topDeathZone} 주변에서 아군 이탈 단독 고립사가 반복됨`,
        winAvg: hasW ? `경기당 ${w.avgIso}회` : '승리 데이터 없음',
        lossAvg: `경기당 ${l.avgIso}회`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lIsoGames}경기 반복 (${pct}%)`,
        detail: `패배 경기 고립사 최다: ${l.topIsoVictims}. 상대 시야가 사라졌을 때 사이드 1웨이브 욕심을 줄여야 합니다.`,
        gapScore: pct + Math.max(0, (l.avgIso - w.avgIso) * 12),
      });
    }

    // 4. Mid-game Throw Point (losing won leads)
    if (l.throwCount > 0) {
      const pct = Math.round((l.throwCount / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_throw_point',
        category: '중반 역전패 분기',
        headline: '초반에 유리하던 경기를 중반 한 번의 무리한 교전으로 뒤집힘',
        winAvg: hasW ? `급락 분기 ${w.throwCount}회` : '승리 데이터 없음',
        lossAvg: `급락 분기 ${l.throwCount}회`,
        frequencyLabel: `패배 ${l.n}경기 중 ${l.throwCount}경기 반복 (${pct}%)`,
        detail: `패배 경기 평균 15분 골드가 ${formatSigned(l.avgGold15)}G인데도 중반 바론·용 앞 무리한 진입으로 리드를 내줬습니다.`,
        gapScore: pct + 45,
      });
    }

    // 5. Low control ward purchase in losses
    const lLowCwGames = lossMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.controlWardsBought, 0) <= 9
    ).length;
    if (lLowCwGames > 0) {
      const pct = Math.round((lLowCwGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_control_wards',
        category: '시야 투자 부족',
        headline: '패배한 판에서 팀 전체 제어와드 구매량이 절반 수준으로 급감함',
        winAvg: hasW ? `경기당 ${w.avgCw}개` : '승리 데이터 없음',
        lossAvg: `경기당 ${l.avgCw}개`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lLowCwGames}경기 반복 (${pct}%)`,
        detail: `불리해질수록 제어와드를 안 사는 악순환이 시야 암흑과 연쇄 고립사로 이어졌습니다.`,
        gapScore: pct + Math.max(0, (w.avgCw - l.avgCw) * 10),
      });
    }

    // 6. Early skirmish join deficit in losses
    const lSkLossGames = lossMatches.filter((m) => {
      if (m.earlySkirmishes.length === 0) return false;
      const sw = m.earlySkirmishes.filter((s) => s.wonSkirmish).length;
      return sw / m.earlySkirmishes.length <= 0.4;
    }).length;
    if (lSkLossGames > 0) {
      const pct = Math.round((lSkLossGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_early_skirmish',
        category: '초반 교전 열세',
        headline: '15분 전 소규모 교전에서 합류 인원이 밀리며 초반 흐름을 넘겨줌',
        winAvg: hasW
          ? `승률 ${w.skirmishWr}% (${w.avgSkJoin}명 합류)`
          : '승리 데이터 없음',
        lossAvg: `승률 ${l.skirmishWr}% (${l.avgSkJoin}명 합류)`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lSkLossGames}경기 반복 (${pct}%)`,
        detail: `라인 주도권이 없는 상태에서 정글·서폿이 먼저 강가 교전을 열며 수적 열세(2 vs 3)가 반복됐습니다.`,
        gapScore: pct + Math.max(0, w.skirmishWr - l.skirmishWr),
      });
    }

    // 7. Gold hoarding increase in losses
    const lHoardGames = lossMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.goldHoardMinutes, 0) >= 12
    ).length;
    if (lHoardGames > 0) {
      const pct = Math.round((lHoardGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_gold_hoard',
        category: '귀환 지연(골드 묵히기)',
        headline: '1,300G+를 들고 귀환을 미루다 아이템 차이로 한타에서 밀림',
        winAvg: hasW ? `팀 합산 ${w.avgHoard}분` : '승리 데이터 없음',
        lossAvg: `팀 합산 ${l.avgHoard}분`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lHoardGames}경기 반복 (${pct}%)`,
        detail: `패배한 판에서 골드 묵히기가 크게 증가했습니다. 큰 교전·오브젝트 1분 전에는 무조건 귀환해 골드를 소비하세요.`,
        gapScore: pct + Math.max(0, (l.avgHoard - w.avgHoard) * 5),
      });
    }
  }

  return {
    winCount: w.n,
    lossCount: l.n,
    winCommonPatterns: winCommonPatterns
      .sort((a, b) => b.gapScore - a.gapScore)
      .slice(0, 4),
    lossCommonPatterns: lossCommonPatterns
      .sort((a, b) => b.gapScore - a.gapScore)
      .slice(0, 4),
    metricComparisons,
  };
}

function clampScore(val: number): number {
  return Math.max(22, Math.min(98, Math.round(val)));
}

function computePlayerFiveAxes(p: PlayerAggregate): {
  laning: number;
  vision: number;
  survivability: number;
  tempo: number;
  impact: number;
} {
  // 1. Laning 주도력 (15m gold/cs/plates)
  const laning = clampScore(
    56 + p.avgGoldDiff15 / 32 + p.avgCsDiff15 * 0.9 + (p.avgTurretPlates - 1.2) * 5
  );

  // 2. 시야 기여도 (role-adjusted control ward attainment + VSPM)
  const cwRatio = p.avgControlWards / Math.max(1, p.expectedControlWards);
  const vspmBase = p.primaryRole === 'SUP' ? 2.1 : p.primaryRole === 'JUG' ? 1.25 : 0.85;
  const vspmRatio = p.avgVspm / vspmBase;
  const vision = clampScore(32 + Math.min(1.35, cwRatio) * 34 + Math.min(1.35, vspmRatio) * 28);

  // 3. 생존 · 안정성 (isolated deaths + pre-objective deaths suppression)
  const survivability = clampScore(
    92 - p.avgIsolatedDeaths * 16 - p.avgPreObjectiveDeaths * 22
  );

  // 4. 템포 · 귀환 효율 (1st core speed + gold hoarding restraint)
  const coreBonus =
    p.avgFirstCoreSec !== null
      ? Math.max(-12, Math.min(14, (760 - p.avgFirstCoreSec) / 14))
      : 0;
  const tempo = clampScore(84 - p.avgGoldHoardMinutes * 11 + coreBonus);

  // 5. 교전 · 전환 효율 (damage/gold ratio, tank absorption for frontline, KP%)
  const roleEff =
    p.primaryRole === 'SUP'
      ? (p.avgKp - 55) * 0.9 + p.avgTankShare * 0.5
      : p.primaryRole === 'TOP'
        ? (p.avgDamagePerGold - 0.85) * 40 + (p.avgTankShare - 22) * 0.8 + (p.avgKp - 50) * 0.5
        : (p.avgDamagePerGold - 0.9) * 48 + (p.avgKp - 55) * 0.7;
  const impact = clampScore(58 + roleEff);

  return { laning, vision, survivability, tempo, impact };
}

function getZoneSafetyTip(zoneLabel: string): string {
  if (zoneLabel.includes('바론') || zoneLabel.includes('유충')) {
    return '바론·유충 둥지 진입 전 팀원 2명 이상 합류와 강가 제어와드 1개를 먼저 확인하면 생존율이 크게 올라갑니다.';
  }
  if (zoneLabel.includes('드래곤')) {
    return '드래곤 생성 60초 전 미리 귀환해 강가 시야를 선점하면 불리한 각도로 물리는 상황을 깔끔하게 줄일 수 있습니다.';
  }
  if (zoneLabel.includes('사이드')) {
    return '사이드 라인에서는 상대 핵심 2명이 미니맵에서 사라졌을 때 한 웨이브만 욕심을 줄이면 성장 템포를 완벽히 지킬 수 있습니다.';
  }
  if (zoneLabel.includes('정글')) {
    return '상대 정글 진입 전 아군 미드·사이드 라인 주도권을 먼저 체크하면 안전하게 이득을 굴릴 수 있습니다.';
  }
  return '교전 전 아군과의 거리와 스킬 쿨타임을 한 박자 맞추면 훨씬 안정적인 포지셔닝이 가능합니다.';
}

export function computeMemberGrowthProfile(
  memberKey: string,
  summary: TeamAggregateSummary,
  matches: AnalyzedMatch[]
): MemberGrowthProfile | null {
  const player = summary.memberAggregates[memberKey];
  if (!player) return null;

  const activeMembers = summary.memberOrder
    .map((mk) => summary.memberAggregates[mk])
    .filter((m): m is PlayerAggregate => Boolean(m && m.games > 0));

  const playerAxes = computePlayerFiveAxes(player);
  const teamAxesList = activeMembers.map((m) => computePlayerFiveAxes(m));
  const avgAxis = (k: keyof typeof playerAxes) =>
    teamAxesList.length > 0
      ? Math.round(teamAxesList.reduce((s, a) => s + a[k], 0) / teamAxesList.length)
      : 60;

  const radarAxes: MemberRadarAxis[] = [
    {
      axis: '라인전 주도력',
      playerScore: playerAxes.laning,
      teamAvgScore: avgAxis('laning'),
      rawLabel: `15분 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)}`,
    },
    {
      axis: '시야 기여도',
      playerScore: playerAxes.vision,
      teamAvgScore: avgAxis('vision'),
      rawLabel: `제어와드 ${player.avgControlWards}개 · VSPM ${player.avgVspm}`,
    },
    {
      axis: '생존 · 안정성',
      playerScore: playerAxes.survivability,
      teamAvgScore: avgAxis('survivability'),
      rawLabel: `고립사 ${player.avgIsolatedDeaths}회 · 직전 ${player.avgPreObjectiveDeaths}회`,
    },
    {
      axis: '템포 · 귀환',
      playerScore: playerAxes.tempo,
      teamAvgScore: avgAxis('tempo'),
      rawLabel: `1코어 ${formatSecToMinSec(player.avgFirstCoreSec)} · 묵힘 ${player.avgGoldHoardMinutes}분`,
    },
    {
      axis: '교전 · 전환',
      playerScore: playerAxes.impact,
      teamAvgScore: avgAxis('impact'),
      rawLabel: `딜효율 ${player.avgDamagePerGold}x · KP ${player.avgKp}%`,
    },
  ];

  // Determine encouraging playstyle archetype from strongest axis
  const sortedAxes = [...radarAxes].sort((a, b) => b.playerScore - a.playerScore);
  const topAxis = sortedAxes[0];
  const lowestAxis = sortedAxes[sortedAxes.length - 1];

  let playstyleTitle = '균형 잡힌 팀 올라운더';
  let playstyleSubtitle =
    '특정 영역에 치우치지 않고 팀 조합에 맞춰 안정적으로 빈틈을 메워주는 유연한 플레이어입니다.';

  if (topAxis.axis === '라인전 주도력') {
    playstyleTitle = '초반 주도권 선도형 · 라인전 강자';
    playstyleSubtitle =
      '초반 15분 라인전부터 상대보다 한 발 앞서 성장하며 팀에 스노우볼 출발점을 만들어주는 스타일입니다.';
  } else if (topAxis.axis === '시야 기여도') {
    playstyleTitle = '맵 장악 설계형 · 시야 리더';
    playstyleSubtitle =
      '오브젝트와 강가 시야를 먼저 열어 팀원들이 자신 있게 한타를 열 수 있도록 판을 깔아주는 스타일입니다.';
  } else if (topAxis.axis === '생존 · 안정성') {
    playstyleTitle = '안정적 흐름 유지형 · 신뢰할 수 있는 축';
    playstyleSubtitle =
      '불필요한 데스를 최소화해 오브젝트 타이밍마다 안정적으로 화력과 인원을 지켜내는 단단한 스타일입니다.';
  } else if (topAxis.axis === '템포 · 귀환') {
    playstyleTitle = '빠른 코어 템포형 · 타이밍 스페셜리스트';
    playstyleSubtitle =
      '골드를 묵히지 않고 빠르게 핵심 아이템을 완성해 중반 타이밍 교전에서 힘을 발휘하는 스타일입니다.';
  } else if (topAxis.axis === '교전 · 전환') {
    playstyleTitle = '한타 화력 전환형 · 클러치 플레이메이커';
    playstyleSubtitle =
      '투자받은 골드 이상의 딜·탱킹·교전 기여를 뽑아내며 한타에서 존재감을 확실히 보여주는 스타일입니다.';
  }

  // Build Strengths (always 2~3 concrete encouraging points)
  const strengthCandidates: Array<MemberCoachingPoint & { score: number }> = [];

  if (player.avgGoldDiff15 >= 120 || player.avgCsDiff15 >= 3) {
    strengthCandidates.push({
      key: 'str_laning',
      category: '초반 라인전 강점',
      title: '초반 15분부터 상대를 앞서는 확실한 라인전 기본기',
      evidence: `15분 평균 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)} · 방패 ${player.avgTurretPlates}개`,
      potentialMessage:
        '이미 초반 주도권을 잡는 능력이 탄탄합니다. 이 리드를 첫 유충·드래곤 합류로 연결하면 팀 전체 승률을 끌어올리는 핵심 엔진이 됩니다.',
      score: playerAxes.laning + 12,
    });
  }

  if (player.avgDamagePerGold >= 1.05 || player.avgKp >= 65) {
    strengthCandidates.push({
      key: 'str_impact',
      category: '교전 · 전환 효율',
      title: '팀 싸움에서 높은 존재감과 뛰어난 리소스 전환력',
      evidence: `골드 대비 딜 효율 ${player.avgDamagePerGold}x · 킬 관여율 ${player.avgKp}% · 딜 비중 ${player.avgDamageShare}%`,
      potentialMessage:
        '같은 골드를 받아도 교전에서 더 큰 영향력을 만들어내는 강점이 뚜렷합니다. 중후반 한타 포지셔닝이 받쳐주면 캐리력이 폭발할 잠재력이 큽니다.',
      score: playerAxes.impact + 10,
    });
  }

  if (player.avgControlWards >= player.expectedControlWards * 0.85 || player.avgVspm >= 1.1) {
    strengthCandidates.push({
      key: 'str_vision',
      category: '시야 기여도',
      title: '팀 시야의 빈틈을 꾸준히 채워주는 맵 컨트롤 습관',
      evidence: `경기당 제어와드 ${player.avgControlWards}개 (권장 ${player.expectedControlWards}) · VSPM ${player.avgVspm}`,
      potentialMessage:
        '이미 훌륭한 시야 감각을 갖추고 있어 오브젝트 1분 전 팀 콜의 중심 역할을 맡기 좋습니다.',
      score: playerAxes.vision + 10,
    });
  }

  if (player.avgPreObjectiveDeaths <= 0.4 && player.avgIsolatedDeaths <= 1.2) {
    strengthCandidates.push({
      key: 'str_survival',
      category: '안정적 생존력',
      title: '중요한 순간 자리를 지키는 안정적인 데스 관리',
      evidence: `경기당 고립사 ${player.avgIsolatedDeaths}회 · 오브젝트 45초 전 데스 ${player.avgPreObjectiveDeaths}회`,
      potentialMessage:
        '결정적인 타이밍에 먼저 잘리지 않는 안정감이 큰 자산입니다. 이 탄탄함을 바탕으로 한 발 더 적극적인 교전 설계를 시도해 볼 수 있습니다.',
      score: playerAxes.survivability + 8,
    });
  }

  if (player.avgGoldHoardMinutes <= 2.2) {
    strengthCandidates.push({
      key: 'str_tempo',
      category: '귀환 · 코어 템포',
      title: '골드를 빠르게 아이템으로 바꾸는 깔끔한 귀환 템포',
      evidence: `평균 1코어 ${formatSecToMinSec(player.avgFirstCoreSec)} · 1,300G+ 귀환 지연 ${player.avgGoldHoardMinutes}분`,
      potentialMessage:
        '아이템 타이밍 손실이 적어 팀의 중반 파워 스파이크를 안정적으로 맞춰주는 강점이 있습니다.',
      score: playerAxes.tempo + 8,
    });
  }

  if (player.avgTankShare >= 26) {
    strengthCandidates.push({
      key: 'str_frontline',
      category: '앞라인 헌신도',
      title: '팀의 딜각을 열어주는 든든한 앞라인 피해 흡수력',
      evidence: `팀 내 피해 흡수 비중 ${player.avgTankShare}% · KP ${player.avgKp}%`,
      potentialMessage:
        '한타 구도에서 앞선을 든든하게 버텨줘 팀 딜러진이 편하게 화력을 쏟을 수 있게 만드는 귀중한 강점입니다.',
      score: 76,
    });
  }

  const bestChamp = [...player.champions].sort((a, b) => b.winRate - a.winRate || b.games - a.games)[0];
  if (bestChamp && bestChamp.games >= 1) {
    strengthCandidates.push({
      key: 'str_champ',
      category: '주력 챔피언 숙련도',
      title: `${bestChamp.championName} 픽에서 드러나는 높은 경기 이해도와 잠재력`,
      evidence: `${bestChamp.championName} ${bestChamp.games}경기 · 승률 ${bestChamp.winRate}% · KDA ${bestChamp.kda}`,
      potentialMessage:
        '익숙한 주력 챔피언을 잡았을 때 안정적인 경기력이 나오고 있습니다. 비슷한 역할군의 2~3챔프 풀로 확장하면 밴픽 대응력이 크게 올라갑니다.',
      score: 68 + (bestChamp.winRate >= 50 ? 8 : 0),
    });
  }

  if (strengthCandidates.length < 2) {
    strengthCandidates.push({
      key: 'str_flexibility',
      category: '팀 기여 · 유연성',
      title: `${player.roleSummary} 포지션에서 꾸준히 팀과 호흡을 맞추는 성장 기반`,
      evidence: `최근 ${player.games}경기 출전 · 평균 KDA ${player.avgKda} · KP ${player.avgKp}%`,
      potentialMessage:
        '팀과 함께 경기를 소화하며 데이터를 쌓아가고 있는 단계입니다. 작은 습관 1~2개만 고정하면 지표 전반이 빠르게 상승할 잠재력이 큽니다.',
      score: 62,
    });
  }

  const strengths: MemberCoachingPoint[] = strengthCandidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _s, ...rest }) => rest);

  // Personal Win vs Loss split (computed FIRST so individualized weaknesses use real personal W-vs-L collapses)
  const memberMatchEntries = matches
    .map((m) => {
      const me = m.players.find((p) => p.memberKey === memberKey);
      return me ? { match: m, me } : null;
    })
    .filter((x): x is { match: AnalyzedMatch; me: AnalyzedMatch['players'][number] } =>
      Boolean(x)
    )
    .sort((a, b) => b.match.gameCreation - a.match.gameCreation);

  const winEntries = memberMatchEntries.filter((x) => x.match.win);
  const lossEntries = memberMatchEntries.filter((x) => !x.match.win);

  const avgOf = (
    list: typeof memberMatchEntries,
    fn: (x: (typeof memberMatchEntries)[number]) => number,
    decimals = 1
  ) => {
    if (list.length === 0) return 0;
    const val = list.reduce((s, x) => s + fn(x), 0) / list.length;
    return Number(val.toFixed(decimals));
  };

  const calcKda = (list: typeof memberMatchEntries) => {
    if (list.length === 0) return 0;
    const k = list.reduce((s, x) => s + x.me.kills, 0);
    const d = list.reduce((s, x) => s + x.me.deaths, 0);
    const a = list.reduce((s, x) => s + x.me.assists, 0);
    return Number(((k + a) / Math.max(1, d)).toFixed(2));
  };

  const hasW = winEntries.length > 0;
  const hasL = lossEntries.length > 0;

  const wKda = calcKda(winEntries);
  const lKda = calcKda(lossEntries);
  const wG15 = Math.round(avgOf(winEntries, (x) => x.me.goldDiff15, 0));
  const lG15 = Math.round(avgOf(lossEntries, (x) => x.me.goldDiff15, 0));
  const wCs15 = avgOf(winEntries, (x) => x.me.csDiff15, 1);
  const lCs15 = avgOf(lossEntries, (x) => x.me.csDiff15, 1);
  const wCw = avgOf(winEntries, (x) => x.me.controlWardsBought, 1);
  const lCw = avgOf(lossEntries, (x) => x.me.controlWardsBought, 1);
  const wIso = avgOf(winEntries, (x) => x.me.isolatedDeaths, 1);
  const lIso = avgOf(lossEntries, (x) => x.me.isolatedDeaths, 1);
  const wPreObj = avgOf(winEntries, (x) => x.me.preObjectiveDeaths, 1);
  const lPreObj = avgOf(lossEntries, (x) => x.me.preObjectiveDeaths, 1);
  const wKp = Math.round(avgOf(winEntries, (x) => x.me.killParticipation, 0));
  const lKp = Math.round(avgOf(lossEntries, (x) => x.me.killParticipation, 0));
  const wCspm = avgOf(winEntries, (x) => x.me.cspm ?? 0, 1);
  const lCspm = avgOf(lossEntries, (x) => x.me.cspm ?? 0, 1);

  // Personal top death zones
  const zoneMap = new Map<string, number>();
  matches.forEach((m) => {
    m.deathEvents
      .filter((d) => d.victimMemberKey === memberKey)
      .forEach((d) => {
        zoneMap.set(d.zoneLabel, (zoneMap.get(d.zoneLabel) || 0) + 1);
      });
  });

  const topDeathZones = Array.from(zoneMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([zoneLabel, count]) => ({
      zoneLabel,
      count,
      tip: getZoneSafetyTip(zoneLabel),
    }));

  // --- 4 New Core Real-Match Metric Group Cards (Role-Aware Benchmarks) ---
  const role: Role = player.primaryRole || 'MID';
  const roleLabel = ROLE_LABELS[role];
  const expectedCspm =
    role === 'ADC' ? 7.2 : role === 'MID' ? 6.8 : role === 'TOP' ? 6.6 : role === 'JUG' ? 5.6 : 1.2;
  const expectedObjDmg =
    role === 'JUG' ? 16000 : role === 'ADC' ? 9500 : role === 'TOP' ? 7000 : role === 'MID' ? 6500 : 2500;
  const expectedTurretDmg =
    role === 'ADC' ? 3500 : role === 'TOP' ? 3600 : role === 'MID' ? 2400 : role === 'JUG' ? 1400 : 700;
  const expectedCcSec =
    role === 'SUP' ? 36 : role === 'JUG' ? 22 : role === 'TOP' ? 20 : role === 'MID' ? 18 : 10;

  const objScore =
    (player.avgObjectiveDamage >= expectedObjDmg ? 1 : player.avgObjectiveDamage < expectedObjDmg * 0.65 ? -1 : 0) +
    (player.avgTurretDamage >= expectedTurretDmg ? 1 : player.avgTurretDamage < expectedTurretDmg * 0.6 ? -1 : 0);
  const combatScore =
    (player.avgTeamfightSurvivalRate >= 64 ? 1 : player.avgTeamfightSurvivalRate < 48 ? -1 : 0) +
    (player.avgCcSeconds >= expectedCcSec ? 1 : player.avgCcSeconds < expectedCcSec * 0.6 ? -1 : 0);
  const tempoScore =
    (role === 'SUP'
      ? player.avgGoldHoardMinutes <= 1.5
        ? 1
        : player.avgGoldHoardMinutes >= 2.6
          ? -1
          : 0
      : (player.avgCspm >= expectedCspm ? 1 : player.avgCspm < expectedCspm - 1.1 ? -1 : 0) +
        (player.avgGoldHoardMinutes <= 1.8 ? 0 : -1));
  const laneImpactScore =
    (player.avgGoldDiff10 >= 150 ? 1 : player.avgGoldDiff10 <= -250 ? -1 : 0) +
    (player.avgSoloKills >= 0.7 || player.firstBloodRate >= 28 ? 1 : 0);

  const toVerdict = (s: number): { verdict: 'strong' | 'average' | 'weak'; label: string } =>
    s >= 1
      ? { verdict: 'strong', label: `${roleLabel} 기준 상위` }
      : s <= -1
        ? { verdict: 'weak', label: '보완 필요' }
        : { verdict: 'average', label: '적정 수준' };

  const objV = toVerdict(objScore);
  const combatV = toVerdict(combatScore);
  const tempoV = toVerdict(tempoScore);
  const laneV = toVerdict(laneImpactScore);

  const coreMetrics: MemberCoreMetricCard[] = [
    {
      key: 'objectives',
      title: '오브젝트 · 포탑 기여도',
      primaryLabel: role === 'JUG' ? '경기당 오브젝트 딜' : '경기당 포탑 · 오브젝트 딜',
      primaryValue:
        role === 'JUG'
          ? `${player.avgObjectiveDamage.toLocaleString()}`
          : `${(player.avgTurretDamage + player.avgObjectiveDamage).toLocaleString()}`,
      subMetrics: [
        { label: '오브젝트 딜', value: player.avgObjectiveDamage.toLocaleString() },
        { label: '포탑 딜', value: player.avgTurretDamage.toLocaleString() },
        { label: '방패 채굴', value: `${player.avgTurretPlates}개` },
      ],
      verdict: objV.verdict,
      verdictLabel: objV.label,
      commentary:
        objV.verdict === 'weak'
          ? role === 'ADC'
            ? `원딜 포지션 대비 포탑 딜(${player.avgTurretDamage.toLocaleString()})·오브젝트 딜(${player.avgObjectiveDamage.toLocaleString()})이 낮습니다. 한타 승리 후 킬 추격보다 포탑·용 타격을 먼저 챙겨야 합니다.`
            : role === 'JUG'
              ? `정글 기준 오브젝트 딜(${player.avgObjectiveDamage.toLocaleString()})이 기대치(${expectedObjDmg.toLocaleString()}) 아래입니다. 유충·드래곤 첫 타격 타이밍을 앞당겨야 합니다.`
              : `교전 승리 이후 포탑(${player.avgTurretDamage.toLocaleString()})·방패(${player.avgTurretPlates}개) 환전 효율을 높여야 승리로 굳어집니다.`
          : `경기당 오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()} · 포탑 딜 ${player.avgTurretDamage.toLocaleString()}로 ${roleLabel} 역할을 실속 있게 수행 중입니다.`,
    },
    {
      key: 'combat_control',
      title: '교전 제어력 · 한타 생존',
      primaryLabel: role === 'SUP' ? '평균 CC 제어 시간' : '한타 생존율',
      primaryValue:
        role === 'SUP'
          ? `${player.avgCcSeconds}초`
          : `${player.avgTeamfightSurvivalRate}%`,
      subMetrics: [
        { label: 'CC 시간', value: `${player.avgCcSeconds}초` },
        { label: '피해 경감', value: player.avgDamageMitigated.toLocaleString() },
        { label: '한타 생존율', value: `${player.avgTeamfightSurvivalRate}%` },
      ],
      verdict: combatV.verdict,
      verdictLabel: combatV.label,
      commentary:
        combatV.verdict === 'weak'
          ? role === 'ADC' || role === 'MID'
            ? `핵심 딜러인데 한타 생존율이 ${player.avgTeamfightSurvivalRate}%로 낮습니다. 상대 진입기 빠지기 전 앞포지션에서 먼저 끊기는 빈도를 줄여야 딜 지속력이 살아납니다.`
            : `CC 시간 ${player.avgCcSeconds}초 · 한타 생존율 ${player.avgTeamfightSurvivalRate}%로 아군 진영 보호 및 선진입 효율 보강이 필요합니다.`
          : `한타 생존율 ${player.avgTeamfightSurvivalRate}% · CC ${player.avgCcSeconds}초 · 피해 경감 ${player.avgDamageMitigated.toLocaleString()}로 교전 안정감이 확보되어 있습니다.`,
    },
    {
      key: 'tempo',
      title: '성장 템포 · 자원 관리',
      primaryLabel: role === 'SUP' ? '귀환 지연 (1,300G+)' : '분당 CS (CSPM)',
      primaryValue:
        role === 'SUP'
          ? `${player.avgGoldHoardMinutes}분`
          : `${player.avgCspm}`,
      subMetrics: [
        { label: '분당 골드', value: `${player.avgGpm}G` },
        { label: '15분 경험치', value: `${formatSigned(player.avgXpDiff15)}` },
        { label: '귀환 지연', value: `${player.avgGoldHoardMinutes}분` },
      ],
      verdict: tempoV.verdict,
      verdictLabel: tempoV.label,
      commentary:
        tempoV.verdict === 'weak'
          ? role === 'SUP'
            ? `1,300G+ 귀환 지연이 ${player.avgGoldHoardMinutes}분입니다. 시야석·신발·제어와드 보충 귀환 타이밍을 한 박자 앞당겨야 합니다.`
            : `${roleLabel} 평균 CSPM ${player.avgCspm}(권장 ${expectedCspm}+) · 귀환 지연 ${player.avgGoldHoardMinutes}분으로 중반 코어 템포가 늦어집니다. 사이드 웨이브 수급과 1,300G 즉시 귀환을 습관화해야 합니다.`
          : `분당 ${player.avgGpm}G · CSPM ${player.avgCspm} · 15분 경험치 ${formatSigned(player.avgXpDiff15)}로 안정적인 성장 곡선을 유지 중입니다.`,
    },
    {
      key: 'laning_impact',
      title: '라인전 1:1 임팩트',
      primaryLabel: '10분 골드 격차',
      primaryValue: `${formatSigned(player.avgGoldDiff10)}G`,
      subMetrics: [
        { label: '10분 CS', value: `${formatSigned(player.avgCsDiff10, 1)}` },
        { label: '솔로킬', value: `${player.avgSoloKills}회` },
        { label: '선취점 관여', value: `${player.firstBloodRate}%` },
      ],
      verdict: laneV.verdict,
      verdictLabel: laneV.label,
      commentary:
        laneV.verdict === 'weak'
          ? `10분 평균 ${formatSigned(player.avgGoldDiff10)}G · CS ${formatSigned(player.avgCsDiff10, 1)}로 초반 10분부터 주도권을 내주는 빈도가 높습니다. 1~5레벨 무리한 딜교환보다 웨이브 손실 차단이 우선입니다.`
          : `10분 ${formatSigned(player.avgGoldDiff10)}G · 솔로킬 ${player.avgSoloKills}회 · 퍼블 관여 ${player.firstBloodRate}%로 초반 라인전 압박력이 확실합니다.`,
    },
  ];

  // --- Honest, Individualized, Role-Specific Improvement Priorities (NO generic shared boilerplate!) ---
  const growthCandidates: Array<MemberCoachingPoint & { priority: number }> = [];

  // 1) Personal Win-vs-Loss sharpest drop (unique to THIS player's own matches)
  if (hasW && hasL) {
    const g15Drop = wG15 - lG15;
    const isoSpike = lIso - wIso;
    const preObjSpike = lPreObj - wPreObj;
    const kpDrop = wKp - lKp;

    if (preObjSpike >= 0.5 && lPreObj >= 0.7) {
      growthCandidates.push({
        key: 'ind_wl_preobj',
        category: '승패 분기 · 오브젝트 직전 사망',
        title: `${player.displayName}님 패배 판에서 오브젝트 45초 전 데스가 급증(${wPreObj}→${lPreObj}회)`,
        evidence: `승리 판 ${wPreObj}회 vs 패배 판 ${lPreObj}회 · ${roleLabel} 핵심 타이밍 이탈`,
        potentialMessage: `이긴 판에서는 오브젝트 직전 자리를 지켰지만, 진 판에서는 용·바론 직전에 먼저 끊기며 4:5 한타를 강요했습니다. 60초 카운트다운이 뜨면 사이드 파밍·시야 단독 확인을 즉시 중단해야 합니다.`,
        nextStepAction: {
          metricKey: 'fatal_deaths',
          difficulty: 'medium',
          title: `${player.displayName} 오브젝트 45초 전 사망 ${lPreObj}→0.2회 이하로 차단`,
          currentValue: `패배 판 ${lPreObj}회`,
          goalValue: '경기당 0.2회 이하',
          howToExecute: '오브젝트 60초 전에는 무조건 본대와 합류해 단독 전진을 멈춥니다.',
        },
        priority: 102 + preObjSpike * 20,
      });
    } else if (g15Drop >= 650 && lG15 <= -350) {
      growthCandidates.push({
        key: 'ind_wl_lane_collapse',
        category: `${roleLabel} 라인전 기복 · 초반 붕괴`,
        title: `패배 판 초반 15분 격차가 ${formatSigned(lG15)}G(CS ${formatSigned(lCs15, 1)})까지 크게 무너짐`,
        evidence: `승리 판 15분 ${formatSigned(wG15)}G vs 패배 판 ${formatSigned(lG15)}G (격차 ${g15Drop}G)`,
        potentialMessage: `유리한 매치업에서는 확실히 리드하지만, 불리한 상대를 만났을 때 손실을 최소화하지 못하고 15분 만에 격차가 벌어집니다. 밀리는 판에서는 킬각 대신 타워 앞 경험치·CS 유지로 데스를 끊는 운영이 시급합니다.`,
        nextStepAction: {
          metricKey: 'lane_diff_15',
          difficulty: 'medium',
          title: `${player.displayName} 불리한 매치업 15분 골드 손실 -400G 이내 방어`,
          currentValue: `패배 판 ${formatSigned(lG15)}G`,
          goalValue: '불리 시 -400G 이내 방어',
          howToExecute: '초반 1데스 이후 맞딜을 중단하고 정글 반대편 턴을 기다리며 웨이브만 수급합니다.',
        },
        priority: 98 + Math.min(25, g15Drop / 60),
      });
    } else if (isoSpike >= 0.8 && lIso >= 1.4) {
      const topZone = topDeathZones[0];
      growthCandidates.push({
        key: 'ind_wl_iso_spike',
        category: '승패 분기 · 단독 고립사 급증',
        title: `패배 판 단독 고립사 ${lIso}회${topZone ? ` (특히 '${topZone.zoneLabel}' 반복)` : ''}`,
        evidence: `승리 판 ${wIso}회 vs 패배 판 ${lIso}회 · 전체 데스 중 고립사 ${player.isolatedDeathRate}%`,
        potentialMessage: `${player.displayName}님은 불리할 때 혼자 라인을 밀거나 어두운 구역에 들어갔다 잘리는 패턴이 승패를 직접 가르고 있습니다.${topZone ? ` 특히 '${topZone.zoneLabel}' 구역에서 ${topZone.count}회 사망이 집중됐습니다.` : ''}`,
        nextStepAction: {
          metricKey: 'fatal_deaths',
          difficulty: 'medium',
          title: `${player.displayName} '${topZone?.zoneLabel || '사이드'}' 단독 고립사 1회 이하 제한`,
          currentValue: `패배 판 ${lIso}회`,
          goalValue: '경기당 1.0회 이하',
          howToExecute: '상대 핵심 2명이 미니맵에서 사라지면 웨이브 1개를 포기하고 2차 포탑 선까지 후퇴합니다.',
        },
        priority: 97 + isoSpike * 15,
      });
    } else if (kpDrop >= 12 && lKp < 52) {
      growthCandidates.push({
        key: 'ind_wl_kp_drop',
        category: `${roleLabel} 합류 단절 · 팀 교전 누락`,
        title: `패배 판 킬 관여율이 ${wKp}%→${lKp}%로 급락하며 팀 교전에서 이탈`,
        evidence: `승리 판 KP ${wKp}% vs 패배 판 KP ${lKp}% (차이 -${kpDrop}%p)`,
        potentialMessage: `이길 때는 팀 교전 중심에 서지만, 밀리는 판에서는 사이드 파밍이나 늦은 합류로 팀 싸움에 참여하지 못하는 경향이 뚜렷합니다. 2용·전령 타이밍 30초 전 미리 합류 동선을 잡아야 합니다.`,
        nextStepAction: {
          metricKey: 'early_skirmish_join',
          difficulty: 'medium',
          title: `${player.displayName} 불리한 판에서도 주요 교전 KP 58% 이상 유지`,
          currentValue: `패배 판 KP ${lKp}%`,
          goalValue: 'KP 58% 이상',
          howToExecute: '오브젝트 40초 전 사이드 웨이브를 끝까지 밀지 말고 본대 합류 핑에 맞춰 이동합니다.',
        },
        priority: 93 + kpDrop * 0.8,
      });
    }
  }

  // 2) Role-Specific Real-Metric Weaknesses (Tailored strictly to TOP / JUG / MID / ADC / SUP)
  if (role === 'ADC') {
    if (player.avgTeamfightSurvivalRate < 54 || player.avgDeaths >= 5.2) {
      growthCandidates.push({
        key: 'role_adc_survival',
        category: '원딜 핵심 · 한타 생존율 부족',
        title: `원딜 한타 생존율 ${player.avgTeamfightSurvivalRate}% · 평균 ${player.avgDeaths}데스로 딜 유지력 급감`,
        evidence: `한타 생존율 ${player.avgTeamfightSurvivalRate}% · 아쉬운 데스 ${player.avgCostlyDeaths}회 · 유효 딜 ${player.avgEffectiveDamageRatio}%`,
        potentialMessage: `원딜은 끝까지 살아남아 후반 포탑·바론 딜을 넣어야 합니다. 상대 암살자·이니시에이터 핵심 스킬이 빠지기 전 사거리 안으로 먼저 진입하는 습관을 반드시 고쳐야 합니다.`,
        nextStepAction: {
          metricKey: 'fatal_deaths',
          difficulty: 'medium',
          title: `${player.displayName}(원딜) 한타 생존율 60%+ · 평균 데스 4회 이하`,
          currentValue: `생존율 ${player.avgTeamfightSurvivalRate}% (${player.avgDeaths}데스)`,
          goalValue: '생존율 60%+ / 4데스 이하',
          howToExecute: '교전 개시 후 2초 동안 상대 주요 CC·돌진기가 빠진 것을 확인한 뒤 앞무빙합니다.',
        },
        priority: 95 + (55 - player.avgTeamfightSurvivalRate),
      });
    }
    if (player.avgCspm > 0 && player.avgCspm < 6.7) {
      growthCandidates.push({
        key: 'role_adc_cspm',
        category: '원딜 성장 템포 · CS 수급 부족',
        title: `원딜 분당 CS ${player.avgCspm}(권장 7.2+)로 2~3코어 타이밍이 지연됨`,
        evidence: `CSPM ${player.avgCspm} · GPM ${player.avgGpm}G · 귀환 지연 ${player.avgGoldHoardMinutes}분`,
        potentialMessage: `교전 합류 이후 미드 웨이브와 정글 캠프 수급이 끊기면서 원딜 핵심 파워 스파이크가 늦어집니다. 15분 이후 미드 라인 정리 → 오브젝트 합류 루틴을 고정해야 합니다.`,
        nextStepAction: {
          metricKey: 'core_and_gold_hoard',
          difficulty: 'easy',
          title: `${player.displayName}(원딜) 분당 CS 7.2+ 및 1,300G 즉시 귀환`,
          currentValue: `CSPM ${player.avgCspm}`,
          goalValue: 'CSPM 7.2 이상',
          howToExecute: '바텀 1차 철거 직후 미드로 스왑해 대포 웨이브를 놓치지 않고 1,300G마다 즉시 귀환합니다.',
        },
        priority: 90 + (7.2 - player.avgCspm) * 14,
      });
    }
    if (player.avgTurretDamage > 0 && player.avgTurretDamage < 2600) {
      growthCandidates.push({
        key: 'role_adc_turret',
        category: '원딜 운영 · 포탑 철거 전환 부족',
        title: `원딜 평균 포탑 딜 ${player.avgTurretDamage.toLocaleString()}로 교전 승리 후 철거 전환이 약함`,
        evidence: `포탑 딜 ${player.avgTurretDamage.toLocaleString()} (권장 3,500+) · 방패 ${player.avgTurretPlates}개`,
        potentialMessage: `킬을 낸 직후 추격전이나 귀환에 시간을 쓰면서 포탑 압박이 부족합니다. 원딜이 살아남은 교전 직후에는 반드시 미드/사이드 포탑 1개 이상을 깎는 콜을 먼저 외쳐야 합니다.`,
        nextStepAction: {
          metricKey: 'lead_conversion_throw',
          difficulty: 'easy',
          title: `${player.displayName}(원딜) 교전 승리 직후 포탑 딜 3,500+ 확보`,
          currentValue: `포탑 딜 ${player.avgTurretDamage.toLocaleString()}`,
          goalValue: '경기당 3,500 이상',
          howToExecute: '한타 승리 직후 남은 적 1명 추격 대신 가장 가까운 포탑 타격을 최우선 콜합니다.',
        },
        priority: 86,
      });
    }
  } else if (role === 'SUP') {
    if (player.avgControlWards < 4.2 || player.avgVspm < 1.35) {
      growthCandidates.push({
        key: 'role_sup_vision',
        category: '서폿 핵심 · 시야 장악력 부족',
        title: `서폿 제어와드 ${player.avgControlWards}개 · VSPM ${player.avgVspm}로 시야 선점이 부족함`,
        evidence: `제어와드 ${player.avgControlWards}개(서폿 권장 5.0+) · VSPM ${player.avgVspm} · 와드 제거 ${player.avgWardsCleared}개`,
        potentialMessage: `서폿의 시야 장악이 밀리면 팀 전체의 오브젝트 진입 난이도가 급상승합니다. 귀환마다 제어와드 2개를 상시 구비하고 오브젝트 60초 전에 정글러와 동반 시야 장악을 선행해야 합니다.`,
        nextStepAction: {
          metricKey: 'vision_habits',
          difficulty: 'easy',
          title: `${player.displayName}(서폿) 경기당 제어와드 5개+ · VSPM 1.5+`,
          currentValue: `제어와드 ${player.avgControlWards}개 / VSPM ${player.avgVspm}`,
          goalValue: '제어와드 5개+ / VSPM 1.5+',
          howToExecute: '시야석 완성 직후 렌즈 교체하고 매 귀환마다 제어와드 2개를 유지합니다.',
        },
        priority: 96 + (5 - player.avgControlWards) * 8,
      });
    }
    if (player.avgCostlyDeaths >= 2.2 || player.avgIsolatedDeaths >= 1.2) {
      growthCandidates.push({
        key: 'role_sup_facecheck',
        category: '서폿 생존 · 단독 시야 페이스체크 사망',
        title: `서폿 교환 없는 아쉬운 데스 ${player.avgCostlyDeaths}회 · 고립사 ${player.avgIsolatedDeaths}회`,
        evidence: `아쉬운 데스 ${player.avgCostlyDeaths}회 · 고립사 ${player.avgIsolatedDeaths}회 · 가치 데스 ${player.valueDeathRate}%`,
        potentialMessage: `서폿이 와드를 박으려다 혼자 어두운 부시에 들어가 끊기면 팀의 이니시·시야 축이 동시에 사라집니다. 정글·미드 1명과 동행하지 않으면 강가 부시에 단독 진입하지 말아야 합니다.`,
        nextStepAction: {
          metricKey: 'fatal_deaths',
          difficulty: 'medium',
          title: `${player.displayName}(서폿) 정글 동반 시야 장악으로 고립사 0.8회 이하`,
          currentValue: `고립사 ${player.avgIsolatedDeaths}회 / 아쉬운 데스 ${player.avgCostlyDeaths}회`,
          goalValue: '고립사 0.8회 이하',
          howToExecute: '어두운 강가 와딩 전 "정글 같이 시야 뚫자" 콜을 먼저 띄우고 동반 이동합니다.',
        },
        priority: 92 + player.avgCostlyDeaths * 8,
      });
    }
  } else if (role === 'JUG') {
    if (player.avgObjectiveDamage > 0 && player.avgObjectiveDamage < 14000) {
      growthCandidates.push({
        key: 'role_jug_obj',
        category: '정글 핵심 · 오브젝트 주도권 부족',
        title: `정글 오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()}(권장 16,000+)로 오브젝트 설계 약함`,
        evidence: `오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()} · 오브젝트 직전 데스 ${player.avgPreObjectiveDeaths}회`,
        potentialMessage: `자유랭크에서 정글러의 오브젝트 주도권이 약해지면 강사이드 우위가 승리로 환전되지 않습니다. 유리한 라인 웨이브가 박히는 타이밍에 유충·용 첫 타격을 과감하게 콜해야 합니다.`,
        nextStepAction: {
          metricKey: 'objective_vision_60s',
          difficulty: 'medium',
          title: `${player.displayName}(정글) 유충·드래곤 60초 전 동선 설계로 오브젝트 딜 16,000+`,
          currentValue: `오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()}`,
          goalValue: '16,000+ 및 60초 전 합류',
          howToExecute: '첫 유충(6분)·드래곤 생성 60초 전 강사이드 쪽 캠프를 비우고 선시야를 잡습니다.',
        },
        priority: 95,
      });
    }
    if (player.avgKp < 58) {
      growthCandidates.push({
        key: 'role_jug_kp',
        category: '정글 영향력 · 교전 관여율 저조',
        title: `정글 킬 관여율 ${player.avgKp}%로 초반·중반 팀 교전 개입이 부족함`,
        evidence: `KP ${player.avgKp}% (정글 권장 62%+) · 퍼블 관여율 ${player.firstBloodRate}%`,
        potentialMessage: `풀캠프 위주로 돌다 팀 소규모 교전 타이밍을 놓치는 구간이 보입니다. 강사이드 웨이브가 밀릴 때 캠프 1개를 미루고 먼저 커버·다이브 각을 열어줘야 합니다.`,
        nextStepAction: {
          metricKey: 'early_skirmish_join',
          difficulty: 'medium',
          title: `${player.displayName}(정글) 15분 전 교전 합류 강화로 KP 62%+ 달성`,
          currentValue: `KP ${player.avgKp}%`,
          goalValue: 'KP 62% 이상',
          howToExecute: '강사이드 라인전 주도권이 보이면 바로 캠프를 끊고 강가·다이브 턴을 맞춥니다.',
        },
        priority: 91 + (62 - player.avgKp),
      });
    }
  } else {
    // TOP or MID
    if (player.avgGoldDiff15 < -180 || player.avgCsDiff15 < -4) {
      growthCandidates.push({
        key: 'role_solo_lane',
        category: `${roleLabel} 라인전 · 초반 15분 열세`,
        title: `${roleLabel} 15분 평균 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)}로 초반 주도권 열세`,
        evidence: `10분 ${formatSigned(player.avgGoldDiff10)}G → 15분 ${formatSigned(player.avgGoldDiff15)}G · CSPM ${player.avgCspm}`,
        potentialMessage: `초반 라인전에서 밀린 상태로 중반에 들어가면 팀이 강사이드 운영을 설계하기 어렵습니다. 상대가 강한 매치업에서는 킬 욕심을 버리고 10분 CS 손실을 -5개 이내로 묶는 것이 최우선입니다.`,
        nextStepAction: {
          metricKey: 'lane_diff_15',
          difficulty: 'medium',
          title: `${player.displayName}(${roleLabel}) 15분 맞라이너 CS 격차 -3 이내 유지`,
          currentValue: `15분 ${formatSigned(player.avgGoldDiff15)}G / CS ${formatSigned(player.avgCsDiff15, 1)}`,
          goalValue: '15분 0G / CS -3 이내',
          howToExecute: '초반 웨이브 관리와 귀환 타이밍(대포 웨이브 후 귀환)으로 불필요한 CS 손실을 차단합니다.',
        },
        priority: 94 + Math.min(20, Math.abs(player.avgGoldDiff15) / 50),
      });
    }
    if (player.avgEffectiveDamageRatio < 52 && player.avgDamagePerGold < 1.0) {
      growthCandidates.push({
        key: 'role_solo_effdmg',
        category: `${roleLabel} 딜 효율 · 킬 결정력 보강`,
        title: `골드 대비 딜 효율 ${player.avgDamagePerGold}x · 킬 직결 유효 딜 ${player.avgEffectiveDamageRatio}%로 낮음`,
        evidence: `딜 효율 ${player.avgDamagePerGold}x · 유효 딜 ${player.avgEffectiveDamageRatio}% · KP ${player.avgKp}%`,
        potentialMessage: `성장 골드 대비 실제 킬로 이어지는 교전 임팩트가 부족합니다. 사이드에서 단순 딜교환만 반복하기보다 아군 CC·이니시 타이밍에 핵심 딜러를 노리는 합류각을 잡아야 합니다.`,
        nextStepAction: {
          metricKey: 'gold_efficiency_kp',
          difficulty: 'medium',
          title: `${player.displayName}(${roleLabel}) 한타 타겟 집중으로 유효 딜 56%+ · 효율 1.05x+`,
          currentValue: `유효 딜 ${player.avgEffectiveDamageRatio}% (${player.avgDamagePerGold}x)`,
          goalValue: '유효 딜 56%+ / 1.05x+',
          howToExecute: '중반 오브젝트 한타에서 아군 1순위 포커싱 대상에 스킬 콤보를 집중합니다.',
        },
        priority: 89,
      });
    }
  }

  // 3) Personal Weak Champion Trap (unique to THIS player's champ pool)
  const strugglingChamp = player.champions.find((c) => c.games >= 2 && c.winRate <= 35);
  if (strugglingChamp) {
    growthCandidates.push({
      key: `ind_weak_champ_${strugglingChamp.championName}`,
      category: '챔피언 풀 점검 · 저승률 픽',
      title: `${strugglingChamp.championName} 선택 시 승률 ${strugglingChamp.winRate}% (${strugglingChamp.games}판 · KDA ${strugglingChamp.kda})로 고전 중`,
      evidence: `${strugglingChamp.championName} ${strugglingChamp.games}전 ${strugglingChamp.wins}승 (${strugglingChamp.winRate}%)`,
      potentialMessage: `자유랭크 팀 조합과 맞지 않거나 숙련도 리스크가 수치로 드러난 픽입니다. 승률이 검증된 주력 픽 위주로 좁히고, 해당 픽은 확실한 후픽 카운터 구도에서만 꺼내는 것이 승률에 유리합니다.`,
      nextStepAction: {
        metricKey: 'champ_pool_synergy',
        difficulty: 'easy',
        title: `${player.displayName} 자유랭크 주력 2~3챔프 집중 (${strugglingChamp.championName} 후픽 제한)`,
        currentValue: `${strugglingChamp.championName} 승률 ${strugglingChamp.winRate}%`,
        goalValue: '검증된 주력 픽 위주 밴픽',
        howToExecute: '선픽 상황에서는 팀 조합 안정성이 검증된 고승률 주력 챔피언을 우선 선택합니다.',
      },
      priority: 87 + (strugglingChamp.games * 4),
    });
  }

  // 4) Personal Gold Hoarding or Control Ward Gap (only when genuinely problematic for THIS player)
  if (player.avgGoldHoardMinutes >= 2.6) {
    growthCandidates.push({
      key: 'ind_gold_hoard',
      category: '성장 템포 · 귀환 타이밍 지연',
      title: `1,300G+ 보유한 채 귀환을 미루는 시간이 평균 ${player.avgGoldHoardMinutes}분으로 길음`,
      evidence: `1,300G+ 귀환 지연 ${player.avgGoldHoardMinutes}분 (권장 1.5분 이하) · 1코어 ${formatSecToMinSec(player.avgFirstCoreSec)}`,
      potentialMessage: `골드를 들고 라인에 남아 있다가 상대 코어 완성 타이밍에 교전 손해를 보는 패턴입니다. 1,300G 이상 모였거나 오브젝트 70초 전이면 미련 없이 귀환해 아이템 격차로 싸워야 합니다.`,
      nextStepAction: {
        metricKey: 'core_and_gold_hoard',
        difficulty: 'easy',
        title: `${player.displayName} 1,300G+ 귀환 지연 ${player.avgGoldHoardMinutes}분→1.5분 이하 단축`,
        currentValue: `경기당 ${player.avgGoldHoardMinutes}분`,
        goalValue: '경기당 1.5분 이하',
        howToExecute: '1,300G 확보 또는 오브젝트 70초 전 대포 웨이브 정리 직후 즉시 귀환합니다.',
      },
      priority: 85 + player.avgGoldHoardMinutes * 5,
    });
  }

  if (player.avgControlWards < player.expectedControlWards - 0.6) {
    const targetCw = Number(Math.max(player.expectedControlWards, player.avgControlWards + 1).toFixed(1));
    growthCandidates.push({
      key: 'ind_cw_gap',
      category: `${roleLabel} 시야 투자 부족`,
      title: `${roleLabel} 권장(${player.expectedControlWards}개) 대비 제어와드가 ${player.avgControlWards}개로 부족`,
      evidence: `현재 경기당 ${player.avgControlWards}개 (권장 대비 -${(player.expectedControlWards - player.avgControlWards).toFixed(1)}개)`,
      potentialMessage: `본인 포지션의 기본 시야 몫이 비면 정글·서폿에게 시야 부담이 쏠리고 본인도 갱킹·매복에 노출됩니다. 귀환 시 75G를 남겨 제어와드 1개를 챙기는 것만으로 데스가 바로 줄어듭니다.`,
      nextStepAction: {
        metricKey: 'vision_habits',
        difficulty: 'easy',
        title: `${player.displayName}(${roleLabel}) 경기당 제어와드 ${targetCw}개 챙기기`,
        currentValue: `경기당 ${player.avgControlWards}개`,
        goalValue: `경기당 ${targetCw}개 이상`,
        howToExecute: '첫 코어 전후와 오브젝트 1분 전 귀환마다 제어와드 1개를 필수로 구매합니다.',
      },
      priority: 82 + (player.expectedControlWards - player.avgControlWards) * 8,
    });
  }

  // Fallback only if genuinely strong everywhere: pinpoint the exact lowest radar axis with real numbers
  if (growthCandidates.length < 2) {
    const topZone = topDeathZones[0];
    growthCandidates.push({
      key: 'ind_lowest_axis_refine',
      category: `최저 지표 보강 · ${lowestAxis.axis}`,
      title: `본인 5대 지표 중 가장 낮은 '${lowestAxis.axis}(${lowestAxis.playerScore}점)' 집중 보강 필요`,
      evidence: `${lowestAxis.axis} ${lowestAxis.playerScore}점 (팀 평균 ${lowestAxis.teamAvgScore}점 · ${lowestAxis.rawLabel})${topZone ? ` · 최다 사망 '${topZone.zoneLabel}'` : ''}`,
      potentialMessage: `전반적인 기본 지표는 준수하지만 '${lowestAxis.axis}' 구간이 본인 데이터 중 가장 큰 약점입니다. 이 영역만 팀 평균 이상으로 끌어올리면 승률 변동폭이 크게 줄어듭니다.`,
      nextStepAction: {
        metricKey: 'early_skirmish_join',
        difficulty: 'medium',
        title: `${player.displayName} '${lowestAxis.axis}' 지표 팀 평균 이상으로 끌어올리기`,
        currentValue: `${lowestAxis.rawLabel}`,
        goalValue: `${lowestAxis.axis} 70점+ 달성`,
        howToExecute: topZone
          ? `'${topZone.zoneLabel}' 구역 진입 전 시야 확인과 ${lowestAxis.axis} 중심 플레이를 의식합니다.`
          : `경기 전 ${lowestAxis.axis} 목표 수치를 정해두고 15분마다 체크합니다.`,
      },
      priority: 72,
    });
  }

  const growthOpportunities: MemberCoachingPoint[] = growthCandidates
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3)
    .map(({ priority: _p, ...rest }) => rest);

  // Honest Win vs Loss comparison table
  const winLossRows: MemberWinLossCompareRow[] = [
    {
      label: '평균 KDA',
      winValue: hasW ? String(wKda) : '-',
      lossValue: hasL ? String(lKda) : '-',
      insight:
        hasW && hasL
          ? wKda >= lKda + 1.2
            ? `패배 판 KDA가 ${lKda}까지 급락 — 불리할 때 데스 관리가 핵심 과제`
            : '승패 간 KDA 편차가 작음'
          : '승패 표본 누적 중',
    },
    {
      label: '15분 맞라이너 골드',
      winValue: hasW ? `${formatSigned(wG15)}G` : '-',
      lossValue: hasL ? `${formatSigned(lG15)}G` : '-',
      insight:
        hasW && hasL
          ? wG15 - lG15 >= 500
            ? `패배 판 초반 손실(${formatSigned(lG15)}G)이 승패에 직접 영향`
            : '초반 라인전보다 중반 운영에서 승부가 갈림'
          : '15분 라인전 추이',
    },
    {
      label: '분당 CS (CSPM)',
      winValue: hasW && wCspm > 0 ? String(wCspm) : '-',
      lossValue: hasL && lCspm > 0 ? String(lCspm) : '-',
      insight:
        hasW && hasL && wCspm > 0
          ? wCspm - lCspm >= 0.7
            ? `패배 판 파밍 템포(${lCspm})가 급감 — 중반 웨이브 수급 유지 필요`
            : '승패 무관하게 파밍 템포 유지'
          : '분당 파밍 효율',
    },
    {
      label: '경기당 고립사',
      winValue: hasW ? `${wIso}회` : '-',
      lossValue: hasL ? `${lIso}회` : '-',
      insight:
        hasW && hasL
          ? lIso > wIso + 0.5
            ? `패배 판 고립사가 +${(lIso - wIso).toFixed(1)}회 증가 — 단독 사이드 자제 필수`
            : '포지셔닝 기복이 크지 않음'
          : '단독 고립 데스 빈도',
    },
    {
      label: '오브젝트 45초 전 데스',
      winValue: hasW ? `${wPreObj}회` : '-',
      lossValue: hasL ? `${lPreObj}회` : '-',
      insight:
        hasW && hasL
          ? lPreObj > wPreObj + 0.3
            ? `패배 판에서 용·바론 직전 사망(${lPreObj}회)이 치명타로 작용`
            : '오브젝트 직전 생존은 안정적'
          : '오브젝트 직전 생존력',
    },
    {
      label: '킬 관여율 (KP%)',
      winValue: hasW ? `${wKp}%` : '-',
      lossValue: hasL ? `${lKp}%` : '-',
      insight:
        hasW && hasL
          ? wKp >= lKp + 8
            ? `패배 판 KP가 ${lKp}%로 하락 — 불리할수록 본대 합류 속도 개선 필요`
            : '교전 합류 비중이 일정함'
          : '팀 교전 참여 비중',
    },
  ];

  const winFormula = hasW
    ? `${player.displayName}님은 이긴 판에서 15분 ${formatSigned(wG15)}G · KP ${wKp}% · 고립사 ${wIso}회로 ${roleLabel} 역할을 확실히 수행했습니다.`
    : `승리 표본이 쌓이면 ${player.displayName}님의 승리 공식이 자동으로 도출됩니다.`;

  const reboundCue =
    hasL && hasW
      ? growthOpportunities[0]
        ? `패배 판 반등을 위해 가장 먼저 고쳐야 할 점은 '${growthOpportunities[0].title}'입니다. (${growthOpportunities[0].evidence})`
        : `패배 판의 고립사(${lIso}회)와 15분 격차(${formatSigned(lG15)}G)를 승리 판 수준으로 좁히는 것이 핵심입니다.`
      : `${growthOpportunities[0]?.title || `${lowestAxis.axis} 보강`}을 최우선 과제로 잡고 다음 5경기를 점검해 보세요.`;

  // Honest per-match diagnostic notes (clear cause on losses, real credit on wins)
  const recentLogs: MemberRecentMatchLog[] = memberMatchEntries.slice(0, 12).map(({ match, me }) => {
    let growthNote = '';
    if (match.win) {
      if (me.goldDiff15 >= 600) {
        growthNote = `15분 ${formatSigned(me.goldDiff15)}G 주도권 확보 · 팀 스노우볼 견인`;
      } else if (me.killParticipation >= 70 && me.isolatedDeaths === 0) {
        growthNote = `KP ${me.killParticipation}% · 고립사 0회로 안정적인 교전 캐리`;
      } else if ((me.damageDealtToObjectives ?? 0) >= 15000 || (me.damageDealtToTurrets ?? 0) >= 4500) {
        growthNote = `오브젝트·포탑 철거 기여가 돋보인 실속 승리`;
      } else if (me.preObjectiveDeaths >= 1 || me.isolatedDeaths >= 2) {
        growthNote = `승리했으나 고립사 ${me.isolatedDeaths}회·오브젝트 전 데스 ${me.preObjectiveDeaths}회는 보완 필요`;
      } else {
        growthNote = `유효 딜 ${me.effectiveDamageRatio ?? 55}% · ${ROLE_LABELS[me.role]} 역할 안정 수행`;
      }
    } else {
      const issues: string[] = [];
      if (me.goldDiff15 <= -500) issues.push(`15분 ${formatSigned(me.goldDiff15)}G 열세`);
      if (me.preObjectiveDeaths >= 1) issues.push(`오브젝트 직전 ${me.preObjectiveDeaths}데스`);
      if (me.isolatedDeaths >= 2) issues.push(`고립사 ${me.isolatedDeaths}회`);
      if (me.goldHoardMinutes >= 3) issues.push(`귀환 지연 ${me.goldHoardMinutes}분`);
      if (me.controlWardsBought < Math.floor(ROLE_CW_TARGETS[me.role] || 2)) {
        issues.push(`제어와드 ${me.controlWardsBought}개 부족`);
      }
      if (issues.length > 0) {
        growthNote = `개선 필요: ${issues.slice(0, 3).join(' · ')}`;
      } else if (me.goldDiff15 >= 300) {
        growthNote = `초반 ${formatSigned(me.goldDiff15)}G 우위였으나 중반 이후 팀 합류·마무리 전환 실패`;
      } else {
        growthNote = `KP ${me.killParticipation}% · 딜 효율 ${me.damagePerGoldRatio}x — 교전 영향력 확대 필요`;
      }
    }

    return {
      matchId: match.matchId,
      gameCreation: match.gameCreation,
      gameDurationSec: match.gameDurationSec,
      win: match.win,
      role: me.role,
      championName: me.championName,
      kills: me.kills,
      deaths: me.deaths,
      assists: me.assists,
      goldDiff15: me.goldDiff15,
      csDiff15: me.csDiff15,
      controlWardsBought: me.controlWardsBought,
      isolatedDeaths: me.isolatedDeaths,
      preObjectiveDeaths: me.preObjectiveDeaths,
      goldHoardMinutes: me.goldHoardMinutes,
      damagePerGoldRatio: me.damagePerGoldRatio,
      killParticipation: me.killParticipation,
      growthNote,
    };
  });

  // Meaningful Impact (Productive Sacrifice Deaths & Effective Kill-Conversion Damage)
  const valRate = player.valueDeathRate;
  const effRatio = player.avgEffectiveDamageRatio;

  let valueDeathTitle = '균형 잡힌 교전 데스 비율';
  let valueDeathSummary = `전체 데스(경기당 ${player.avgDeaths}회) 중 ${valRate}%가 아군 킬 교환·오브젝트·포탑 이득으로 이어졌습니다. 교환 없는 아쉬운 데스(${player.avgCostlyDeaths}회)를 줄이는 것이 핵심입니다.`;
  if (valRate >= 48) {
    valueDeathTitle = '단순 데스가 아닌, 팀 이득으로 연결된 가치 있는 희생 비중이 높음';
    valueDeathSummary = `전체 데스의 ${valRate}%(경기당 ${player.avgValueDeaths}회)가 직후 아군 한타 승리·오브젝트 확보·포탑 철거로 이어졌습니다. 표기 데스보다 실제 팀 기여도가 높은 기록입니다.`;
  } else if (player.avgDeaths <= 2.8) {
    valueDeathTitle = '데스 자체를 낮게 통제하는 높은 생존 안정성';
    valueDeathSummary = `경기당 평균 ${player.avgDeaths}데스로 생존력이 안정적이며, 발생한 데스 중 ${valRate}%도 팀 교전 이득과 맞바꾼 데스입니다.`;
  } else if (player.avgCostlyDeaths >= 2.2) {
    valueDeathTitle = `교환 이득 없는 아쉬운 데스(경기당 ${player.avgCostlyDeaths}회) 비중이 높아 즉시 교정 필요`;
    valueDeathSummary = `가치 있는 데스는 ${valRate}%에 그치고, 직후 아군 이득이 없던 단독/선사망 데스가 경기당 ${player.avgCostlyDeaths}회 발생했습니다. 무리한 시야 확인과 단독 사이드 진입을 줄여야 합니다.`;
  }

  let effectiveDamageTitle = '적정 수준의 킬 직결 유효 딜 전환';
  let effectiveDamageSummary = `총 챔피언 피해량 중 약 ${effRatio}%가 실제 킬 처치에 직접 기여했습니다(딜/골드 효율 ${player.avgDamagePerGold}x · KP ${player.avgKp}%).`;
  if (effRatio >= 62) {
    effectiveDamageTitle = '허수 딜 없이 실제 킬로 직결시키는 고순도 유효 딜 결정력';
    effectiveDamageSummary = `전체 딜량의 약 ${effRatio}%가 실제 처치로 이어졌습니다. 단순 견제 딜이 아니라 한타를 끝내는 타겟 집중력이 매우 높습니다.`;
  } else if (role === 'SUP' || player.avgTankShare >= 28) {
    effectiveDamageTitle = '딜량보다 CC 제어·피해 흡수로 팀 화력을 여는 역할 기여';
    effectiveDamageSummary = `유효 딜 ${effRatio}%와 함께 피해 흡수 ${player.avgTankShare}% · CC ${player.avgCcSeconds}초 · KP ${player.avgKp}%로 진영 설계를 담당하고 있습니다.`;
  } else if (effRatio < 50) {
    effectiveDamageTitle = `킬 직결 유효 딜이 ${effRatio}%로 낮아 허수 딜 비중 축소 필요`;
    effectiveDamageSummary = `총 딜량 대비 실제 처치로 이어진 유효 딜이 ${effRatio}%에 머물렀습니다. 의미 없는 원거리 견제보다 아군 CC·이니시에 맞춘 점사 화력 집중이 필요합니다.`;
  }

  if (valRate >= 48 && strengths.length < 3) {
    strengths.unshift({
      key: 'str_meaningful_death',
      category: '의미 있는 희생 · 어그로 가치',
      title: '데스 숫자 이면에 숨은 높은 팀 이득 전환율 (가치 있는 데스)',
      evidence: `의미 있는 데스 비중 ${valRate}% (경기당 ${player.avgValueDeaths}회 이득 교환)`,
      potentialMessage:
        '단순 KDA로 보이지 않는 어그로 분산과 오브젝트·한타 교환 기여가 데이터로 확인됩니다.',
    });
  } else if (effRatio >= 62 && strengths.length < 3) {
    strengths.unshift({
      key: 'str_effective_dmg',
      category: '고순도 유효 딜 결정력',
      title: '허수 포킹이 아닌 실제 처치로 이어지는 높은 킬 직결 딜 비중',
      evidence: `킬 직결 유효 딜 약 ${effRatio}% · 골드 대비 딜 효율 ${player.avgDamagePerGold}x`,
      potentialMessage:
        '단순 딜량 그래프보다 실제 한타를 매듭짓는 결정력이 돋보입니다.',
    });
  }

  // Honest Balanced #1 First-Impression Banner (Strength + #1 Must-Fix side by side)
  const primaryGrowth = growthOpportunities[0];
  const topImprovementTitle = primaryGrowth
    ? `${primaryGrowth.category} · ${primaryGrowth.title}`
    : `${lowestAxis.axis} 집중 보강 필요`;

  let analysisBannerTitle = `데이터 진단 · ${roleLabel} '${topAxis.axis}' 강점 / 최우선 개선 '${primaryGrowth?.category || lowestAxis.axis}'`;
  let analysisBannerSummary = `${player.displayName}님(${roleLabel})은 ${topAxis.axis}(${topAxis.playerScore}점)과 유효 딜 ${effRatio}%·가치 데스 ${valRate}%가 강점인 반면, 데이터상 가장 먼저 고쳐야 할 과제는 "${primaryGrowth?.title || lowestAxis.axis}"입니다.`;

  if (effRatio >= 62 && player.avgDamagePerGold >= 1.05) {
    analysisBannerTitle = `데이터 진단 · ${roleLabel} 고순도 유효 딜(${effRatio}%) 캐리형 · 보완점 '${primaryGrowth?.category || lowestAxis.axis}'`;
  } else if (valRate >= 50 && (role === 'SUP' || role === 'JUG' || player.avgTankShare >= 26)) {
    analysisBannerTitle = `데이터 진단 · ${roleLabel} 가치 데스(${valRate}%) 헌신 설계형 · 보완점 '${primaryGrowth?.category || lowestAxis.axis}'`;
  } else if (player.winRate < 45 && player.games >= 3) {
    analysisBannerTitle = `데이터 진단 · ${roleLabel} 승률 반등 핵심은 '${primaryGrowth?.category || lowestAxis.axis}' 교정`;
    analysisBannerSummary = `최근 ${player.games}경기 승률 ${player.winRate}% 구간에서 강점(${topAxis.axis})은 유지되고 있으나, "${primaryGrowth?.title || lowestAxis.axis}"이(가) 패배 판의 직접 원인으로 확인됩니다.`;
  }

  const growthHeadline = `${player.displayName}님(${roleLabel}) 최우선 개선 과제: ${primaryGrowth?.title || lowestAxis.axis}`;
  const nextBreakthroughLabel = topImprovementTitle;

  return {
    memberKey,
    analysisBannerTitle,
    analysisBannerSummary,
    topImprovementTitle,
    playstyleTitle,
    playstyleSubtitle,
    growthHeadline,
    nextBreakthroughLabel,
    meaningfulImpact: {
      valueDeathRate: valRate,
      avgValueDeaths: player.avgValueDeaths,
      avgCostlyDeaths: player.avgCostlyDeaths,
      avgTotalDeaths: player.avgDeaths,
      effectiveDamageRatio: effRatio,
      valueDeathTitle,
      valueDeathSummary,
      effectiveDamageTitle,
      effectiveDamageSummary,
    },
    coreMetrics,
    radarAxes,
    strengths: strengths.slice(0, 3),
    growthOpportunities,
    winCount: winEntries.length,
    lossCount: lossEntries.length,
    winFormula,
    reboundCue,
    winLossRows,
    topDeathZones,
    recentLogs,
  };
}

function getGoldAtMinute(match: AnalyzedMatch, targetMin: number): number {
  if (!match.goldTimeline || match.goldTimeline.length === 0) {
    return match.goldDiff15;
  }
  let closest = match.goldTimeline[0];
  let bestDist = Math.abs(closest.minute - targetMin);
  for (const pt of match.goldTimeline) {
    const dist = Math.abs(pt.minute - targetMin);
    if (dist < bestDist) {
      closest = pt;
      bestDist = dist;
    }
  }
  return closest.teamGoldDiff;
}

function getMatchTeamImpact(match: AnalyzedMatch): {
  valueDeaths: number;
  totalDeaths: number;
  valueDeathRate: number;
  effectiveDamageRatio: number;
  totalIsolatedDeaths: number;
  totalPreObjDeaths: number;
} {
  let valueDeaths = 0;
  let totalDeaths = 0;
  let effSum = 0;
  let effCount = 0;
  let totalIsolatedDeaths = 0;
  let totalPreObjDeaths = 0;

  for (const p of match.players) {
    const pDeaths = Math.max(0, p.totalDeaths ?? p.deaths ?? 0);
    totalDeaths += pDeaths;
    totalIsolatedDeaths += p.isolatedDeaths || 0;
    totalPreObjDeaths += p.preObjectiveDeaths || 0;
    if (typeof p.valueDeaths === 'number') {
      valueDeaths += p.valueDeaths;
    }
    if (typeof p.effectiveDamageRatio === 'number' && p.effectiveDamageRatio > 0) {
      effSum += p.effectiveDamageRatio;
      effCount += 1;
    }
  }

  if (valueDeaths === 0 && match.deathEvents.length > 0) {
    valueDeaths = match.deathEvents.filter((d) => d.deathQuality === 'value').length;
  }

  const valueDeathRate =
    totalDeaths > 0 ? Math.round((valueDeaths / totalDeaths) * 100) : 0;
  const effectiveDamageRatio = effCount > 0 ? Math.round(effSum / effCount) : 54;

  return {
    valueDeaths,
    totalDeaths,
    valueDeathRate,
    effectiveDamageRatio,
    totalIsolatedDeaths,
    totalPreObjDeaths,
  };
}

export function computeTeamCoachingBriefing(
  matches: AnalyzedMatch[],
  roster: RosterMember[],
  horizon: TeamCoachingHorizon = 'recent5'
): TeamCoachingBriefing {
  const sorted = [...matches].sort((a, b) => b.gameCreation - a.gameCreation);
  const scopedMatches = horizon === 'recent5' ? sorted.slice(0, 5) : sorted;
  const totalFlexMatchCount = sorted.length;
  const analyzedMatchCount = scopedMatches.length;

  const scopedSummary = computeTeamAnalytics(scopedMatches, roster);
  const overallSummary = computeTeamAnalytics(sorted, roster);

  if (analyzedMatchCount === 0) {
    return {
      horizon,
      analyzedMatchCount: 0,
      totalFlexMatchCount: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
      overallWinRate: 0,
      winRateDeltaFromAll: 0,
      avgGoldDiff15: 0,
      objectiveVisionRate: 0,
      objectiveSecureRate: 0,
      teamValueDeathRate: 0,
      teamEffectiveDmgRatio: 0,
      bannerTitle: '데이터 분석 대기 · 자유랭크 경기를 동기화하면 팀 코칭이 시작됩니다',
      bannerSummary:
        '최근 자유랭크 5:5 경기를 불러오면 강사이드·약사이드 운영, 초반 유리/불리 구도별 대처, 시간대별 팀 호흡과 다음 판 보이스 콜 약속 3가지를 자동으로 브리핑합니다.',
      growthDirectionTag: '동기화 대기',
      strengths: [],
      growthPoints: [],
      asymmetry: {
        asymmetricMatchCount: 0,
        totalAnalyzedCount: 0,
        avgLaneSpread15: 0,
        weakSideMatchCount: 0,
        weakSideAvgIsolatedDeaths: 0,
        weakSideValueDeathRate: 0,
        weakSideResilienceScore: 50,
        weakSideHeadline: '약사이드 데이터 대기 중',
        weakSideCoaching: '최근 경기가 쌓이면 상대가 강한 라인을 팀이 어떻게 커버했는지 진단합니다.',
        weakSideVoiceCue: '약사이드 압박 시 타워 허깅 + 반대편 오브젝트/포탑 교환 콜',
        strongSideMatchCount: 0,
        strongSideObjVisionRate: 0,
        strongSideObjSecureRate: 0,
        strongSideConversionScore: 50,
        strongSideHeadline: '강사이드 데이터 대기 중',
        strongSideCoaching: '최근 경기가 쌓이면 유리한 라인의 주도권을 오브젝트로 전환한 효율을 진단합니다.',
        strongSideVoiceCue: '강사이드 라인전 우위 시 14분 전 유충·전령·첫 용 선시야 합류 콜',
        matchSnapshots: [],
      },
      gameState: {
        aheadCount: 0,
        aheadWins: 0,
        aheadWinRate: 0,
        aheadThrowCount: 0,
        aheadAvgPreObjDeaths: 0,
        aheadObjSecureRate: 0,
        aheadHeadline: '유리한 출발 표본 대기',
        aheadStrength: '초반 리드 경기 기록이 쌓이면 굳히기 강점을 진단합니다.',
        aheadGrowthPoint: '오브젝트 60초 전 시야 선점과 합류 템포가 핵심입니다.',
        aheadPlaybook: '유리할수록 오브젝트 60초 전 3인 시야 장악 → 단독 전진 금지',
        behindCount: 0,
        behindWins: 0,
        behindWinRate: 0,
        behindAvgGoldSwing15to25: 0,
        behindValueDeathRate: 0,
        behindEffectiveDmgRatio: 0,
        behindAvgIsolatedDeaths: 0,
        behindHeadline: '불리한 출발 표본 대기',
        behindStrength: '강팀 상대 열세 경기 기록이 쌓이면 버티기·역전 잠재력을 분석합니다.',
        behindGrowthPoint: '2차 포탑 시야선 유지와 한타 화력 집중이 역전의 열쇠입니다.',
        behindPlaybook: '불리할수록 사이드 단독 푸시 중단 → 시야 방어선에서 상대 진입 받아치기',
      },
      phases: [],
      voiceCallPromises: [],
      recentMatches: [],
      winLossAnalysis: scopedSummary.winLossAnalysis,
    };
  }

  const wins = scopedSummary.wins;
  const losses = analyzedMatchCount - wins;
  const winRate = scopedSummary.winRate;
  const overallWinRate = overallSummary.winRate;
  const winRateDeltaFromAll = Math.round((winRate - overallWinRate) * 10) / 10;

  // Aggregate meaningful impact & per-match snapshots
  let teamValDeathsSum = 0;
  let teamTotDeathsSum = 0;
  let teamEffRatioSum = 0;
  let teamIsoDeathsSum = 0;
  let teamPreObjDeathsSum = 0;

  let laneSpreadSum = 0;
  let asymmetricMatchCount = 0;

  let weakSideMatchCount = 0;
  let weakSideIsoSum = 0;
  let weakSideValSum = 0;
  let weakSideTotDeathsSum = 0;

  let strongSideMatchCount = 0;
  let strongSideObjWinTotal = 0;
  let strongSideObjWinPrep = 0;
  let strongSideObjSecured = 0;

  const matchSnapshots: TeamMatchSnapshot[] = scopedMatches.map((m) => {
    const impact = getMatchTeamImpact(m);
    teamValDeathsSum += impact.valueDeaths;
    teamTotDeathsSum += impact.totalDeaths;
    teamEffRatioSum += impact.effectiveDamageRatio;
    teamIsoDeathsSum += impact.totalIsolatedDeaths;
    teamPreObjDeathsSum += impact.totalPreObjDeaths;

    const sortedByLaneGold = [...m.players].sort((a, b) => b.goldDiff15 - a.goldDiff15);
    const strongPlayer = sortedByLaneGold[0] || null;
    const weakPlayer = sortedByLaneGold[sortedByLaneGold.length - 1] || null;
    const strongGold15 = strongPlayer ? Math.round(strongPlayer.goldDiff15) : 0;
    const weakGold15 = weakPlayer ? Math.round(weakPlayer.goldDiff15) : 0;
    const laneSpread15 = strongPlayer && weakPlayer ? strongGold15 - weakGold15 : 0;
    const isAsymmetric =
      laneSpread15 >= 1100 || (strongGold15 >= 500 && weakGold15 <= -500);

    laneSpreadSum += laneSpread15;
    if (isAsymmetric) asymmetricMatchCount += 1;

    if (weakPlayer && weakGold15 <= -350) {
      weakSideMatchCount += 1;
      weakSideIsoSum += weakPlayer.isolatedDeaths || 0;
      const wpDeaths = Math.max(0, weakPlayer.totalDeaths ?? weakPlayer.deaths ?? 0);
      weakSideTotDeathsSum += wpDeaths;
      weakSideValSum += weakPlayer.valueDeaths ?? 0;
    }

    const objTotal = m.objectiveWindows.length;
    const objSecured = m.objectiveWindows.filter((o) => o.securedByUs).length;
    const objPrep = m.objectiveWindows.filter(
      (o) => o.allyWardsPlaced60s + o.allyWardsCleared60s >= 2
    ).length;
    const objectiveSecureRate =
      objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : 0;

    if (strongPlayer && strongGold15 >= 350) {
      strongSideMatchCount += 1;
      strongSideObjWinTotal += objTotal;
      strongSideObjWinPrep += objPrep;
      strongSideObjSecured += objSecured;
    }

    const startState: 'ahead' | 'behind' = m.goldDiff15 >= 0 ? 'ahead' : 'behind';
    let oneLineSummary = '';
    if (m.win && startState === 'ahead') {
      oneLineSummary = '초반 주도권을 끝까지 지켜낸 깔끔한 승리';
    } else if (m.win && startState === 'behind') {
      oneLineSummary = '불리한 초반을 팀 호흡으로 뒤집은 역전승';
    } else if (!m.win && m.throwPoint) {
      oneLineSummary = `유리했던 흐름 속 ${m.throwPoint.minute}분대 분기점 아쉬움`;
    } else if (!m.win && isAsymmetric) {
      oneLineSummary = '라인 격차 비대칭 구도에서의 운영 학습 경기';
    } else {
      oneLineSummary = '강팀 압박 속 중반 시야·합류 보완 과제 발견';
    }

    return {
      matchId: m.matchId,
      gameCreation: m.gameCreation,
      gameDurationSec: m.gameDurationSec,
      win: m.win,
      compTag: m.compTag,
      goldDiff15: Math.round(m.goldDiff15),
      startState,
      strongRole: strongPlayer ? strongPlayer.role : null,
      strongGold15,
      weakRole: weakPlayer ? weakPlayer.role : null,
      weakGold15,
      laneSpread15,
      isAsymmetric,
      objectiveSecureRate,
      valueDeathRate: impact.valueDeathRate,
      effectiveDamageRatio: impact.effectiveDamageRatio,
      throwOccurred: Boolean(m.throwPoint),
      oneLineSummary,
    };
  });

  const teamValueDeathRate =
    teamTotDeathsSum > 0 ? Math.round((teamValDeathsSum / teamTotDeathsSum) * 100) : 0;
  const teamEffectiveDmgRatio = Math.round(teamEffRatioSum / analyzedMatchCount);
  const avgTeamIsoDeaths =
    Math.round((teamIsoDeathsSum / analyzedMatchCount) * 10) / 10;
  const avgTeamPreObjDeaths =
    Math.round((teamPreObjDeathsSum / analyzedMatchCount) * 10) / 10;

  // --- 1. Lane Asymmetry (Strong-Side vs Weak-Side) Coaching ---
  const avgLaneSpread15 = Math.round(laneSpreadSum / analyzedMatchCount);
  const weakSideAvgIsolatedDeaths =
    weakSideMatchCount > 0
      ? Math.round((weakSideIsoSum / weakSideMatchCount) * 10) / 10
      : Math.round((avgTeamIsoDeaths / 5) * 10) / 10;
  const weakSideValueDeathRate =
    weakSideTotDeathsSum > 0
      ? Math.round((weakSideValSum / weakSideTotDeathsSum) * 100)
      : teamValueDeathRate;
  const weakSideResilienceScore = Math.max(
    28,
    Math.min(
      96,
      Math.round(
        76 - weakSideAvgIsolatedDeaths * 14 + (weakSideValueDeathRate - 35) * 0.45
      )
    )
  );

  const strongSideObjVisionRate =
    strongSideObjWinTotal > 0
      ? Math.round((strongSideObjWinPrep / strongSideObjWinTotal) * 100)
      : scopedSummary.objectiveVisionScoreRate;
  const strongSideObjSecureRate =
    strongSideObjWinTotal > 0
      ? Math.round((strongSideObjSecured / strongSideObjWinTotal) * 100)
      : scopedSummary.objectiveSecureRate;
  const strongSideConversionScore = Math.max(
    30,
    Math.min(
      96,
      Math.round(strongSideObjSecureRate * 0.55 + strongSideObjVisionRate * 0.45)
    )
  );

  const weakSideHeadline =
    weakSideResilienceScore >= 70
      ? '상대가 강한 라인에서도 무너지지 않는 안정적인 약사이드 버티기'
      : weakSideAvgIsolatedDeaths >= 1.5
        ? '약사이드 고립 데스만 줄이면 반대편 이득이 곧바로 승리로 연결'
        : '약사이드 압박을 팀 교환(크로스맵)으로 전환할 성장 여지가 큼';

  const weakSideCoaching =
    weakSideMatchCount === 0
      ? '최근 경기에서는 크게 밀린 약사이드 없이 전 라인이 고르게 버텨주었습니다. 향후 상위 티어 라이너를 만나더라도 무리한 맞딜 대신 웨이브 정리와 정글 반대편 설계를 유지하면 됩니다.'
      : weakSideResilienceScore >= 70
        ? `상대 라이너가 강했던 ${weakSideMatchCount}경기에서 약사이드 고립 데스가 경기당 ${weakSideAvgIsolatedDeaths}회로 잘 억제되었고, 데스의 ${weakSideValueDeathRate}%가 팀 이득으로 이어졌습니다. 이 버티기 감각이 우리 팀의 큰 자산입니다.`
        : `상대 라이너가 강했던 ${weakSideMatchCount}경기에서 약사이드 고립 데스가 평균 ${weakSideAvgIsolatedDeaths}회 발생했습니다. 상대가 강한 라인을 억지로 풀어주기보다, 약사이드는 2차 타워 시야만 지키고 강사이드 쪽에서 4:3 숫적 우위를 만드는 팀 설계로 전환하면 승률이 크게 오릅니다.`;

  const weakSideVoiceCue =
    '“내 라인 상대가 세서 버틸게, 정글·서폿은 유리한 반대편 유충/용 턴으로 굴려줘!”';

  const strongSideHeadline =
    strongSideConversionScore >= 65
      ? '유리한 라인 주도권을 오브젝트와 시야로 잘 굴리는 스노우볼 감각'
      : '라인전 우위 대비 오브젝트 선시야·합류 전환율을 높이면 폭발적 성장 가능';

  const strongSideCoaching =
    strongSideMatchCount === 0
      ? '최근 경기에서는 뚜렷한 강사이드 우위가 적었지만, 유리한 매치업을 잡았을 때 60초 전 선시야로 첫 유충·드래곤을 빠르게 잠그는 루틴을 미리 맞춰두면 스노우볼 속도가 확 달라집니다.'
      : strongSideConversionScore >= 65
        ? `우리가 강했던 라인이 나온 ${strongSideMatchCount}경기에서 오브젝트 확보율 ${strongSideObjSecureRate}% · 60초 전 시야 준비율 ${strongSideObjVisionRate}%로 주도권을 팀 이득으로 잘 환전했습니다.`
        : `우리가 강했던 라인이 나온 ${strongSideMatchCount}경기에서도 오브젝트 60초 전 시야 준비가 ${strongSideObjVisionRate}% · 확보율 ${strongSideObjSecureRate}%에 머물렀습니다. 강사이드가 라인을 먼저 민 직후 3인이 함께 강가 시야를 잠그면 같은 라인전 우위로도 승률이 훨씬 높아집니다.`;

  const strongSideVoiceCue =
    '“우리 라인 주도권 있어! 웨이브 먼저 박고 1분 전에 유충/용 강가 와드 같이 지우자!”';

  const asymmetry: TeamLaneAsymmetryAnalysis = {
    asymmetricMatchCount,
    totalAnalyzedCount: analyzedMatchCount,
    avgLaneSpread15,
    weakSideMatchCount,
    weakSideAvgIsolatedDeaths,
    weakSideValueDeathRate,
    weakSideResilienceScore,
    weakSideHeadline,
    weakSideCoaching,
    weakSideVoiceCue,
    strongSideMatchCount,
    strongSideObjVisionRate,
    strongSideObjSecureRate,
    strongSideConversionScore,
    strongSideHeadline,
    strongSideCoaching,
    strongSideVoiceCue,
    matchSnapshots,
  };

  // --- 2. Ahead-at-15 vs Behind-at-15 Game-State Coaching ---
  const aheadMatches = scopedMatches.filter((m) => m.goldDiff15 >= 0);
  const behindMatches = scopedMatches.filter((m) => m.goldDiff15 < 0);

  const aheadCount = aheadMatches.length;
  const aheadWins = aheadMatches.filter((m) => m.win).length;
  const aheadWinRate =
    aheadCount > 0 ? Math.round((aheadWins / aheadCount) * 100) : 0;
  const aheadThrowCount = aheadMatches.filter((m) => Boolean(m.throwPoint)).length;
  const aheadAvgPreObjDeaths =
    aheadCount > 0
      ? Math.round(
          (aheadMatches.reduce(
            (acc, m) => acc + getMatchTeamImpact(m).totalPreObjDeaths,
            0
          ) /
            aheadCount) *
            10
        ) / 10
      : 0;
  const aheadObjTotal = aheadMatches.reduce(
    (acc, m) => acc + m.objectiveWindows.length,
    0
  );
  const aheadObjSec = aheadMatches.reduce(
    (acc, m) => acc + m.objectiveWindows.filter((o) => o.securedByUs).length,
    0
  );
  const aheadObjSecureRate =
    aheadObjTotal > 0 ? Math.round((aheadObjSec / aheadObjTotal) * 100) : 0;

  const aheadHeadline =
    aheadCount === 0
      ? '최근 경기들은 대부분 초반 열세에서 출발 (강팀 매치업 구간)'
      : aheadThrowCount > 0 || aheadWinRate < 70
        ? `초반 리드 잡는 힘은 이미 충분, 중반 굳히기 완성도만 올리면 바로 연승`
        : `초반 리드를 확실하게 승리로 잠그는 탄탄한 스노우볼 완성도`;

  const aheadStrength =
    aheadCount === 0
      ? '초반부터 어려운 상대를 자주 만났지만, 유리한 출발을 잡았을 때 굴릴 수 있는 팀 한타 화력은 충분히 검증되어 있습니다.'
      : `초반 유리하게 출발한 ${aheadCount}경기에서 승률 ${aheadWinRate}% · 오브젝트 확보율 ${aheadObjSecureRate}%를 기록하며 주도권을 팀 운영으로 연결했습니다.`;

  const aheadGrowthPoint =
    aheadCount === 0
      ? '다음에 초반 리드를 잡으면 급하게 다이브하기보다 1분 전 시야 장악으로 상대의 역전 각을 원천 차단하는 루틴이 핵심입니다.'
      : aheadThrowCount > 0
        ? `유리했던 경기 중 ${aheadThrowCount}판에서 중반 역전 흐름(오브젝트 직전 데스 평균 ${aheadAvgPreObjDeaths}회)이 있었습니다. 리드할수록 혼자 시야를 뚫지 않고 3인 동반 시야 장악만 지켜도 굳히기 승률이 90% 가까이 올라갑니다.`
        : `오브젝트 직전 데스(평균 ${aheadAvgPreObjDeaths}회)를 1회 이하로 유지하면서 바론 시야 압박 속도를 한 박자만 더 당기면 훨씬 깔끔하게 경기를 마무리할 수 있습니다.`;

  const aheadPlaybook =
    '유리할 때 팀 약속: 오브젝트 60초 전 3인 시야 선점 → 상대 들어오는 길목에서 기다렸다가 깔끔하게 마무리';

  const behindCount = behindMatches.length;
  const behindWins = behindMatches.filter((m) => m.win).length;
  const behindWinRate =
    behindCount > 0 ? Math.round((behindWins / behindCount) * 100) : 0;
  const behindGoldSwingSum = behindMatches.reduce(
    (acc, m) => acc + (getGoldAtMinute(m, 25) - m.goldDiff15),
    0
  );
  const behindAvgGoldSwing15to25 =
    behindCount > 0 ? Math.round(behindGoldSwingSum / behindCount) : 0;
  const behindValD = behindMatches.reduce(
    (acc, m) => acc + getMatchTeamImpact(m).valueDeaths,
    0
  );
  const behindTotD = behindMatches.reduce(
    (acc, m) => acc + getMatchTeamImpact(m).totalDeaths,
    0
  );
  const behindValueDeathRate =
    behindTotD > 0 ? Math.round((behindValD / behindTotD) * 100) : teamValueDeathRate;
  const behindEffectiveDmgRatio =
    behindCount > 0
      ? Math.round(
          behindMatches.reduce(
            (acc, m) => acc + getMatchTeamImpact(m).effectiveDamageRatio,
            0
          ) / behindCount
        )
      : teamEffectiveDmgRatio;
  const behindAvgIsolatedDeaths =
    behindCount > 0
      ? Math.round(
          (behindMatches.reduce(
            (acc, m) => acc + getMatchTeamImpact(m).totalIsolatedDeaths,
            0
          ) /
            behindCount) *
            10
        ) / 10
      : avgTeamIsoDeaths;

  const behindHeadline =
    behindCount === 0
      ? '최근 경기 전 판에서 초반 15분 주도권을 빼앗기지 않은 탄탄한 출발'
      : behindWins > 0 || behindAvgGoldSwing15to25 > 0
        ? `강팀·열세 출발에도 중반에 격차를 좁혀내는 끈질긴 팀 회복력`
        : `초반 불리한 강팀 구도에서 '시야 방어선 & 고립 차단'으로 역전 각을 만들 시점`;

  const behindStrength =
    behindCount === 0
      ? '최근 경기에서 초반부터 밀린 판이 없었습니다. 상대 티어가 높은 판이 나오더라도 당황하지 않고 팀 합류로 버틸 기초 체력이 잡혀 있습니다.'
      : behindAvgGoldSwing15to25 >= 0
        ? `초반 열세였던 ${behindCount}경기에서 15→25분 사이 평균 ${formatSigned(behindAvgGoldSwing15to25)}G 격차를 좁혔고, 킬 직결 유효 딜 ${behindEffectiveDmgRatio}% · 가치 데스 ${behindValueDeathRate}%로 끝까지 반격 의지를 보여주었습니다.`
        : `강팀 상대로 초반이 불리했던 ${behindCount}경기에서도 팀 킬 직결 유효 딜 ${behindEffectiveDmgRatio}% · 의미 있는 희생 ${behindValueDeathRate}%를 유지하며 한타 반격의 불씨를 살렸습니다.`;

  const behindGrowthPoint =
    behindCount === 0
      ? '상위 티어 팀을 만나 초반 2천 골드 이상 뒤처졌을 때도, 2차 포탑 앞 와드선만 유지하며 코어 타이밍을 기다리는 팀 약속을 미리 정해두면 든든합니다.'
      : behindAvgIsolatedDeaths >= 4
        ? `불리한 판에서 팀 고립 데스가 경기당 ${behindAvgIsolatedDeaths}회로 늘어나며 역전 타이밍이 늦어졌습니다. 불리할수록 사이드 단독 전진을 멈추고 2차 포탑 방어선에서 상대의 무리한 진입을 받아치는 콜이 가장 큰 성장 레버입니다.`
        : `불리한 판에서 오브젝트를 전부 싸우기보다, 내줄 용은 과감히 내주고 반대편 웨이브·포탑 골드를 챙겨 2코어 타이밍 한타에 집중하면 역전 승률이 눈에 띄게 올라갑니다.`;

  const behindPlaybook =
    '불리할 때 팀 약속: 어두운 정글 단독 진입 금지 → 2차 포탑 시야선 방어 후 2코어 타이밍 역이니시 집중';

  const gameState: TeamGameStateCoaching = {
    aheadCount,
    aheadWins,
    aheadWinRate,
    aheadThrowCount,
    aheadAvgPreObjDeaths,
    aheadObjSecureRate,
    aheadHeadline,
    aheadStrength,
    aheadGrowthPoint,
    aheadPlaybook,
    behindCount,
    behindWins,
    behindWinRate,
    behindAvgGoldSwing15to25,
    behindValueDeathRate,
    behindEffectiveDmgRatio,
    behindAvgIsolatedDeaths,
    behindHeadline,
    behindStrength,
    behindGrowthPoint,
    behindPlaybook,
  };

  // --- 3. Phase-by-Phase Team Coaching (Early 0-15 / Mid 15-25 / Late 25+) ---
  const earlyScore =
    (scopedSummary.avgGoldDiff15 >= 300 ? 1 : scopedSummary.avgGoldDiff15 <= -500 ? -1 : 0) +
    (scopedSummary.earlySkirmishWinRate >= 55
      ? 1
      : scopedSummary.earlySkirmishWinRate < 45 && scopedSummary.earlySkirmishTotal > 0
        ? -1
        : 0);
  const earlyStatus: 'strength' | 'balanced' | 'growth' =
    earlyScore >= 1 ? 'strength' : earlyScore <= -1 ? 'growth' : 'balanced';

  const midGoldSwingAvg = Math.round(
    scopedMatches.reduce(
      (acc, m) => acc + (getGoldAtMinute(m, 25) - m.goldDiff15),
      0
    ) / analyzedMatchCount
  );
  const midScore =
    (scopedSummary.objectiveVisionScoreRate >= 60
      ? 1
      : scopedSummary.objectiveVisionScoreRate < 45
        ? -1
        : 0) +
    (avgTeamIsoDeaths <= 3.5 ? 1 : avgTeamIsoDeaths >= 5.5 ? -1 : 0);
  const midStatus: 'strength' | 'balanced' | 'growth' =
    midScore >= 1 ? 'strength' : midScore <= -1 ? 'growth' : 'balanced';

  const lateMatches = scopedMatches.filter((m) => m.gameDurationSec >= 1500);
  const lateTarget = lateMatches.length > 0 ? lateMatches : scopedMatches;
  const lateWins = lateTarget.filter((m) => m.win).length;
  const lateWinRate = Math.round((lateWins / lateTarget.length) * 100);
  const lateScore =
    (lateWinRate >= 60 ? 1 : lateWinRate < 45 ? -1 : 0) +
    (teamEffectiveDmgRatio >= 58 || teamValueDeathRate >= 45 ? 1 : 0) +
    (aheadThrowCount >= 2 ? -1 : 0);
  const lateStatus: 'strength' | 'balanced' | 'growth' =
    lateScore >= 1 ? 'strength' : lateScore <= -1 ? 'growth' : 'balanced';

  const statusLabelMap: Record<'strength' | 'balanced' | 'growth', string> = {
    strength: '팀 강점 구간',
    balanced: '안정 · 성장 중',
    growth: '핵심 성장 구간',
  };

  const phases: TeamPhaseCoachingItem[] = [
    {
      phaseKey: 'early',
      phaseLabel: '초반 설계',
      timeWindow: '0–15분',
      status: earlyStatus,
      statusLabel: statusLabelMap[earlyStatus],
      headline:
        earlyStatus === 'strength'
          ? '초반 교전 합류와 15분 라인 주도권이 탄탄한 출발'
          : earlyStatus === 'balanced'
            ? '티어 편차 속에서도 초반 균형을 잘 맞추는 안정적 출발'
            : '상대 강한 라인을 피하고 강사이드 중심 합류로 초반 반등 가능',
      metrics: [
        {
          label: '15분 팀 골드',
          value: `${formatSigned(scopedSummary.avgGoldDiff15)}G`,
        },
        {
          label: '초반 교전 승률',
          value:
            scopedSummary.earlySkirmishTotal > 0
              ? `${scopedSummary.earlySkirmishWinRate}%`
              : '-',
        },
        {
          label: '평균 합류 인원',
          value:
            scopedSummary.earlySkirmishTotal > 0
              ? `${scopedSummary.avgSkirmishAllyJoiners}명`
              : '-',
        },
      ],
      didWell:
        scopedSummary.earlySkirmishTotal > 0 && scopedSummary.avgSkirmishAllyJoiners >= 2.6
          ? `15분 전 소규모 교전에 평균 ${scopedSummary.avgSkirmishAllyJoiners}명이 빠르게 호응하며(${scopedSummary.earlySkirmishWinRate}% 승률) 팀 합류 의지가 돋보였습니다.`
          : scopedSummary.avgGoldDiff15 >= 0
            ? `15분 평균 ${formatSigned(scopedSummary.avgGoldDiff15)}G로 초반 체급 싸움에서 밀리지 않고 출발했습니다.`
            : `라인별 실력 차이가 있는 매치업에서도 초반부터 무리하게 무너지지 않고 다음 페이즈를 준비했습니다.`,
      growthPoint:
        scopedSummary.avgGoldDiff15 < 0
          ? '15분 전 불리한 라인 싸움에 억지 합류하기보다, 유리한 라인(강사이드) 쪽 유충·바위게로 3인 동선을 모으면 초반 손실이 절반 이하로 줄어듭니다.'
          : '초반에 잡은 소규모 교전 승리를 바로 포탑 방패나 첫 유충/용 시야 선점으로 연결하는 후속 콜을 더하면 스노우볼이 훨씬 커집니다.',
    },
    {
      phaseKey: 'mid',
      phaseLabel: '중반 운영 · 오브젝트',
      timeWindow: '15–25분',
      status: midStatus,
      statusLabel: statusLabelMap[midStatus],
      headline:
        midStatus === 'strength'
          ? '오브젝트 선시야와 팀 합류 리듬이 빛나는 핵심 강점 구간'
          : midStatus === 'balanced'
            ? '오브젝트 60초 전 시야 루틴만 정교해지면 확실한 우위 구간'
            : '오브젝트 1분 전 선시야와 고립 데스 차단으로 승률 급상승 구간',
      metrics: [
        {
          label: '60초 전 시야 선점',
          value: `${scopedSummary.objectiveVisionScoreRate}%`,
        },
        {
          label: '15→25분 골드 흐름',
          value: `${formatSigned(midGoldSwingAvg)}G`,
        },
        {
          label: '팀 고립 데스',
          value: `${avgTeamIsoDeaths}회/판`,
        },
      ],
      didWell:
        scopedSummary.objectiveSecureRate >= 52
          ? `중반 주요 오브젝트 확보율 ${scopedSummary.objectiveSecureRate}% · 제어와드 경기당 ${scopedSummary.avgControlWardsPerGame}개로 팀 단위 시야·교전 집중력을 보여주었습니다.`
          : midGoldSwingAvg >= 0
            ? `15분에서 25분 사이 팀 골드를 평균 ${formatSigned(midGoldSwingAvg)}G 끌어올리며 중반 운영 전환력을 입증했습니다.`
            : `중반 교전에서 팀원 간 스킬 연계와 오브젝트 경합 의지가 꾸준히 유지되었습니다.`,
      growthPoint:
        scopedSummary.objectiveVisionScoreRate < 55
          ? `오브젝트 60초 전 시야 준비율(${scopedSummary.objectiveVisionScoreRate}%)을 65%까지 올리고, 용·전령 1분 전엔 서폿·정글 2인이 먼저 시야를 여는 약속만 지켜도 한타 난이도가 확 낮아집니다.`
          : `팀 고립 데스(경기당 ${avgTeamIsoDeaths}회)를 3회 이하로 낮추기 위해, 사이드 웨이브를 밀 때 아군 본대 위치를 먼저 확인하는 5초 체크 콜을 추천합니다.`,
    },
    {
      phaseKey: 'late',
      phaseLabel: '후반 한타 · 마무리',
      timeWindow: '25분+',
      status: lateStatus,
      statusLabel: statusLabelMap[lateStatus],
      headline:
        lateStatus === 'strength'
          ? '고순도 유효 딜과 가치 있는 희생으로 한타를 매듭짓는 저력'
          : lateStatus === 'balanced'
            ? '후반 한타 집중력은 준수, 오브젝트 직전 합류 타이밍 보강 구간'
            : '후반 오브젝트 직전 데스 억제와 타겟 집중으로 승부처 뒤집기 가능',
      metrics: [
        {
          label: '킬 직결 유효 딜',
          value: `${teamEffectiveDmgRatio}%`,
        },
        {
          label: '가치 데스 비중',
          value: `${teamValueDeathRate}%`,
        },
        {
          label: aheadCount > 0 ? '리드 굳히기' : '25분+ 승률',
          value: aheadCount > 0 ? `${aheadWinRate}%` : `${lateWinRate}%`,
        },
      ],
      didWell:
        teamEffectiveDmgRatio >= 56
          ? `팀 전체 딜량의 약 ${teamEffectiveDmgRatio}%가 실제 킬 처치로 직결되고 가치 데스 비중도 ${teamValueDeathRate}%에 달해, 후반 교전 집중력이 매우 실속 있습니다.`
          : `25분 이후 장기전에서도 승률 ${lateWinRate}%를 기록하며 끝까지 집중력을 잃지 않는 팀 저력을 보여주었습니다.`,
      growthPoint:
        aheadThrowCount > 0
          ? `유리했던 판의 후반 분기점(${aheadThrowCount}회)을 막기 위해 바론·장로 45초 전부터 절대 흩어지지 않고 5인 동선을 묶는 콜이 가장 효과적입니다.`
          : `후반 한타에서 먼저 물렸을 때도 어그로를 분산시키며 딜러진의 킬 직결 유효 딜(${teamEffectiveDmgRatio}%)을 극대화하는 포커싱 콜을 맞추면 승률이 한층 올라갑니다.`,
    },
  ];

  // --- 4. Team Strengths (2-3) & Growth Points (2-3) ---
  const strengths: TeamCoachingPoint[] = [];
  const growthPoints: TeamCoachingPoint[] = [];

  if (scopedSummary.earlySkirmishTotal > 0 && scopedSummary.earlySkirmishWinRate >= 52) {
    strengths.push({
      key: 'team_str_skirmish',
      category: '팀 합류 호흡',
      title: '초반 소규모 교전에서 먼저 모여 이득을 만드는 팀 기동력',
      evidence: `초반 교전 승률 ${scopedSummary.earlySkirmishWinRate}% · 평균 ${scopedSummary.avgSkirmishAllyJoiners}명 합류`,
      coachingNote:
        '개별 라인전 티어 차이를 팀 합류 속도로 덮어낼 수 있는 훌륭한 강점입니다. 이 호흡을 강사이드 오브젝트 턴과 묶으면 파괴력이 배가됩니다.',
    });
  }
  if (teamEffectiveDmgRatio >= 55 || teamValueDeathRate >= 42) {
    strengths.push({
      key: 'team_str_impact',
      category: '실속 있는 교전 기여',
      title: '단순 수치 너머 실제 킬·오브젝트로 연결되는 팀 한타 효율',
      evidence: `킬 직결 유효 딜 ${teamEffectiveDmgRatio}% · 가치 있는 희생 데스 ${teamValueDeathRate}%`,
      coachingNote:
        '허수 포킹이나 의미 없는 데스보다 팀 전체 이득으로 이어지는 교전 비율이 높습니다. 불리한 구도에서도 한타 한 번으로 역전할 저력이 충분합니다.',
    });
  }
  if (scopedSummary.objectiveSecureRate >= 52) {
    strengths.push({
      key: 'team_str_obj',
      category: '오브젝트 장악력',
      title: '주요 오브젝트 타이밍에 팀 전력이 모이는 높은 확보율',
      evidence: `오브젝트 확보율 ${scopedSummary.objectiveSecureRate}% · 60초 전 시야 ${scopedSummary.objectiveVisionScoreRate}%`,
      coachingNote:
        '라인전 변수가 큰 자유랭크에서 오브젝트를 꾸준히 챙기는 팀 습관은 장기 승률을 지켜주는 가장 든든한 버팀목입니다.',
    });
  }
  if (behindCount > 0 && (behindWins > 0 || behindAvgGoldSwing15to25 >= 0)) {
    strengths.push({
      key: 'team_str_resilience',
      category: '강팀 상대 회복력',
      title: '초반 열세 구도에서도 쉽게 무너지지 않는 중반 반등 저력',
      evidence: `열세 출발 ${behindCount}판 중 ${behindWins}승 · 15→25분 ${formatSigned(behindAvgGoldSwing15to25)}G 회복`,
      coachingNote:
        '상대 라이너가 강한 판에서도 멘탈과 팀 호흡을 유지하며 후반 기회를 만드는 힘이 확인되었습니다.',
    });
  }
  if (strengths.length < 2) {
    strengths.push({
      key: 'team_str_base_vision',
      category: '팀 시야 의식',
      title: '경기당 꾸준한 제어와드 투자로 협곡 정보를 공유하는 팀 기본기',
      evidence: `팀 제어와드 경기당 ${scopedSummary.avgControlWardsPerGame}개 · 최근 ${analyzedMatchCount}경기 ${wins}승 ${losses}패`,
      coachingNote:
        '시야 투자의 토대가 이미 만들어져 있어, 와드를 박는 타이밍을 오브젝트 60초 전으로만 맞추면 즉시 체감 성장이 나타납니다.',
    });
  }
  if (strengths.length < 2) {
    strengths.push({
      key: 'team_str_base_lane',
      category: '초반 체급 잠재력',
      title: '강사이드 라인을 중심으로 주도권을 만들어내는 초반 성장 가능성',
      evidence: `15분 평균 팀 골드 ${formatSigned(scopedSummary.avgGoldDiff15)}G · 강사이드 전환 점수 ${strongSideConversionScore}점`,
      coachingNote:
        '한 라인이라도 우위를 잡았을 때 팀 전체가 그 쪽으로 리소스를 모으는 설계만 더해지면 승률이 빠르게 올라갑니다.',
    });
  }

  // Growth Points (strictly team-level & encouraging)
  if (scopedSummary.objectiveVisionScoreRate < 62) {
    growthPoints.push({
      key: 'team_grow_obj_vision',
      category: '오브젝트 60초 전 선시야',
      title: '용·유충 1분 전에 2~3인이 먼저 강가 시야를 잠그는 선점 루틴',
      evidence: `현재 60초 전 시야 준비율 ${scopedSummary.objectiveVisionScoreRate}% → 목표 65%+`,
      coachingNote:
        '상대보다 기량이 조금 밀리는 판일수록 어두운 강가에 늦게 들어가지 않고 1분 먼저 자리를 잡는 것만으로 한타 승률이 극적으로 바뀝니다.',
    });
  }
  if (avgTeamIsoDeaths >= 3.5 || weakSideAvgIsolatedDeaths >= 1.2) {
    growthPoints.push({
      key: 'team_grow_weakside_iso',
      category: '약사이드 보호 · 고립 차단',
      title: '상대가 강한 라인(약사이드)과 중반 사이드 단독 전진 시 5초 위치 체크',
      evidence: `팀 고립 데스 경기당 ${avgTeamIsoDeaths}회 · 약사이드 고립 ${weakSideAvgIsolatedDeaths}회`,
      coachingNote:
        '약사이드에서 1~2번의 고립 데스만 줄여도 반대편 강사이드가 벌어온 골드가 온전히 스노우볼로 이어집니다.',
    });
  }
  if (aheadThrowCount > 0 || avgTeamPreObjDeaths >= 1.5) {
    growthPoints.push({
      key: 'team_grow_closing',
      category: '유리한 판 굳히기 템포',
      title: '오브젝트 45초 전 단독 진입 금지로 역전 빌미 원천 차단',
      evidence: `오브젝트 직전 데스 경기당 ${avgTeamPreObjDeaths}회 · 리드 경기 분기점 ${aheadThrowCount}회`,
      coachingNote:
        '초반에 유리하게 열어둔 판을 지키는 힘은 개인 피지컬이 아니라 "오브젝트 전 45초 합류"라는 한 마디 팀 콜에서 완성됩니다.',
    });
  }
  if (asymmetricMatchCount > 0 && strongSideConversionScore < 72) {
    growthPoints.push({
      key: 'team_grow_strongside',
      category: '강사이드 스노우볼 전환',
      title: '유리한 라인이 웨이브를 밀자마자 3인 유충·전령·드래곤 턴으로 환전',
      evidence: `비대칭 매치업 ${asymmetricMatchCount}/${analyzedMatchCount}경기 · 강사이드 전환 점수 ${strongSideConversionScore}점`,
      coachingNote:
        '티어 격차가 있는 자유랭크에서는 약한 라인을 억지로 돕기보다, 우리가 강한 라인의 턴을 100% 오브젝트로 바꾸는 팀 전략이 가장 강력합니다.',
    });
  }
  if (growthPoints.length < 2) {
    growthPoints.push({
      key: 'team_grow_focus_fire',
      category: '한타 타겟 집중 콜',
      title: '교전 시작 3초 전 1순위 타겟 지정으로 킬 직결 유효 딜 극대화',
      evidence: `현재 팀 유효 딜 ${teamEffectiveDmgRatio}% · 가치 데스 ${teamValueDeathRate}%`,
      coachingNote:
        '같은 화력이라도 한 대상을 먼저 끊어내는 콜을 맞추면, 상대 팀 평균 티어가 높아도 한타 교환비에서 충분히 앞설 수 있습니다.',
    });
  }

  // --- 5. Next-Game 3 In-Game Voice-Call Promises (Linked to Team Checklist) ---
  const voiceCandidates: Array<TeamVoiceCallPromise & { score: number }> = [
    {
      key: 'voice_obj_60s',
      timingTag: '오브젝트 60초 전',
      title: '오브젝트 60초 전 서폿·정글 선시야 + 미드 웨이브 선푸시 콜',
      voiceScript:
        '“용/유충 1분 남았어! 미드 먼저 밀고 서폿·정글 같이 강가 제어와드 2개 먼저 박자!”',
      whyNow: `최근 ${analyzedMatchCount}경기 60초 전 시야 준비율 ${scopedSummary.objectiveVisionScoreRate}% · 선시야만 잡아도 한타 진입 우위 확보`,
      currentValue: `${scopedSummary.objectiveVisionScoreRate}%`,
      goalValue: '65% 이상',
      metricKey: 'objective_vision_60s',
      difficulty: 'easy',
      score: 100 - scopedSummary.objectiveVisionScoreRate + 20,
    },
    {
      key: 'voice_weakside_cover',
      timingTag: '라인 비대칭 · 약사이드 시',
      title: '상대가 강한 약사이드는 버티고, 강사이드 3인 턴으로 교환 콜',
      voiceScript:
        '“여기 상대가 세서 타워 끼고 버틸게! 정글·서폿은 유리한 반대편에서 유충·포탑 방패 굴려줘!”',
      whyNow: `최근 라인 15분 최대 격차 평균 ${avgLaneSpread15}G · 약사이드 고립 데스(${weakSideAvgIsolatedDeaths}회) 차단이 핵심`,
      currentValue: `약사이드 고립 ${weakSideAvgIsolatedDeaths}회`,
      goalValue: '약사이드 고립 0~1회 + 반대편 이득 교환',
      metricKey: 'fatal_deaths',
      difficulty: 'medium',
      score:
        (asymmetricMatchCount > 0 ? 45 : 20) +
        weakSideAvgIsolatedDeaths * 22 +
        (100 - weakSideResilienceScore) * 0.4,
    },
    {
      key: 'voice_lead_closing',
      timingTag: '유리한 판 · 15분 이후',
      title: '유리할수록 오브젝트 45초 전 단독 행동 금지 · 5인 묶음 굳히기 콜',
      voiceScript:
        '“우리 유리해, 급하게 잘릴 필요 없어! 오브젝트 45초 전엔 무조건 5명 같이 시야 잡고 기다리자!”',
      whyNow: `오브젝트 직전 데스 경기당 ${avgTeamPreObjDeaths}회 · 리드 경기 분기점 ${aheadThrowCount}회 방지`,
      currentValue: `직전 데스 ${avgTeamPreObjDeaths}회`,
      goalValue: '오브젝트 직전 데스 1회 이하',
      metricKey: 'lead_conversion_throw',
      difficulty: 'medium',
      score: aheadThrowCount * 35 + avgTeamPreObjDeaths * 18 + (aheadCount > 0 ? 15 : 0),
    },
    {
      key: 'voice_behind_defense',
      timingTag: '불리한 판 · 강팀 상대 시',
      title: '불리할 때 어두운 사이드 차단 · 2차 포탑 시야선 역이니시 콜',
      voiceScript:
        '“불리하니까 어두운 사이드 혼자 나가지 말고, 2차 포탑 앞 와드선 지키면서 상대 들어올 때 한 번에 받아치자!”',
      whyNow: `열세 출발 ${behindCount}경기 · 팀 고립 데스 ${avgTeamIsoDeaths}회를 줄이면 2코어 역전 각 극대화`,
      currentValue: `고립 데스 ${avgTeamIsoDeaths}회/판`,
      goalValue: '팀 고립 데스 3회 이하',
      metricKey: 'death_heatmap',
      difficulty: 'easy',
      score: (behindCount > 0 ? 32 : 10) + avgTeamIsoDeaths * 12,
    },
    {
      key: 'voice_strongside_snowball',
      timingTag: '강사이드 우위 · 6~14분',
      title: '유리한 라인 웨이브 선푸시 → 3인 합류로 첫 유충·전령 확정 콜',
      voiceScript:
        '“우리 라인 선턴 잡았어! 지금 웨이브 박고 3명이서 유충/전령 바로 치자!”',
      whyNow: `강사이드 전환 점수 ${strongSideConversionScore}점 · 라인 우위를 팀 오브젝트로 즉시 환전`,
      currentValue: `확보율 ${strongSideObjSecureRate}%`,
      goalValue: '강사이드 경기 오브젝트 65%+',
      metricKey: 'early_skirmish_join',
      difficulty: 'easy',
      score: 100 - strongSideConversionScore + (strongSideMatchCount > 0 ? 15 : 0),
    },
  ];

  const voiceCallPromises: TeamVoiceCallPromise[] = voiceCandidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _score, ...rest }) => rest);

  // --- 6. Top-of-Page Team Coaching Headline Banner ---
  const scopeLabel =
    horizon === 'recent5'
      ? `최근 ${analyzedMatchCount}경기`
      : `전체 자유랭크 ${analyzedMatchCount}경기`;

  let bannerTitle = `데이터 분석 결과 · ${scopeLabel} 팀 합류력을 바탕으로 한 단계 도약 중인 성장 스쿼드`;
  let bannerSummary = `${scopeLabel} ${wins}승 ${losses}패(승률 ${winRate}%) 흐름 속에서 킬 직결 유효 딜 ${teamEffectiveDmgRatio}% · 가치 데스 ${teamValueDeathRate}%의 실속 있는 팀 교전을 보여주고 있습니다. ${growthPoints[0]?.category || '오브젝트 60초 전 시야'} 팀 콜만 맞추면 티어 격차가 큰 자유랭크에서도 안정적으로 승률을 끌어올릴 잠재력이 큽니다.`;
  let growthDirectionTag = growthPoints[0]?.category || '팀 시야 · 합류 루틴';

  if (winRate >= 60 && aheadThrowCount === 0) {
    bannerTitle = `데이터 분석 결과 · 강사이드 주도권과 팀 합류가 맞물린 '상승 궤도 스쿼드'`;
    bannerSummary = `${scopeLabel} ${wins}승 ${losses}패(승률 ${winRate}%)로 흐름이 매우 좋습니다. 오브젝트 확보율 ${scopedSummary.objectiveSecureRate}% · 킬 직결 유효 딜 ${teamEffectiveDmgRatio}%를 유지하면서, 강팀을 만났을 때의 약사이드 버티기 콜까지 다듬으면 연승을 이어갈 수 있습니다.`;
  } else if (aheadCount >= 2 && aheadThrowCount > 0) {
    bannerTitle = `데이터 분석 결과 · 초반 설계력은 이미 탄탄, '중후반 굳히기 콜'만 맞추면 즉시 연승 궤도`;
    bannerSummary = `${scopeLabel} 중 ${aheadCount}판에서 초반 주도권을 잡을 만큼 팀 초반 저력이 확인되었습니다. 유리했던 판의 오브젝트 직전 데스(${aheadAvgPreObjDeaths}회)만 팀 콜로 막아내면 지금 경기력 그대로도 승률이 크게 뛸 잠재력이 큽니다.`;
  } else if (behindCount >= Math.ceil(analyzedMatchCount / 2)) {
    bannerTitle = `데이터 분석 결과 · 강한 상대를 만난 구간에서도 끝까지 반격 각을 찾는 '회복력 성장 구간'`;
    bannerSummary = `${scopeLabel} 중 ${behindCount}판이 초반 열세로 시작할 만큼 만만치 않은 자유랭크 매치업이었지만, 팀 킬 직결 유효 딜 ${teamEffectiveDmgRatio}% · 가치 데스 ${teamValueDeathRate}%로 한타 저력을 입증했습니다. 약사이드 버티기와 60초 전 시야선 방어 콜을 맞추면 강팀 상대로도 역전 승률을 높일 수 있습니다.`;
  } else if (asymmetricMatchCount >= Math.ceil(analyzedMatchCount / 2)) {
    bannerTitle = `데이터 분석 결과 · 라인 격차 비대칭이 큰 자유랭크에서 '강·약사이드 운영'으로 도약할 시점`;
    bannerSummary = `${scopeLabel} 중 ${asymmetricMatchCount}경기에서 라인별 15분 골드 격차가 1,100G 이상 벌어졌습니다. 개인 라인전 부담을 덜고 "약사이드는 버티고, 강사이드 턴을 오브젝트로 환전"하는 팀 공식만 통일하면 승률이 안정적으로 상승합니다.`;
  }

  return {
    horizon,
    analyzedMatchCount,
    totalFlexMatchCount,
    wins,
    losses,
    winRate,
    overallWinRate,
    winRateDeltaFromAll,
    avgGoldDiff15: scopedSummary.avgGoldDiff15,
    objectiveVisionRate: scopedSummary.objectiveVisionScoreRate,
    objectiveSecureRate: scopedSummary.objectiveSecureRate,
    teamValueDeathRate,
    teamEffectiveDmgRatio,
    bannerTitle,
    bannerSummary,
    growthDirectionTag,
    strengths: strengths.slice(0, 3),
    growthPoints: growthPoints.slice(0, 3),
    asymmetry,
    gameState,
    phases,
    voiceCallPromises,
    recentMatches: matchSnapshots,
    winLossAnalysis: scopedSummary.winLossAnalysis,
  };
}

export function computeLatestMatchReport(
  match: AnalyzedMatch,
  _roster: RosterMember[]
): LatestMatchReport {
  const impact = getMatchTeamImpact(match);
  const objTotal = match.objectiveWindows.length;
  const objSecured = match.objectiveWindows.filter((o) => o.securedByUs).length;
  const objPrepared = match.objectiveWindows.filter(
    (o) => o.allyWardsPlaced60s + o.allyWardsCleared60s >= 2
  ).length;
  const objVisionRate = objTotal > 0 ? Math.round((objPrepared / objTotal) * 100) : 0;
  const objSecureRate = objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : 0;

  // Peak lead & turning point detection
  let peakLeadGold = 0;
  let peakLeadMinute = 0;
  let minDeficitGold = 0;
  let minDeficitMinute = 0;
  let maxSwingMinute: number | null = null;
  let maxSwingAbs = 0;
  let maxSwingDelta = 0;

  for (let i = 0; i < match.goldTimeline.length; i++) {
    const pt = match.goldTimeline[i];
    if (pt.teamGoldDiff > peakLeadGold) {
      peakLeadGold = pt.teamGoldDiff;
      peakLeadMinute = pt.minute;
    }
    if (pt.teamGoldDiff < minDeficitGold) {
      minDeficitGold = pt.teamGoldDiff;
      minDeficitMinute = pt.minute;
    }
    if (i >= 2) {
      const prev = match.goldTimeline[i - 2];
      const delta = pt.teamGoldDiff - prev.teamGoldDiff;
      if (Math.abs(delta) > maxSwingAbs && pt.minute >= 10) {
        maxSwingAbs = Math.abs(delta);
        maxSwingDelta = delta;
        maxSwingMinute = pt.minute;
      }
    }
  }

  let turningPointMinute: number | null = match.throwPoint?.minute ?? maxSwingMinute;
  let turningPointLabel = '경기 중반 주도권 분기점';
  if (match.throwPoint) {
    turningPointLabel = `${match.throwPoint.minute}분 역전 분기점 (${match.throwPoint.summary})`;
  } else if (match.win && minDeficitGold <= -1500 && maxSwingMinute !== null) {
    turningPointLabel = `${maxSwingMinute}분 역전 전환점 (${minDeficitMinute}분 ${formatSigned(minDeficitGold)}G 열세에서 반등)`;
  } else if (maxSwingMinute !== null) {
    turningPointLabel = `${maxSwingMinute}분 결정적 스윙 (2분간 ${formatSigned(maxSwingDelta)}G 변동)`;
  }

  // 5-Lane 15m Matchup & Strong/Weak-Side Judgment
  const laneRows: LatestMatchLaneRow[] = ROLES.map((r) => {
    const p = match.players.find((pl) => pl.role === r);
    if (!p) {
      return {
        role: r,
        memberKey: null,
        displayName: ROLE_LABELS[r],
        championName: '-',
        goldDiff10: 0,
        csDiff10: 0,
        goldDiff15: 0,
        csDiff15: 0,
        xpDiff15: 0,
        soloKills: 0,
        firstBloodInvolved: false,
        turretPlates: 0,
        sideStatus: 'even' as const,
        sideLabel: '균형',
      };
    }
    const sideStatus: 'strong' | 'weak' | 'even' =
      p.goldDiff15 >= 400 || p.csDiff15 >= 10
        ? 'strong'
        : p.goldDiff15 <= -400 || p.csDiff15 <= -10
          ? 'weak'
          : 'even';
    const sideLabel =
      sideStatus === 'strong'
        ? '강사이드 (우위)'
        : sideStatus === 'weak'
          ? '약사이드 (열세)'
          : '반반 균형';
    return {
      role: r,
      memberKey: p.memberKey,
      displayName: p.displayName,
      championName: p.championName,
      goldDiff10: p.goldDiff10,
      csDiff10: p.csDiff10,
      goldDiff15: p.goldDiff15,
      csDiff15: p.csDiff15,
      xpDiff15: p.xpDiff15,
      soloKills: p.soloKills ?? 0,
      firstBloodInvolved: Boolean(p.firstBloodInvolved),
      turretPlates: p.turretPlates,
      sideStatus,
      sideLabel,
    };
  });

  const sortedLanes = [...laneRows].sort((a, b) => b.goldDiff15 - a.goldDiff15);
  const topStrong = sortedLanes[0];
  const topWeak = sortedLanes[sortedLanes.length - 1];

  const strongSideSummary =
    topStrong && topStrong.goldDiff15 >= 350
      ? `강사이드: ${ROLE_LABELS[topStrong.role]} ${topStrong.displayName}(${topStrong.championName}) 15분 ${formatSigned(topStrong.goldDiff15)}G · CS ${formatSigned(topStrong.csDiff15)}`
      : '뚜렷한 초반 압도 라인 없이 전 라인 비등하게 출발';
  const weakSideSummary =
    topWeak && topWeak.goldDiff15 <= -350
      ? `약사이드: ${ROLE_LABELS[topWeak.role]} ${topWeak.displayName}(${topWeak.championName}) 15분 ${formatSigned(topWeak.goldDiff15)}G · CS ${formatSigned(topWeak.csDiff15)}`
      : '크게 밀린 약사이드 없이 초반 균형 방어 성공';

  // 3-Line Win/Loss Root Cause Summary
  const verdictHeadline = match.win
    ? match.goldDiff15 >= 500
      ? `초반 15분 ${formatSigned(match.goldDiff15)}G 리드를 오브젝트(${objSecured}/${objTotal})로 굳힌 승리`
      : `초반 ${formatSigned(match.goldDiff15)}G 열세를 중후반 교전(유효 딜 ${impact.effectiveDamageRatio}%)으로 뒤집은 역전승`
    : match.throwPoint
      ? `${peakLeadMinute}분 +${peakLeadGold.toLocaleString()}G 리드에서 ${match.throwPoint.minute}분 분기점으로 내준 아쉬운 패배`
      : `15분 ${formatSigned(match.goldDiff15)}G 출발 속 고립사 ${impact.totalIsolatedDeaths}회 · 오브젝트 확보 ${objSecureRate}% 열세 패배`;

  const rootCauseLines: string[] = [];
  if (match.win) {
    rootCauseLines.push(
      `① 라인 구도: 15분 팀 골드 ${formatSigned(match.goldDiff15)}G — ${strongSideSummary}.`
    );
    rootCauseLines.push(
      `② 오브젝트 & 시야: 주요 오브젝트 ${objSecured}/${objTotal} 확보(${objSecureRate}%) · 60초 전 시야 준비율 ${objVisionRate}%.`
    );
    rootCauseLines.push(
      `③ 교전 실속: 팀 킬 직결 유효 딜 ${impact.effectiveDamageRatio}% · 가치 있는 데스 ${impact.valueDeathRate}% (고립사 ${impact.totalIsolatedDeaths}회 억제).`
    );
  } else {
    if (match.throwPoint) {
      rootCauseLines.push(
        `① 치명적 분기점: ${peakLeadMinute}분 최대 +${peakLeadGold.toLocaleString()}G까지 앞섰으나 ${match.throwPoint.summary}으로 흐름을 넘겨줬습니다.`
      );
    } else {
      rootCauseLines.push(
        `① 초반 라인전: 15분 팀 골드 ${formatSigned(match.goldDiff15)}G — ${weakSideSummary}.`
      );
    }
    rootCauseLines.push(
      `② 데스 손실: 단독 고립사 ${impact.totalIsolatedDeaths}회 · 오브젝트 45초 전 데스 ${impact.totalPreObjDeaths}회가 상대 스노우볼을 열었습니다.`
    );
    rootCauseLines.push(
      `③ 오브젝트 열세: 오브젝트 60초 전 시야 준비율 ${objVisionRate}% · 확보 ${objSecured}/${objTotal}(${objSecureRate}%)에 그쳤습니다.`
    );
  }

  // 5-Player Honest 1-Line Did Well + 1-Line Must Fix Coaching
  const playerCoachings: LatestMatchPlayerCoaching[] = match.players.map((p) => {
    const objDmg = p.damageDealtToObjectives ?? 0;
    const turDmg = p.damageDealtToTurrets ?? 0;
    const ccSec = p.timeCCingOthers ?? 0;
    const cspm = p.cspm ?? 0;
    const effDmg = p.effectiveDamageRatio ?? 52;
    const valD = p.valueDeaths ?? 0;
    const surv = p.teamfightSurvivalRate ?? 55;

    // 1-Line Did Well
    let didWell = '';
    if (p.goldDiff15 >= 500) {
      didWell = `15분 맞라이너 대비 ${formatSigned(p.goldDiff15)}G · CS ${formatSigned(p.csDiff15)} 우위로 초반 강사이드를 열어줌.`;
    } else if (p.role === 'JUG' && objDmg >= 15000) {
      didWell = `오브젝트 딜 ${objDmg.toLocaleString()} · KP ${p.killParticipation}%로 오브젝트와 교전 중심을 잘 잡음.`;
    } else if (p.role === 'SUP' && (ccSec >= 35 || p.controlWardsBought >= 5)) {
      didWell = `CC ${ccSec}초 · 제어와드 ${p.controlWardsBought}개 · KP ${p.killParticipation}%로 팀 시야와 교전 각을 만듦.`;
    } else if (effDmg >= 62 || p.damagePerGoldRatio >= 1.15) {
      didWell = `킬 직결 유효 딜 ${effDmg}% · 딜 효율 ${p.damagePerGoldRatio}x로 거품 없는 교전 화력을 발휘함.`;
    } else if (valD >= 2 && p.deaths > 0 && valD / p.deaths >= 0.45) {
      didWell = `전체 ${p.deaths}데스 중 ${valD}회가 아군 이득으로 이어진 가치 있는 어그로·교환 기여.`;
    } else if (p.isolatedDeaths === 0 && p.preObjectiveDeaths === 0) {
      didWell = `단독 고립사·오브젝트 직전 데스 0회로 기본 포지셔닝 안정감을 지킴.`;
    } else if (turDmg >= 4000) {
      didWell = `포탑 딜 ${turDmg.toLocaleString()}로 오브젝트·철거 압박에 실질적으로 기여함.`;
    } else {
      didWell = `KP ${p.killParticipation}% · ${p.kills}/${p.deaths}/${p.assists}로 팀 교전에 꾸준히 합류함.`;
    }

    // 1-Line Must Fix (strictly honest & role-aware)
    let mustFix = '';
    if (p.preObjectiveDeaths >= 1) {
      mustFix = `오브젝트 45초 전 사망 ${p.preObjectiveDeaths}회 — 용·바론 카운트다운 시 단독 전진 금지.`;
    } else if (p.isolatedDeaths >= 2) {
      mustFix = `단독 고립사 ${p.isolatedDeaths}회 — 상대 미아 시 사이드 1웨이브 욕심 버리고 후퇴 필요.`;
    } else if (p.goldDiff15 <= -600) {
      mustFix = `15분 ${formatSigned(p.goldDiff15)}G(CS ${formatSigned(p.csDiff15)}) 열세 — 초반 무리한 딜교환 줄이고 경험치·CS 방어 우선.`;
    } else if (p.role === 'ADC' && (p.deaths >= 6 || surv < 45)) {
      mustFix = `원딜 ${p.deaths}데스(한타 생존율 ${surv}%) — 상대 진입기 빠진 뒤 딜 포지션 잡기 필수.`;
    } else if (p.role === 'SUP' && p.controlWardsBought < 4) {
      mustFix = `서폿 제어와드 ${p.controlWardsBought}개 부족 — 오브젝트 1분 전 제어와드 2개 상시 구비 필요.`;
    } else if (p.goldHoardMinutes >= 3) {
      mustFix = `1,300G+ 귀환 지연 ${p.goldHoardMinutes}분 — 코어·재료 타이밍에 즉시 귀환해 화력 공백 제거.`;
    } else if (p.role !== 'SUP' && cspm > 0 && cspm < 5.8) {
      mustFix = `분당 CS ${cspm} 저조 — 중반 의미 없는 대치 줄이고 사이드·미드 웨이브 수급 유지 필요.`;
    } else if (p.controlWardsBought < Math.floor(ROLE_CW_TARGETS[p.role] || 2)) {
      mustFix = `제어와드 ${p.controlWardsBought}개(권장 ${ROLE_CW_TARGETS[p.role]}개) — 귀환 시 75G 시야 투자 보강 필요.`;
    } else if (p.killParticipation < 45) {
      mustFix = `킬 관여율 ${p.killParticipation}%로 저조 — 강사이드·오브젝트 턴 합류 타이밍 15초 앞당기기.`;
    } else {
      mustFix = `큰 실수는 없었으나 다음 판 유효 딜(${effDmg}%)·포탑 철거(${turDmg.toLocaleString()}) 전환을 한 단계 끌어올릴 여지 있음.`;
    }

    return {
      memberKey: p.memberKey,
      displayName: p.displayName,
      role: p.role,
      championName: p.championName,
      kills: p.kills,
      deaths: p.deaths,
      assists: p.assists,
      goldDiff15: p.goldDiff15,
      csDiff15: p.csDiff15,
      cspm,
      effectiveDamageRatio: effDmg,
      valueDeaths: valD,
      totalDeaths: p.totalDeaths,
      damageDealtToObjectives: objDmg,
      damageDealtToTurrets: turDmg,
      timeCCingOthers: ccSec,
      teamfightSurvivalRate: surv,
      didWell,
      mustFix,
    };
  });

  // Single Next-Game Promise directly derived from THIS match's #1 flaw
  let nextGamePromise: LatestMatchReport['nextGamePromise'];
  if (match.throwPoint || impact.totalPreObjDeaths >= 2) {
    nextGamePromise = {
      timingTag: '오브젝트 45초 전',
      title: '오브젝트 45초 전 단독 행동 금지 & 5인 동반 합류로 역전 차단',
      voiceScript:
        '“용/바론 45초 전이다! 아무도 혼자 시야·라인 나가지 말고 5명 같이 붙어서 먼저 자리 잡자!”',
      whyNow: `이 경기에서 오브젝트 직전 데스 ${impact.totalPreObjDeaths}회${match.throwPoint ? ` 및 ${match.throwPoint.minute}분 역전 분기점` : ''}이(가) 발생했습니다.`,
      currentValue: `직전 데스 ${impact.totalPreObjDeaths}회`,
      goalValue: '다음 판 0~1회 이하',
      metricKey: 'lead_conversion_throw',
      difficulty: 'medium',
    };
  } else if (objVisionRate < 50 && objTotal > 0) {
    nextGamePromise = {
      timingTag: '오브젝트 60초 전',
      title: '오브젝트 60초 전 서폿·정글 동반 선시야 + 미드 웨이브 선푸시',
      voiceScript:
        '“오브젝트 1분 남았어! 미드 먼저 밀고 서폿·정글 같이 제어와드 2개 먼저 박자!”',
      whyNow: `이 경기 60초 전 시야 준비율이 ${objVisionRate}%에 그쳐 오브젝트 확보(${objSecured}/${objTotal})에서 밀렸습니다.`,
      currentValue: `선시야 ${objVisionRate}%`,
      goalValue: '다음 판 65% 이상',
      metricKey: 'objective_vision_60s',
      difficulty: 'easy',
    };
  } else if (impact.totalIsolatedDeaths >= 4) {
    nextGamePromise = {
      timingTag: '중반 15분 이후 사이드',
      title: '상대 2명 이상 미아 시 사이드 1웨이브 포기 & 본대 합류',
      voiceScript:
        '“상대 2명 안 보여! 사이드 한 웨이브 더 먹지 말고 바로 2차 포탑 선까지 빼자!”',
      whyNow: `이 경기에서 팀 단독 고립사가 ${impact.totalIsolatedDeaths}회 발생해 상대에게 무료 골드를 내줬습니다.`,
      currentValue: `고립사 ${impact.totalIsolatedDeaths}회`,
      goalValue: '다음 판 팀 합산 2회 이하',
      metricKey: 'fatal_deaths',
      difficulty: 'easy',
    };
  } else {
    nextGamePromise = {
      timingTag: '강사이드 6~14분',
      title: '유리한 강사이드 웨이브 선푸시 직후 3인 유충·용 턴 환전',
      voiceScript:
        '“우리 강사이드 주도권 있어! 웨이브 박고 바로 3명이서 유충·첫 용 시야 잠그자!”',
      whyNow: `${strongSideSummary} — 유리한 라인의 턴을 팀 오브젝트로 바로 연결하는 루틴을 굳힐 차례입니다.`,
      currentValue: `오브젝트 확보 ${objSecureRate}%`,
      goalValue: '다음 판 오브젝트 확보 65%+',
      metricKey: 'early_skirmish_join',
      difficulty: 'easy',
    };
  }

  return {
    match,
    verdictHeadline,
    rootCauseLines,
    turningPointMinute,
    turningPointLabel,
    peakLeadGold,
    peakLeadMinute,
    laneRows,
    strongSideSummary,
    weakSideSummary,
    playerCoachings,
    nextGamePromise,
  };
}





