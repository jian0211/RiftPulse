import type { AnalyzedMatch } from '../../../shared/model/index.ts';

export interface MatchTeamImpact {
  valueDeaths: number;
  totalDeaths: number;
  valueDeathRate: number;
  effectiveDamageRatio: number;
  totalIsolatedDeaths: number;
  totalPreObjDeaths: number;
}

export function getGoldAtMinute(match: AnalyzedMatch, targetMin: number): number {
  const firstPoint = match.goldTimeline[0];
  if (!firstPoint) {
    return match.goldDiff15;
  }
  let closest = firstPoint;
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

export function getMatchTeamImpact(match: AnalyzedMatch): MatchTeamImpact {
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

  const valueDeathRate = totalDeaths > 0 ? Math.round((valueDeaths / totalDeaths) * 100) : 0;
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
