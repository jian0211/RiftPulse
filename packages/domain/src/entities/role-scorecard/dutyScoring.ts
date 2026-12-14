import { ROLE_SCORECARD_POLICY } from './policy.ts';
import type {
  ArchetypeDutyKey,
  DutyEvaluationResult,
  DutyMetricSnapshot,
  ParsedScorecardEnemy,
  ParsedScorecardPlayer,
  RoleDutyKey,
  RoleDutyStatus,
  RoleDutyTier,
  RoleDutyVsEnemyStatus,
  ScoreGrade,
} from './schema.ts';

export interface PlayerEvalContext {
  player: ParsedScorecardPlayer;
  enemy: ParsedScorecardEnemy | null;
  durationMin: number;
  cspm: number;
  dpm: number;
  objDmg: number;
  turretDmg: number;
  ccSec: number;
  tankPct: number;
  tfSurv: number | null;
  effDmg: number | null;
  costlyDeaths: number;
  soloKills: number;
}

export function tierHigher(value: number | null, passMin: number, warnMin: number): RoleDutyStatus {
  if (value === null) return 'warn';
  if (value >= passMin) return 'pass';
  return value >= warnMin ? 'warn' : 'fail';
}

export function tierLower(value: number, passMax: number, warnMax: number): RoleDutyStatus {
  if (value <= passMax) return 'pass';
  return value <= warnMax ? 'warn' : 'fail';
}

export function tierDualLower(
  a: number,
  b: number,
  passA: number,
  passB: number,
  warnA: number,
  warnB: number
): RoleDutyStatus {
  if (a <= passA && b <= passB) return 'pass';
  if (a <= warnA && b <= warnB) return 'warn';
  return 'fail';
}

export function pairDiff(
  myVal: number,
  enemyVal: number | undefined
): { enemyValue: number | null; diffValue: number | null } {
  if (typeof enemyVal !== 'number') return { enemyValue: null, diffValue: null };
  return { enemyValue: enemyVal, diffValue: myVal - enemyVal };
}

export function scoreToGrade(score: number): ScoreGrade {
  const g = ROLE_SCORECARD_POLICY.grades;
  if (score >= g.S) return 'S';
  if (score >= g.A) return 'A';
  if (score >= g.B) return 'B';
  if (score >= g.C) return 'C';
  return 'D';
}

export function compareHigherBetter(
  myVal: number,
  enemyVal: number | undefined,
  margin: number
): RoleDutyVsEnemyStatus {
  if (typeof enemyVal !== 'number' || Number.isNaN(enemyVal)) return 'na';
  const diff = myVal - enemyVal;
  if (diff >= margin) return 'win';
  if (diff <= -margin) return 'lose';
  return 'even';
}

export function compareLowerBetter(
  myVal: number,
  enemyVal: number | undefined,
  margin: number
): RoleDutyVsEnemyStatus {
  if (typeof enemyVal !== 'number' || Number.isNaN(enemyVal)) return 'na';
  const diff = enemyVal - myVal;
  if (diff >= margin) return 'win';
  if (diff <= -margin) return 'lose';
  return 'even';
}

const WITH_ENEMY_STD_PTS: Readonly<Record<RoleDutyStatus, number>> = {
  pass: ROLE_SCORECARD_POLICY.dutyPoints.withEnemy.stdPass,
  warn: ROLE_SCORECARD_POLICY.dutyPoints.withEnemy.stdWarn,
  fail: ROLE_SCORECARD_POLICY.dutyPoints.withEnemy.stdFail,
};

const ENEMY_BONUS_PTS: Readonly<Record<Exclude<RoleDutyVsEnemyStatus, 'na'>, number>> = {
  win: ROLE_SCORECARD_POLICY.dutyPoints.withEnemy.enemyWin,
  even: ROLE_SCORECARD_POLICY.dutyPoints.withEnemy.enemyEven,
  lose: ROLE_SCORECARD_POLICY.dutyPoints.withEnemy.enemyLose,
};

const SOLO_STD_PTS: Readonly<Record<RoleDutyStatus, number>> = {
  pass: ROLE_SCORECARD_POLICY.dutyPoints.solo.stdPass,
  warn: ROLE_SCORECARD_POLICY.dutyPoints.solo.stdWarn,
  fail: ROLE_SCORECARD_POLICY.dutyPoints.solo.stdFail,
};

