import { OBJECTIVE_LABELS } from '../../../shared/lib/index.ts';
import type {
  AnalyzedMatch,
  PlayerAggregate,
  Role,
  RosterMember,
  TeamAggregateSummary,
  ZoneCluster,
} from '../../../shared/model/index.ts';

export const OBJECTIVE_TYPES = ['VOID_GRUB', 'DRAGON', 'RIFT_HERALD', 'BARON_NASHOR'] as const;
type ObjectiveTypeKey = (typeof OBJECTIVE_TYPES)[number];

export interface ObjBucket {
  total: number;
  secured: number;
  wards: number;
  clears: number;
  numAdvSum: number;
  numAdvCount: number;
  numAdvWins: number;
}

export interface ZoneEntry {
  count: number;
  isolatedCount: number;
  preObjectiveCount: number;
  victimCounts: Map<string, number>;
  minuteSum: number;
}

export interface DuoEntry {
  members: [string, string];
  games: number;
  wins: number;
  kpSum: number;
}

export interface TeamEventState {
  objStats: Record<ObjectiveTypeKey, ObjBucket>;
  objWindowsTotal: number;
  objWindowsPrepared: number;
  objWardsSum: number;
  objClearsSum: number;
  objSecuredSum: number;
  objNumAdvSum: number;
  objNumAdvCount: number;
  earlySkirmishTotal: number;
  earlySkirmishWins: number;
  earlySkirmishAllySum: number;
  memberSkirmishJoined: Record<string, number>;
  memberSkirmishEligible: Record<string, number>;
}

export function createEmptyPlayerAggregate(member: RosterMember): PlayerAggregate {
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

export function createEmptyTeamAnalytics(
  memberOrder: string[],
  memberAggregates: Record<string, PlayerAggregate>
): TeamAggregateSummary {
  const emptySkirmishRates: Record<string, number> = {};
  for (const k of memberOrder) {
    emptySkirmishRates[k] = 0;
  }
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
    objectiveBreakdown: OBJECTIVE_TYPES.map((t) => ({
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

function recordSingleObjective(
  ow: AnalyzedMatch['objectiveWindows'][number],
  state: TeamEventState
): void {
  state.objWindowsTotal += 1;
  state.objWardsSum += ow.allyWardsPlaced60s;
  state.objClearsSum += ow.allyWardsCleared60s;
  if (ow.securedByUs) state.objSecuredSum += 1;
  if (ow.allyWardsPlaced60s >= 2 || (ow.allyWardsPlaced60s >= 1 && ow.allyWardsCleared60s >= 1)) {
    state.objWindowsPrepared += 1;
  }
  const diff =
    typeof ow.allyNearCount === 'number' && typeof ow.enemyNearCount === 'number'
      ? ow.allyNearCount - ow.enemyNearCount
      : null;
  if (diff !== null) {
    state.objNumAdvSum += diff;
    state.objNumAdvCount += 1;
  }
  const bucket = state.objStats[ow.objectiveType];
  if (!bucket) return;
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

export function recordObjectiveWindows(match: AnalyzedMatch, state: TeamEventState): void {
  for (const ow of match.objectiveWindows) {
    recordSingleObjective(ow, state);
  }
}

function collectSkirmishJoiners(
  sk: AnalyzedMatch['earlySkirmishes'][number],
  roleToMemberInMatch: Map<Role, string>,
  resolveMemberKey: (mk: string | null | undefined) => string | null
): Set<string> {
  const joinedKeys = new Set<string>();
  for (const mk of sk.allyMemberKeys || []) {
    const resolved = resolveMemberKey(mk);
    if (resolved) joinedKeys.add(resolved);
  }
  if (joinedKeys.size === 0) {
    for (const r of sk.allyRoles) {
      const mk = roleToMemberInMatch.get(r);
      if (mk) joinedKeys.add(mk);
    }
  }
  return joinedKeys;
}

export function recordEarlySkirmishes(
  match: AnalyzedMatch,
  activeMembersInMatch: Array<{ key: string; kp: number }>,
  roleToMemberInMatch: Map<Role, string>,
  resolveMemberKey: (mk: string | null | undefined) => string | null,
  state: TeamEventState
): void {
  for (const sk of match.earlySkirmishes) {
    state.earlySkirmishTotal += 1;
    if (sk.wonSkirmish) state.earlySkirmishWins += 1;
    state.earlySkirmishAllySum += sk.allyParticipants;
    for (const am of activeMembersInMatch) {
      state.memberSkirmishEligible[am.key] = (state.memberSkirmishEligible[am.key] || 0) + 1;
    }
    for (const mk of collectSkirmishJoiners(sk, roleToMemberInMatch, resolveMemberKey)) {
      state.memberSkirmishJoined[mk] = (state.memberSkirmishJoined[mk] || 0) + 1;
    }
  }
}

export function recordDeathZones(
  match: AnalyzedMatch,
  resolveMemberKey: (mk: string | null | undefined) => string | null,
  memberDisplayByKey: Map<string, string>,
  zoneMap: Map<string, ZoneEntry>
): void {
  for (const de of match.deathEvents) {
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
    const victimDisplay = (resolvedKey && memberDisplayByKey.get(resolvedKey)) || de.victimName;
    z.victimCounts.set(victimDisplay, (z.victimCounts.get(victimDisplay) || 0) + 1);
    z.minuteSum += de.timestampSec / 60;
    zoneMap.set(de.zoneLabel, z);
  }
}

export function buildVulnerableZones(zoneMap: Map<string, ZoneEntry>): ZoneCluster[] {
  return Array.from(zoneMap.entries())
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
}
