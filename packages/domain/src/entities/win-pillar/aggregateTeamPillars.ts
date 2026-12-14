import {
  averageNumbers,
  averageOptional,
  computeWinRateSplit,
  round1,
  round2,
} from '../shared/index.ts';
import { evaluateMatchPillarsFromMetrics } from './evaluateMatchPillars.ts';
import { extractPillarMetrics } from './extractPillarMetrics.ts';
import { WIN_PILLARS_POLICY } from './policy.ts';
import type {
  MatchPillarMetrics,
  TeamFourPillarSummaryResult,
  TeamPillarEvidenceItem,
  WinPillarId,
  WinPillarMatchInput,
} from './schema.ts';

function pooledObjNumAdv(rows: readonly MatchPillarMetrics[]): number | null {
  const totalObj = rows.reduce((s, r) => s + r.objTotal, 0);
  if (totalObj === 0) return null;
  const sum = rows.reduce((s, r) => s + r.objNumAdvSum, 0);
  return round2(sum / totalObj);
}

export function computeTeamPillarEvidence(
  matches: readonly WinPillarMatchInput[]
): TeamPillarEvidenceItem[] {
  const rows = matches.map((m, idx) => extractPillarMetrics(m, idx));
  const wins = rows.filter((r) => r.win);
  const losses = rows.filter((r) => !r.win);

  const winGd15 = averageOptional(wins.map((r) => r.gd15));
  const lossGd15 = averageOptional(losses.map((r) => r.gd15));
  const winSurv = averageOptional(wins.map((r) => r.tfSurvival));
  const lossSurv = averageOptional(losses.map((r) => r.tfSurvival));

  return [
    {
      id: 'early',
      order: 1,
      winAvg: winGd15 !== null ? Math.round(winGd15) : null,
      lossAvg: lossGd15 !== null ? Math.round(lossGd15) : null,
      split: computeWinRateSplit(rows, (r) =>
        r.gd15 !== null ? r.gd15 >= WIN_PILLARS_POLICY.early.passMinGd15 : null
      ),
    },
    {
      id: 'objective',
      order: 2,
      winAvg: pooledObjNumAdv(wins),
      lossAvg: pooledObjNumAdv(losses),
      split: computeWinRateSplit(rows, (r) =>
        r.objNumAdv !== null ? r.objNumAdv >= WIN_PILLARS_POLICY.objective.passMinNumAdv : null
      ),
    },
    {
      id: 'risk',
      order: 3,
      winAvg: wins.length > 0 ? round1(averageNumbers(wins.map((r) => r.preObjDeaths))) : null,
      lossAvg: losses.length > 0 ? round1(averageNumbers(losses.map((r) => r.preObjDeaths))) : null,
      split: computeWinRateSplit(
        rows,
        (r) => r.preObjDeaths <= WIN_PILLARS_POLICY.risk.passMaxPreObjDeaths
      ),
    },
    {
      id: 'combat',
      order: 4,
      winAvg: winSurv !== null ? Math.round(winSurv) : null,
      lossAvg: lossSurv !== null ? Math.round(lossSurv) : null,
      split: computeWinRateSplit(rows, (r) =>
        r.tfSurvival !== null ? r.tfSurvival >= WIN_PILLARS_POLICY.combat.passMinSurvival : null
      ),
    },
  ];
}

export function computeTeamPillarSummary(
  matches: readonly WinPillarMatchInput[]
): TeamFourPillarSummaryResult {
  const n = matches.length;
  if (n === 0) {
    return {
      matchCount: 0,
      avgPassCount: 0,
      threePlusCount: 0,
      threePlusRate: 0,
      threePlusWinRate: null,
      underThreeWinRate: null,
      avgGd15: null,
      avgEarlyDeaths14m: 0,
      avgObjNumAdv: null,
      objSecureRate: null,
      avgPreObjDeaths: 0,
      avgCostlyDeaths: 0,
      avgIsolatedDeaths: 0,
      avgTfSurvival: null,
      avgEffDmgRatio: null,
      pillarPassRates: { early: 0, objective: 0, risk: 0, combat: 0 },
    };
  }

  const evals = matches.map((m, idx) =>
    evaluateMatchPillarsFromMetrics(extractPillarMetrics(m, idx))
  );
  const rows = evals.map((e) => e.metrics);

  const minPass = WIN_PILLARS_POLICY.quadrant.teamMinPassCount;
  const threePlus = evals.filter((e) => e.passCount >= minPass);
  const underThree = evals.filter((e) => e.passCount < minPass);

  const passCounts: Record<WinPillarId, number> = {
    early: 0,
    objective: 0,
    risk: 0,
    combat: 0,
  };
  for (const ev of evals) {
    for (const pillar of ev.pillars) {
      if (pillar.status === 'pass') {
        passCounts[pillar.id] += 1;
      }
    }
  }

  const totalObj = rows.reduce((s, r) => s + r.objTotal, 0);
  const totalSecured = rows.reduce((s, r) => s + r.objSecured, 0);
  const avgGd15Raw = averageOptional(rows.map((r) => r.gd15));
  const avgSurvRaw = averageOptional(rows.map((r) => r.tfSurvival));
  const avgEffRaw = averageOptional(rows.map((r) => r.effDmgRatio));

  return {
    matchCount: n,
    avgPassCount: round1(evals.reduce((s, e) => s + e.passCount, 0) / n),
    threePlusCount: threePlus.length,
    threePlusRate: Math.round((threePlus.length / n) * 100),
    threePlusWinRate:
      threePlus.length > 0
        ? Math.round((threePlus.filter((e) => e.win).length / threePlus.length) * 100)
        : null,
    underThreeWinRate:
      underThree.length > 0
        ? Math.round((underThree.filter((e) => e.win).length / underThree.length) * 100)
        : null,
    avgGd15: avgGd15Raw !== null ? Math.round(avgGd15Raw) : null,
    avgEarlyDeaths14m: round1(averageNumbers(rows.map((r) => r.earlyDeaths14m))),
    avgObjNumAdv: pooledObjNumAdv(rows),
    objSecureRate: totalObj > 0 ? Math.round((totalSecured / totalObj) * 100) : null,
    avgPreObjDeaths: round1(averageNumbers(rows.map((r) => r.preObjDeaths))),
    avgCostlyDeaths: round1(averageNumbers(rows.map((r) => r.costlyDeaths))),
    avgIsolatedDeaths: round1(averageNumbers(rows.map((r) => r.isolatedDeaths))),
    avgTfSurvival: avgSurvRaw !== null ? Math.round(avgSurvRaw) : null,
    avgEffDmgRatio: avgEffRaw !== null ? Math.round(avgEffRaw) : null,
    pillarPassRates: {
      early: Math.round((passCounts.early / n) * 100),
      objective: Math.round((passCounts.objective / n) * 100),
      risk: Math.round((passCounts.risk / n) * 100),
      combat: Math.round((passCounts.combat / n) * 100),
    },
  };
}
