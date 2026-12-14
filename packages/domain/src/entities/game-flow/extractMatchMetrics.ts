import { averageNumbers } from '../shared/index.ts';
import { GAME_FLOW_POLICY } from './policy.ts';
import type { ParsedGameFlowMatchInput } from './schema.ts';

export interface MatchFlowMetrics {
  win: boolean;
  gd15: number | null;
  earlyDeaths14m: number;
  skirmishTotal: number;
  skirmishWins: number;
  objTotal: number;
  objSecured: number;
  objGather3PlusCount: number;
  objBlindCount: number;
  objNumAdvSum: number;
  objCleanAftermathCount: number;
  teamVspmSum: number;
  visionShare4Plus: boolean;
  teamWardsKilled: number;
  preObjDeaths: number;
  isolatedDeaths: number;
  valueDeaths: number;
  totalDeaths: number;
  hasThrow: boolean;
  tfSurvival: number | null;
  effDmgRatio: number | null;
  turretDmg: number;
  missedOppCount: number;
}

export function extractMatchFlowMetrics(match: ParsedGameFlowMatchInput): MatchFlowMetrics {
  const { players, objectives } = match;
  const earlyCutoff = GAME_FLOW_POLICY.earlyLane.scoring.earlyDeathCutoffSec;

  const earlyDeaths14m = match.earlyDeathTimestampsSec.filter((sec) => sec <= earlyCutoff).length;
  const objTotal = objectives.length;
  const objSecured = objectives.filter((o) => o.securedByUs === true).length;
  const objGather3PlusCount = objectives.filter(
    (o) => (o.allyNearCount ?? 0) >= GAME_FLOW_POLICY.objectiveSetup.scoring.gatherMinAllies
  ).length;
  const objBlindCount = objectives.filter((o) => o.setupStatus === 'blind').length;
  const objNumAdvSum = objectives.reduce(
    (sum, o) => sum + ((o.allyNearCount ?? 0) - (o.enemyNearCount ?? 0)),
    0
  );
  const objCleanAftermathCount = objectives.filter(
    (o) => o.aftermathRating === 'snowball' || o.aftermathRating === 'clean_reset'
  ).length;

  const teamVspmSum = players.reduce((sum, p) => sum + (p.vspm ?? 0), 0);
  const visionShareBuyers = players.filter((p) => (p.controlWardsBought ?? 0) >= 1).length;
  const visionShare4Plus =
    visionShareBuyers >= GAME_FLOW_POLICY.visionControl.scoring.visionShareMinBuyers;
  const teamWardsKilled = players.reduce((sum, p) => sum + (p.wardsKilled ?? 0), 0);

  const preObjDeaths = players.reduce((sum, p) => sum + (p.preObjectiveDeaths ?? 0), 0);
  const isolatedDeaths = players.reduce((sum, p) => sum + (p.isolatedDeaths ?? 0), 0);
  const valueDeaths = players.reduce((sum, p) => sum + (p.valueDeaths ?? 0), 0);
  const totalDeaths = players.reduce((sum, p) => sum + (p.totalDeaths ?? p.deaths ?? 0), 0);

  const survVals = players
    .map((p) => p.teamfightSurvivalRate)
    .filter((v): v is number => typeof v === 'number');
  const tfSurvival = survVals.length > 0 ? averageNumbers(survVals) : null;

  const effVals = players
    .filter((p) => p.role !== 'SUP')
    .map((p) => p.effectiveDamageRatio)
    .filter((v): v is number => typeof v === 'number');
  const effDmgRatio = effVals.length > 0 ? averageNumbers(effVals) : null;

  const turretDmg = players.reduce((sum, p) => sum + (p.damageDealtToTurrets ?? 0), 0);

  return {
    win: match.win,
    gd15: match.goldDiff15 ?? null,
    earlyDeaths14m,
    skirmishTotal: match.earlySkirmishTotal,
    skirmishWins: Math.min(match.earlySkirmishWins, match.earlySkirmishTotal),
    objTotal,
    objSecured,
    objGather3PlusCount,
    objBlindCount,
    objNumAdvSum,
    objCleanAftermathCount,
    teamVspmSum,
    visionShare4Plus,
    teamWardsKilled,
    preObjDeaths,
    isolatedDeaths,
    valueDeaths,
    totalDeaths,
    hasThrow: match.hasThrow,
    tfSurvival,
    effDmgRatio,
    turretDmg,
    missedOppCount: match.missedOpportunityCount,
  };
}
