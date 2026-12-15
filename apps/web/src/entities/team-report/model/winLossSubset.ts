import type { AnalyzedMatch } from '../../../shared/model/index.ts';

export interface MatchSubsetSummary {
  n: number;
  avgGold15: number;
  avgEarlyDeaths14m: number;
  objSecureRate: number;
  avgObjNumAdv: number | null;
  objNumAdvRate: number;
  avgIso: number;
  avgPreObj: number;
  avgCostly: number;
  avgTfSurvival: number;
  avgEffDmg: number;
  skirmishWr: number;
  avgSkJoin: number;
  throwCount: number;
  topDeathZone: string;
  topPreObjVictims: string;
  topIsoVictims: string;
}

interface SubsetAccumulator {
  gold15Sum: number;
  earlyDeathsSum: number;
  objTotal: number;
  objSecured: number;
  objNumAdvSum: number;
  objNumAdvCount: number;
  objNumAdvWins: number;
  isoSum: number;
  preObjSum: number;
  costlySum: number;
  tfSurvSum: number;
  tfSurvCount: number;
  effDmgSum: number;
  effDmgCount: number;
  skTotal: number;
  skWins: number;
  skAllies: number;
  throwCount: number;
  zoneCounts: Map<string, number>;
  preObjByPlayer: Map<string, number>;
  isoByPlayer: Map<string, number>;
}

function createEmptySubsetSummary(): MatchSubsetSummary {
  return {
    n: 0,
    avgGold15: 0,
    avgEarlyDeaths14m: 0,
    objSecureRate: 0,
    avgObjNumAdv: null,
    objNumAdvRate: 0,
    avgIso: 0,
    avgPreObj: 0,
    avgCostly: 0,
    avgTfSurvival: 0,
    avgEffDmg: 0,
    skirmishWr: 0,
    avgSkJoin: 0,
    throwCount: 0,
    topDeathZone: '-',
    topPreObjVictims: '-',
    topIsoVictims: '-',
  };
}

function accumulateMatchPlayers(m: AnalyzedMatch, acc: SubsetAccumulator): void {
  const survVals = m.players
    .map((p) => p.teamfightSurvivalRate)
    .filter((v): v is number => typeof v === 'number');
  if (survVals.length > 0) {
    acc.tfSurvSum += survVals.reduce((s, v) => s + v, 0) / survVals.length;
    acc.tfSurvCount += 1;
  }

  const effVals = m.players
    .filter((p) => p.role !== 'SUP')
    .map((p) => p.effectiveDamageRatio)
    .filter((v): v is number => typeof v === 'number');
  if (effVals.length > 0) {
    acc.effDmgSum += effVals.reduce((s, v) => s + v, 0) / effVals.length;
    acc.effDmgCount += 1;
  }

  for (const p of m.players) {
    acc.isoSum += p.isolatedDeaths;
    acc.preObjSum += p.preObjectiveDeaths;
    acc.costlySum += p.costlyDeaths ?? 0;
    if (p.preObjectiveDeaths > 0) {
      acc.preObjByPlayer.set(
        p.displayName,
        (acc.preObjByPlayer.get(p.displayName) || 0) + p.preObjectiveDeaths
      );
    }
    if (p.isolatedDeaths > 0) {
      acc.isoByPlayer.set(
        p.displayName,
        (acc.isoByPlayer.get(p.displayName) || 0) + p.isolatedDeaths
      );
    }
  }
}

function accumulateObjectives(m: AnalyzedMatch, acc: SubsetAccumulator): void {
  for (const w of m.objectiveWindows) {
    acc.objTotal += 1;
    if (w.securedByUs) acc.objSecured += 1;
    if (typeof w.allyNearCount !== 'number' || typeof w.enemyNearCount !== 'number') continue;
    const diff = w.allyNearCount - w.enemyNearCount;
    acc.objNumAdvSum += diff;
    acc.objNumAdvCount += 1;
    if (diff >= 0) acc.objNumAdvWins += 1;
  }
}

