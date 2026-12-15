import { ROLE_CW_TARGETS } from '../../../shared/lib/index.ts';
import {
  type PlayerAggregate,
  type PlayerMatchMetrics,
  ROLE_LABELS,
  ROLES,
  type Role,
} from '../../../shared/model/index.ts';

export interface PlayerAccumulator {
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
  champMap: Map<string, { games: number; wins: number; k: number; d: number; a: number }>;
  history: PlayerAggregate['matchHistory'];
}

export function createPlayerAccumulator(): PlayerAccumulator {
  return {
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
}

function numOrZero(v: number | undefined): number {
  return typeof v === 'number' ? v : 0;
}

function estimateDeathsAndEff(p: PlayerMatchMetrics): {
  valDeaths: number;
  costDeaths: number;
  effDmgRatio: number;
  tfSurvival: number;
} {
  const nonFatal = Math.max(0, p.deaths - Math.max(p.isolatedDeaths, p.preObjectiveDeaths));
  const fallbackVal = Math.min(
    p.deaths,
    Math.round(
      nonFatal * (p.win ? 0.68 : 0.35) + (p.tankShare >= 26 && p.killParticipation >= 60 ? 0.5 : 0)
    )
  );
  const valDeaths = typeof p.valueDeaths === 'number' ? p.valueDeaths : fallbackVal;
  const fallbackCost = Math.min(
    Math.max(0, p.deaths - valDeaths),
    Math.max(p.isolatedDeaths, p.preObjectiveDeaths)
  );
  const costDeaths = typeof p.costlyDeaths === 'number' ? p.costlyDeaths : fallbackCost;
  const fallbackEff = Math.min(
    86,
    Math.max(
      32,
      Math.round(
        34 + p.killParticipation * 0.4 + (p.damagePerGoldRatio - 0.9) * 14 + (p.win ? 5 : -3)
      )
    )
  );
  const effDmgRatio =
    typeof p.effectiveDamageRatio === 'number' ? p.effectiveDamageRatio : fallbackEff;
  const tfSurvival =
    typeof p.teamfightSurvivalRate === 'number'
      ? p.teamfightSurvivalRate
      : Math.max(20, Math.min(92, Math.round(78 - p.deaths * 7 + (p.win ? 6 : -4))));
  return { valDeaths, costDeaths, effDmgRatio, tfSurvival };
}

function accumulateDerivedMetrics(acc: PlayerAccumulator, p: PlayerMatchMetrics): void {
  const { valDeaths, costDeaths, effDmgRatio, tfSurvival } = estimateDeathsAndEff(p);
  acc.valueDeaths += valDeaths;
  acc.costlyDeaths += costDeaths;
  acc.effectiveDmgRatioSum += effDmgRatio;
  acc.objDmgSum += numOrZero(p.damageDealtToObjectives);
  acc.turretDmgSum += numOrZero(p.damageDealtToTurrets);
  acc.ccSecSum += numOrZero(p.timeCCingOthers);
  acc.mitigatedSum += numOrZero(p.damageSelfMitigated);
  acc.tfSurvivalSum += tfSurvival;
  acc.cspmSum += numOrZero(p.cspm);
  acc.gpmSum += numOrZero(p.gpm);
  acc.soloKillsSum += numOrZero(p.soloKills);
  if (p.firstBloodInvolved) acc.firstBloodCount += 1;
}

export function accumulatePlayerMatch(
  acc: PlayerAccumulator,
  p: PlayerMatchMetrics,
  matchId: string,
  matchLabel: string
): void {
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

  accumulateDerivedMetrics(acc, p);

  const c = acc.champMap.get(p.championName) || { games: 0, wins: 0, k: 0, d: 0, a: 0 };
  c.games += 1;
  if (p.win) c.wins += 1;
  c.k += p.kills;
  c.d += p.deaths;
  c.a += p.assists;
  acc.champMap.set(p.championName, c);

  acc.history.push({
    matchId,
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
}

export function finalizePlayerAggregate(target: PlayerAggregate, acc: PlayerAccumulator): void {
  if (acc.games === 0) return;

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
      ? playedRoles.map((r) => `${ROLE_LABELS[r]} ${acc.roleCounts[r]}`).join(' · ')
      : '출전 기록 없음';
  target.expectedControlWards = Number((acc.cwTargetSum / g).toFixed(1));

  target.avgKills = Number((acc.kills / g).toFixed(1));
  target.avgDeaths = Number((acc.deaths / g).toFixed(1));
  target.avgAssists = Number((acc.assists / g).toFixed(1));
  target.avgKda = Number(((acc.kills + acc.assists) / Math.max(1, acc.deaths)).toFixed(2));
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
    acc.trinketSwapCount > 0 ? Math.round(acc.trinketSwapSum / acc.trinketSwapCount) : null;
  target.avgIsolatedDeaths = Number((acc.isolatedDeaths / g).toFixed(1));
  target.isolatedDeathRate =
    acc.totalDeaths > 0 ? Math.round((acc.isolatedDeaths / acc.totalDeaths) * 100) : 0;
  target.avgPreObjectiveDeaths = Number((acc.preObjectiveDeaths / g).toFixed(1));
  target.avgFirstCoreSec =
    acc.firstCoreCount > 0 ? Math.round(acc.firstCoreSum / acc.firstCoreCount) : null;
  target.avgGoldHoardMinutes = Number((acc.goldHoardMin / g).toFixed(1));
  target.avgGoldShare = Number((acc.goldShare / g).toFixed(1));
  target.avgDamageShare = Number((acc.damageShare / g).toFixed(1));
  target.avgTankShare = Number((acc.tankShare / g).toFixed(1));
  target.avgDamagePerGold = Number((acc.damagePerGold / g).toFixed(2));
  target.avgKp = Math.round(acc.kp / g);
  target.avgValueDeaths = Number((acc.valueDeaths / g).toFixed(1));
  target.valueDeathRate =
    acc.totalDeaths > 0 ? Math.min(100, Math.round((acc.valueDeaths / acc.totalDeaths) * 100)) : 0;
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
}
