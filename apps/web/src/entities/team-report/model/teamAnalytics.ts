import type {
  AnalyzedMatch,
  PlayerAggregate,
  Role,
  RosterMember,
  TeamAggregateSummary,
} from '../../../shared/model/index.ts';
import {
  accumulatePlayerMatch,
  createPlayerAccumulator,
  finalizePlayerAggregate,
  type PlayerAccumulator,
} from './playerAccumulator.ts';
import { generateQuickWinRecommendations } from './quickWinRecommendations.ts';
import {
  buildVulnerableZones,
  createEmptyTeamAnalytics,
  type DuoEntry,
  recordDeathZones,
  recordEarlySkirmishes,
  recordObjectiveWindows,
  type TeamEventState,
  type ZoneEntry,
} from './teamAnalyticsEvents.ts';
import {
  buildDuoSynergies,
  buildObjectiveBreakdown,
  createMemberResolver,
  makeEmptyBucket,
  recordDuoSynergies,
} from './teamAnalyticsSynergy.ts';
import { computeWinLossCommonAnalysis } from './winLossAnalysis.ts';

function safeRate(numerator: number, denominator: number): number {
  return denominator > 0 ? Math.round((numerator / denominator) * 100) : 0;
}

function safeAvg(sum: number, count: number, decimals = 1): number {
  return count > 0 ? Number((sum / count).toFixed(decimals)) : 0;
}

interface TeamTotals {
  wins: number;
  durationSum: number;
  goldDiff15Sum: number;
  totalTeamControlWards: number;
  totalTeamPreObjDeaths: number;
  totalTeamTfSurvivalSum: number;
  totalTeamTfSurvivalMatches: number;
  leadAt15Count: number;
  leadAt15Wins: number;
  throwMatchesCount: number;
}

function accumulateMatchStats(params: {
  m: AnalyzedMatch;
  matchLabel: string;
  totals: TeamTotals;
  compMap: Map<string, { games: number; wins: number }>;
  duoMap: Map<string, DuoEntry>;
  zoneMap: Map<string, ZoneEntry>;
  eventState: TeamEventState;
  pAcc: Record<string, PlayerAccumulator>;
  memberOrder: string[];
  memberDisplayByKey: Map<string, string>;
  resolveMemberKey: (
    memberKey: string | null | undefined,
    gameName?: string,
    tagLine?: string
  ) => string | null;
}): void {
  const { m, matchLabel, totals, compMap, duoMap, zoneMap, eventState, pAcc } = params;
  if (m.win) totals.wins += 1;
  totals.durationSum += m.gameDurationSec;
  totals.goldDiff15Sum += m.goldDiff15;
  if (m.goldDiff15 >= 500) {
    totals.leadAt15Count += 1;
    if (m.win) totals.leadAt15Wins += 1;
  }
  if (m.throwPoint) totals.throwMatchesCount += 1;

  const compEntry = compMap.get(m.compTag) || { games: 0, wins: 0 };
  compEntry.games += 1;
  if (m.win) compEntry.wins += 1;
  compMap.set(m.compTag, compEntry);

  recordObjectiveWindows(m, eventState);
  totals.totalTeamPreObjDeaths += m.players.reduce((s, p) => s + (p.preObjectiveDeaths || 0), 0);
  const survVals = m.players
    .map((p) => p.teamfightSurvivalRate)
    .filter((v): v is number => typeof v === 'number');
  if (survVals.length > 0) {
    totals.totalTeamTfSurvivalSum += survVals.reduce((s, v) => s + v, 0) / survVals.length;
    totals.totalTeamTfSurvivalMatches += 1;
  }

  const activeMembers: Array<{ key: string; kp: number }> = [];
  const roleToMember = new Map<Role, string>();
  for (const p of m.players) {
    totals.totalTeamControlWards += p.controlWardsBought;
    const mKey = params.resolveMemberKey(p.memberKey, p.gameName, p.tagLine);
    const acc = mKey ? pAcc[mKey] : undefined;
    if (!mKey || !acc) continue;
    roleToMember.set(p.role, mKey);
    activeMembers.push({ key: mKey, kp: p.killParticipation });
    accumulatePlayerMatch(acc, p, m.matchId, matchLabel);
  }

  recordDuoSynergies(activeMembers, params.memberOrder, m.win, duoMap);
  recordEarlySkirmishes(m, activeMembers, roleToMember, params.resolveMemberKey, eventState);
  recordDeathZones(m, params.resolveMemberKey, params.memberDisplayByKey, zoneMap);
}