function accumulateMatchEvents(m: AnalyzedMatch, acc: SubsetAccumulator): void {
  accumulateObjectives(m, acc);

  for (const sk of m.earlySkirmishes) {
    acc.skTotal += 1;
    if (sk.wonSkirmish) acc.skWins += 1;
    acc.skAllies += sk.allyParticipants;
  }

  for (const d of m.deathEvents) {
    if (d.isIsolated || d.nearObjective) {
      acc.zoneCounts.set(d.zoneLabel, (acc.zoneCounts.get(d.zoneLabel) || 0) + 1);
    }
  }
}

function formatTopNames(map: Map<string, number>): string {
  const sorted = Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2);
  if (sorted.length === 0) return '-';
  return sorted.map(([name, cnt]) => `${name} ${cnt}회`).join(', ');
}

export function summarizeMatchSubset(list: AnalyzedMatch[]): MatchSubsetSummary {
  const n = list.length;
  if (n === 0) {
    return createEmptySubsetSummary();
  }

  const acc: SubsetAccumulator = {
    gold15Sum: 0,
    earlyDeathsSum: 0,
    objTotal: 0,
    objSecured: 0,
    objNumAdvSum: 0,
    objNumAdvCount: 0,
    objNumAdvWins: 0,
    isoSum: 0,
    preObjSum: 0,
    costlySum: 0,
    tfSurvSum: 0,
    tfSurvCount: 0,
    effDmgSum: 0,
    effDmgCount: 0,
    skTotal: 0,
    skWins: 0,
    skAllies: 0,
    throwCount: 0,
    zoneCounts: new Map<string, number>(),
    preObjByPlayer: new Map<string, number>(),
    isoByPlayer: new Map<string, number>(),
  };

  for (const m of list) {
    acc.gold15Sum += m.goldDiff15;
    acc.earlyDeathsSum += (m.deathEvents || []).filter((d) => d.timestampSec <= 840).length;
    if (m.throwPoint) acc.throwCount += 1;
    accumulateMatchPlayers(m, acc);
    accumulateMatchEvents(m, acc);
  }

  const topDeathZone =
    Array.from(acc.zoneCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
    '강가 · 오브젝트 주변';

  return {
    n,
    avgGold15: Math.round(acc.gold15Sum / n),
    avgEarlyDeaths14m: Number((acc.earlyDeathsSum / n).toFixed(1)),
    objSecureRate: acc.objTotal > 0 ? Math.round((acc.objSecured / acc.objTotal) * 100) : 0,
    avgObjNumAdv:
      acc.objNumAdvCount > 0 ? Number((acc.objNumAdvSum / acc.objNumAdvCount).toFixed(2)) : null,
    objNumAdvRate:
      acc.objNumAdvCount > 0 ? Math.round((acc.objNumAdvWins / acc.objNumAdvCount) * 100) : 0,
    avgIso: Number((acc.isoSum / n).toFixed(1)),
    avgPreObj: Number((acc.preObjSum / n).toFixed(1)),
    avgCostly: Number((acc.costlySum / n).toFixed(1)),
    avgTfSurvival: acc.tfSurvCount > 0 ? Math.round(acc.tfSurvSum / acc.tfSurvCount) : 50,
    avgEffDmg: acc.effDmgCount > 0 ? Math.round(acc.effDmgSum / acc.effDmgCount) : 45,
    skirmishWr: acc.skTotal > 0 ? Math.round((acc.skWins / acc.skTotal) * 100) : 0,
    avgSkJoin: acc.skTotal > 0 ? Number((acc.skAllies / acc.skTotal).toFixed(1)) : 0,
    throwCount: acc.throwCount,
    topDeathZone,
    topPreObjVictims: formatTopNames(acc.preObjByPlayer),
    topIsoVictims: formatTopNames(acc.isoByPlayer),
  };
}
