import { extractPillarMetrics } from './extractPillarMetrics.ts';
import { WIN_PILLARS_POLICY } from './policy.ts';
import type {
  MatchFourPillarsResult,
  MatchPillarMetrics,
  PillarStatus,
  SinglePillarResult,
  WinPillarMatchInput,
} from './schema.ts';

function evaluateEarlyStatus(r: MatchPillarMetrics): PillarStatus {
  const p = WIN_PILLARS_POLICY.early;
  if (r.gd15 === null) {
    return r.earlyDeaths14m <= p.warnMaxDeaths ? 'warn' : 'fail';
  }
  if (r.gd15 >= p.passMinGd15 && r.earlyDeaths14m <= p.passMaxDeaths) return 'pass';
  if (r.gd15 >= p.warnMinGd15 && r.earlyDeaths14m <= p.warnMaxDeaths) return 'warn';
  return 'fail';
}

function evaluateObjectiveStatus(r: MatchPillarMetrics): PillarStatus {
  const p = WIN_PILLARS_POLICY.objective;
  if (r.objWinRate === null) return 'warn';
  const numAdvMet = r.objNumAdv === null || r.objNumAdv >= p.passMinNumAdv;
  if (r.objWinRate >= p.passMinSecureRate && numAdvMet) return 'pass';
  if (
    r.objWinRate >= p.warnMinSecureRate ||
    (r.objNumAdv !== null && r.objNumAdv >= p.passMinNumAdv)
  ) {
    return 'warn';
  }
  return 'fail';
}

function evaluateRiskStatus(r: MatchPillarMetrics): PillarStatus {
  const p = WIN_PILLARS_POLICY.risk;
  if (r.preObjDeaths <= p.passMaxPreObjDeaths && r.costlyDeaths <= p.passMaxCostlyDeaths) {
    return 'pass';
  }
  if (r.preObjDeaths <= p.warnMaxPreObjDeaths && r.costlyDeaths <= p.warnMaxCostlyDeaths) {
    return 'warn';
  }
  return 'fail';
}

function evaluateCombatStatus(r: MatchPillarMetrics): PillarStatus {
  const p = WIN_PILLARS_POLICY.combat;
  if (r.tfSurvival === null && r.effDmgRatio === null) return 'warn';
  if (r.tfSurvival !== null && r.effDmgRatio !== null) {
    if (r.tfSurvival >= p.passMinSurvival && r.effDmgRatio >= p.passMinEffDmg) return 'pass';
    if (r.tfSurvival >= p.warnMinSurvival || r.effDmgRatio >= p.warnMinEffDmg) return 'warn';
    return 'fail';
  }
  const survOk = r.tfSurvival !== null && r.tfSurvival >= p.warnMinSurvival;
  const effOk = r.effDmgRatio !== null && r.effDmgRatio >= p.warnMinEffDmg;
  return survOk || effOk ? 'warn' : 'fail';
}

export function evaluateMatchPillarsFromMetrics(
  metrics: MatchPillarMetrics
): MatchFourPillarsResult {
  const pillars: [SinglePillarResult, SinglePillarResult, SinglePillarResult, SinglePillarResult] =
    [
      { id: 'early', order: 1, status: evaluateEarlyStatus(metrics) },
      { id: 'objective', order: 2, status: evaluateObjectiveStatus(metrics) },
      { id: 'risk', order: 3, status: evaluateRiskStatus(metrics) },
      { id: 'combat', order: 4, status: evaluateCombatStatus(metrics) },
    ];
  const passCount = pillars.filter((p) => p.status === 'pass').length;
  return {
    win: metrics.win,
    metrics,
    pillars,
    passCount,
  };
}

export function evaluateMatchFourPillars(input: WinPillarMatchInput): MatchFourPillarsResult {
  const metrics = extractPillarMetrics(input, 0);
  return evaluateMatchPillarsFromMetrics(metrics);
}