export function finalizeDutyResult(input: {
  key: RoleDutyKey;
  tier: RoleDutyTier;
  standardLevel: RoleDutyStatus;
  vsEnemy: RoleDutyVsEnemyStatus;
  metrics: DutyMetricSnapshot;
}): DutyEvaluationResult {
  const score =
    input.vsEnemy === 'na'
      ? SOLO_STD_PTS[input.standardLevel]
      : WITH_ENEMY_STD_PTS[input.standardLevel] + ENEMY_BONUS_PTS[input.vsEnemy];

  const standardMet = input.standardLevel === 'pass';
  const standardPassButEnemyLost = standardMet && input.vsEnemy === 'lose';

  let status: RoleDutyStatus = 'fail';
  if (standardPassButEnemyLost) {
    status = 'warn';
  } else if (standardMet) {
    status = 'pass';
  } else if (
    score >= ROLE_SCORECARD_POLICY.dutyPoints.warnMinScore ||
    input.standardLevel === 'warn'
  ) {
    status = 'warn';
  }

  return {
    key: input.key,
    tier: input.tier,
    standardLevel: input.standardLevel,
    status,
    vsEnemy: input.vsEnemy,
    standardMet,
    standardPassButEnemyLost,
    score,
    metrics: input.metrics,
  };
}

export function evaluateTankSoak(
  key: ArchetypeDutyKey,
  ctx: PlayerEvalContext,
  passPct: number,
  warnPct: number
): DutyEvaluationResult {
  return finalizeDutyResult({
    key,
    tier: 'archetype',
    standardLevel: tierHigher(ctx.tankPct, passPct, warnPct),
    vsEnemy: 'na',
    metrics: { primary: ctx.tankPct },
  });
}

export function evaluateCcEngage(
  key: ArchetypeDutyKey,
  ctx: PlayerEvalContext,
  passImmo: number,
  passCcSec: number
): DutyEvaluationResult {
  const immoKills = ctx.player.immobilizeAndKillWithAlly;
  const hasImmo = typeof immoKills === 'number' && immoKills > 0;
  const warnCc = Math.round(passCcSec * ROLE_SCORECARD_POLICY.archetype.ccEngage.warnCcRatio);
  const standardLevel = hasImmo
    ? tierHigher(immoKills, passImmo, Math.max(1, passImmo - 2))
    : tierHigher(ctx.ccSec, passCcSec, warnCc);

  return finalizeDutyResult({
    key,
    tier: 'archetype',
    standardLevel,
    vsEnemy: compareHigherBetter(
      ctx.ccSec,
      ctx.enemy?.timeCCingOthers,
      ROLE_SCORECARD_POLICY.margins.ccSec
    ),
    metrics: {
      primary: hasImmo ? immoKills : ctx.ccSec,
      secondary: ctx.ccSec,
      useAltMode: hasImmo,
      ...pairDiff(ctx.ccSec, ctx.enemy?.timeCCingOthers),
    },
  });
}

export function evaluateEffDmg(
  key: ArchetypeDutyKey,
  ctx: PlayerEvalContext,
  passEff: number,
  warnEff: number
): DutyEvaluationResult {
  return finalizeDutyResult({
    key,
    tier: 'archetype',
    standardLevel: tierHigher(ctx.effDmg, passEff, warnEff),
    vsEnemy: compareHigherBetter(ctx.dpm, ctx.enemy?.dpm, ROLE_SCORECARD_POLICY.margins.dpm),
    metrics: {
      primary: ctx.effDmg,
      secondary: ctx.dpm,
      ...pairDiff(ctx.dpm, ctx.enemy?.dpm),
    },
  });
}

export function evaluateTfSurvival(
  key: ArchetypeDutyKey,
  ctx: PlayerEvalContext,
  passRate: number,
  warnRate: number
): DutyEvaluationResult {
  return finalizeDutyResult({
    key,
    tier: 'archetype',
    standardLevel: tierHigher(ctx.tfSurv, passRate, warnRate),
    vsEnemy: compareLowerBetter(
      ctx.player.totalDeaths,
      ctx.enemy?.deaths,
      ROLE_SCORECARD_POLICY.margins.deaths
    ),
    metrics: {
      primary: ctx.tfSurv,
      ...pairDiff(ctx.player.totalDeaths, ctx.enemy?.deaths),
    },
  });
}

export function evaluateTurretPush(
  key: ArchetypeDutyKey,
  ctx: PlayerEvalContext,
  passDmg: number,
  warnDmg: number
): DutyEvaluationResult {
  return finalizeDutyResult({
    key,
    tier: 'archetype',
    standardLevel: tierHigher(ctx.turretDmg, passDmg, warnDmg),
    vsEnemy: compareHigherBetter(
      ctx.turretDmg,
      ctx.enemy?.damageDealtToTurrets,
      ROLE_SCORECARD_POLICY.margins.turretDmg
    ),
    metrics: {
      primary: ctx.turretDmg,
      ...pairDiff(ctx.turretDmg, ctx.enemy?.damageDealtToTurrets),
    },
  });
}