export function computeTeamAnalytics(
  matches: AnalyzedMatch[],
  roster: RosterMember[]
): TeamAggregateSummary {
  const sorted = [...matches].sort((a, b) => b.gameCreation - a.gameCreation);
  const totalMatches = sorted.length;
  const memberOrder = roster.map((r) => r.memberKey);
  const memberAggregates: Record<string, PlayerAggregate> = {};
  const { memberDisplayByKey, resolveMemberKey } = createMemberResolver(roster, memberAggregates);

  if (totalMatches === 0) {
    return createEmptyTeamAnalytics(memberOrder, memberAggregates);
  }

  const totals: TeamTotals = {
    wins: 0,
    durationSum: 0,
    goldDiff15Sum: 0,
    totalTeamControlWards: 0,
    totalTeamPreObjDeaths: 0,
    totalTeamTfSurvivalSum: 0,
    totalTeamTfSurvivalMatches: 0,
    leadAt15Count: 0,
    leadAt15Wins: 0,
    throwMatchesCount: 0,
  };

  const eventState: TeamEventState = {
    objStats: {
      VOID_GRUB: makeEmptyBucket(),
      DRAGON: makeEmptyBucket(),
      RIFT_HERALD: makeEmptyBucket(),
      BARON_NASHOR: makeEmptyBucket(),
    },
    objWindowsTotal: 0,
    objWindowsPrepared: 0,
    objWardsSum: 0,
    objClearsSum: 0,
    objSecuredSum: 0,
    objNumAdvSum: 0,
    objNumAdvCount: 0,
    earlySkirmishTotal: 0,
    earlySkirmishWins: 0,
    earlySkirmishAllySum: 0,
    memberSkirmishJoined: {},
    memberSkirmishEligible: {},
  };

  const pAcc: Record<string, PlayerAccumulator> = {};
  for (const key of memberOrder) {
    eventState.memberSkirmishJoined[key] = 0;
    eventState.memberSkirmishEligible[key] = 0;
    pAcc[key] = createPlayerAccumulator();
  }

  const compMap = new Map<string, { games: number; wins: number }>();
  const duoMap = new Map<string, DuoEntry>();
  const zoneMap = new Map<string, ZoneEntry>();

  sorted.forEach((m, idx) => {
    accumulateMatchStats({
      m,
      matchLabel: `#${totalMatches - idx}`,
      totals,
      compMap,
      duoMap,
      zoneMap,
      eventState,
      pAcc,
      memberOrder,
      memberDisplayByKey,
      resolveMemberKey,
    });
  });

  for (const key of memberOrder) {
    const acc = pAcc[key];
    const target = memberAggregates[key];
    if (acc && target) finalizePlayerAggregate(target, acc);
  }

  const vulnerableZones = buildVulnerableZones(zoneMap);
  const memberSkirmishJoinRates: Record<string, number> = {};
  for (const k of memberOrder) {
    memberSkirmishJoinRates[k] = safeRate(
      eventState.memberSkirmishJoined[k] || 0,
      eventState.memberSkirmishEligible[k] || 0
    );
  }

  const objTotal = eventState.objWindowsTotal;
  const objectiveSecureRate = safeRate(eventState.objSecuredSum, objTotal);
  const leadConversionRate = safeRate(totals.leadAt15Wins, totals.leadAt15Count);
  const avgObjNumAdv =
    eventState.objNumAdvCount > 0
      ? Number((eventState.objNumAdvSum / eventState.objNumAdvCount).toFixed(2))
      : null;
  const avgTeamfightSurvivalRate =
    totals.totalTeamTfSurvivalMatches > 0
      ? Math.round(totals.totalTeamTfSurvivalSum / totals.totalTeamTfSurvivalMatches)
      : 50;
  const avgPreObjectiveDeathsPerGame = Number(
    (totals.totalTeamPreObjDeaths / totalMatches).toFixed(1)
  );
  const skTotal = eventState.earlySkirmishTotal;
  const earlySkirmishWinRate = safeRate(eventState.earlySkirmishWins, skTotal);
  const avgSkirmishAllyJoiners = safeAvg(eventState.earlySkirmishAllySum, skTotal);

  return {
    totalMatches,
    wins: totals.wins,
    winRate: Math.round((totals.wins / totalMatches) * 100),
    avgDurationSec: Math.round(totals.durationSum / totalMatches),
    avgGoldDiff15: Math.round(totals.goldDiff15Sum / totalMatches),
    avgControlWardsPerGame: Number((totals.totalTeamControlWards / totalMatches).toFixed(1)),
    objectiveVisionScoreRate: safeRate(eventState.objWindowsPrepared, objTotal),
    avgAllyWardsBeforeObj: safeAvg(eventState.objWardsSum, objTotal),
    avgAllyClearsBeforeObj: safeAvg(eventState.objClearsSum, objTotal),
    objectiveSecureRate,
    avgObjNumAdv,
    avgTeamfightSurvivalRate,
    avgPreObjectiveDeathsPerGame,
    objectiveBreakdown: buildObjectiveBreakdown(eventState.objStats),
    earlySkirmishTotal: skTotal,
    earlySkirmishWinRate,
    avgSkirmishAllyJoiners,
    memberSkirmishJoinRates,
    leadAt15Count: totals.leadAt15Count,
    leadAt15Wins: totals.leadAt15Wins,
    leadConversionRate,
    throwMatchesCount: totals.throwMatchesCount,
    compSynergies: Array.from(compMap.entries())
      .map(([compTag, c]) => ({
        compTag,
        games: c.games,
        wins: c.wins,
        winRate: Math.round((c.wins / c.games) * 100),
      }))
      .sort((a, b) => b.games - a.games || b.winRate - a.winRate),
    duoSynergies: buildDuoSynergies(duoMap, memberDisplayByKey),
    vulnerableZones,
    memberOrder,
    memberAggregates,
    quickWins: generateQuickWinRecommendations({
      memberOrder,
      memberAggregates,
      avgObjNumAdv,
      objectiveSecureRate,
      avgTeamfightSurvivalRate,
      avgPreObjectiveDeathsPerGame,
      earlySkirmishWinRate,
      avgSkirmishAllyJoiners,
      leadAt15Count: totals.leadAt15Count,
      leadConversionRate,
      throwMatchesCount: totals.throwMatchesCount,
      vulnerableZones,
    }),
    winLossAnalysis: computeWinLossCommonAnalysis(matches),
  };
}
