import type { ChampionArchetypeId } from '../champion-archetype/index.ts';
import {
  compareHigherBetter,
  compareLowerBetter,
  evaluateCcEngage,
  evaluateEffDmg,
  evaluateTankSoak,
  evaluateTfSurvival,
  evaluateTurretPush,
  finalizeDutyResult,
  type PlayerEvalContext,
  pairDiff,
  tierDualLower,
  tierHigher,
  tierLower,
} from './dutyScoring.ts';
import { ROLE_SCORECARD_POLICY } from './policy.ts';
import type { DutyEvaluationResult, RoleDutyStatus } from './schema.ts';

function evalLane15Level(
  cs: number,
  gd: number,
  cfg: { passCs: number; passGd: number; warnCs: number; warnGd: number }
): RoleDutyStatus {
  if (cs >= cfg.passCs && gd >= cfg.passGd) return 'pass';
  if (cs >= cfg.warnCs && gd >= cfg.warnGd) return 'warn';
  return 'fail';
}

function evaluateTopCore(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, costlyDeaths } = ctx;
  const p = ROLE_SCORECARD_POLICY.core;
  const m = ROLE_SCORECARD_POLICY.margins;

  return [
    finalizeDutyResult({
      key: 'top_core_lane15',
      tier: 'core',
      standardLevel: evalLane15Level(player.csDiff15, player.goldDiff15, p.topLane15),
      vsEnemy: compareHigherBetter(player.goldDiff15, 0, m.gd15),
      metrics: {
        primary: player.csDiff15,
        secondary: player.goldDiff15,
        diffValue: player.csDiff15,
      },
    }),
    finalizeDutyResult({
      key: 'top_core_isolated',
      tier: 'core',
      standardLevel: tierLower(player.isolatedDeaths, p.topIsolated.passMax, p.topIsolated.warnMax),
      vsEnemy: compareLowerBetter(player.totalDeaths, enemy?.deaths, m.deaths),
      metrics: { primary: player.isolatedDeaths, ...pairDiff(player.totalDeaths, enemy?.deaths) },
    }),
    finalizeDutyResult({
      key: 'top_core_costly',
      tier: 'core',
      standardLevel: tierLower(costlyDeaths, p.topCostly.passMax, p.topCostly.warnMax),
      vsEnemy: 'na',
      metrics: { primary: costlyDeaths, enemyValue: enemy ? enemy.deaths : null },
    }),
  ];
}

function evaluateTopArchetype(
  ctx: PlayerEvalContext,
  archId: ChampionArchetypeId
): DutyEvaluationResult[] {
  const { player, enemy, soloKills } = ctx;
  const a = ROLE_SCORECARD_POLICY.archetype;
  const m = ROLE_SCORECARD_POLICY.margins;

  if (archId === 'top_tank') {
    return [
      evaluateTankSoak('top_arch_tank_soak', ctx, a.tankSoak.top.pass, a.tankSoak.top.warn),
      evaluateCcEngage('top_arch_tank_cc', ctx, a.ccEngage.top.passImmo, a.ccEngage.top.passCc),
    ];
  }
  if (archId === 'top_ranged') {
    return [
      evaluateEffDmg('top_arch_ranged_eff', ctx, a.effDmg.carry.pass, a.effDmg.carry.warn),
      finalizeDutyResult({
        key: 'top_arch_ranged_dpg',
        tier: 'archetype',
        standardLevel: tierHigher(player.damagePerGoldRatio, a.dpg.pass, a.dpg.warn),
        vsEnemy: compareHigherBetter(player.damagePerGoldRatio, enemy?.damagePerGoldRatio, m.dpg),
        metrics: {
          primary: player.damagePerGoldRatio,
          ...pairDiff(player.damagePerGoldRatio, enemy?.damagePerGoldRatio),
        },
      }),
    ];
  }
  const duelLevel: RoleDutyStatus =
    soloKills >= a.topSplitDuel.passSolo || player.goldDiff15 >= a.topSplitDuel.passGd
      ? 'pass'
      : player.goldDiff15 >= a.topSplitDuel.warnGd
        ? 'warn'
        : 'fail';
  return [
    evaluateTurretPush(
      'top_arch_split_turret',
      ctx,
      a.turretPush.topSplit.pass,
      a.turretPush.topSplit.warn
    ),
    finalizeDutyResult({
      key: 'top_arch_split_duel',
      tier: 'archetype',
      standardLevel: duelLevel,
      vsEnemy: compareHigherBetter(player.goldDiff15, 0, m.splitGd15),
      metrics: { primary: soloKills, secondary: player.goldDiff15, diffValue: player.goldDiff15 },
    }),
  ];
}

function evaluateMidCore(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, costlyDeaths } = ctx;
  const p = ROLE_SCORECARD_POLICY.core;
  const m = ROLE_SCORECARD_POLICY.margins;

  return [
    finalizeDutyResult({
      key: 'mid_core_lane15',
      tier: 'core',
      standardLevel: evalLane15Level(player.csDiff15, player.goldDiff15, p.midLane15),
      vsEnemy: compareHigherBetter(player.goldDiff15, 0, m.gd15),
      metrics: {
        primary: player.csDiff15,
        secondary: player.goldDiff15,
        diffValue: player.csDiff15,
      },
    }),
    finalizeDutyResult({
      key: 'mid_core_kp',
      tier: 'core',
      standardLevel: tierHigher(player.killParticipation, p.midKp.passMin, p.midKp.warnMin),
      vsEnemy: compareHigherBetter(player.killParticipation, enemy?.killParticipation, m.kp),
      metrics: {
        primary: player.killParticipation,
        ...pairDiff(player.killParticipation, enemy?.killParticipation),
      },
    }),
    finalizeDutyResult({
      key: 'mid_core_preobj',
      tier: 'core',
      standardLevel: tierDualLower(
        player.preObjectiveDeaths,
        costlyDeaths,
        p.midPreObj.passPre,
        p.midPreObj.passCostly,
        p.midPreObj.warnPre,
        p.midPreObj.warnCostly
      ),
      vsEnemy: compareLowerBetter(player.totalDeaths, enemy?.deaths, m.deaths),
      metrics: {
        primary: player.preObjectiveDeaths,
        secondary: costlyDeaths,
        ...pairDiff(player.totalDeaths, enemy?.deaths),
      },
    }),
  ];
}

function evaluateMidAssassinPick(ctx: PlayerEvalContext): DutyEvaluationResult {
  const { player, enemy, soloKills } = ctx;
  const cfg = ROLE_SCORECARD_POLICY.archetype.midAssPick;
  const pickKills = player.pickKillWithAlly;
  const hasPick = typeof pickKills === 'number' && pickKills > 0;
  const standardLevel = hasPick
    ? tierHigher(pickKills + soloKills, cfg.passPickMetric, cfg.warnPickMetric)
    : player.kills >= cfg.passKills || soloKills >= cfg.passSolo
      ? 'pass'
      : player.kills >= cfg.warnKills
        ? 'warn'
        : 'fail';

  return finalizeDutyResult({
    key: 'mid_arch_ass_pick',
    tier: 'archetype',
    standardLevel,
    vsEnemy: compareHigherBetter(player.kills, enemy?.kills, ROLE_SCORECARD_POLICY.margins.kills),
    metrics: {
      primary: hasPick ? pickKills : soloKills,
      secondary: hasPick ? soloKills : player.kills,
      useAltMode: hasPick,
      ...pairDiff(player.kills, enemy?.kills),
    },
  });
}

function evaluateMidArchetype(
  ctx: PlayerEvalContext,
  archId: ChampionArchetypeId
): DutyEvaluationResult[] {
  const a = ROLE_SCORECARD_POLICY.archetype;
  if (archId === 'mid_assassin') {
    return [
      evaluateMidAssassinPick(ctx),
      evaluateEffDmg('mid_arch_ass_eff', ctx, a.effDmg.carry.pass, a.effDmg.carry.warn),
    ];
  }
  if (archId === 'mid_roam') {
    return [
      evaluateCcEngage('mid_arch_roam_cc', ctx, a.ccEngage.mid.passImmo, a.ccEngage.mid.passCc),
      evaluateTurretPush(
        'mid_arch_roam_push',
        ctx,
        a.turretPush.midRoam.pass,
        a.turretPush.midRoam.warn
      ),
    ];
  }
  return [
    evaluateEffDmg('mid_arch_mage_eff', ctx, a.effDmg.carry.pass, a.effDmg.carry.warn),
    evaluateTfSurvival('mid_arch_mage_surv', ctx, a.tfSurv.midMage.pass, a.tfSurv.midMage.warn),
  ];
}

export function evaluateSoloLaneDuties(
  ctx: PlayerEvalContext,
  archId: ChampionArchetypeId
): { coreDuties: DutyEvaluationResult[]; archetypeDuties: DutyEvaluationResult[] } {
  if (ctx.player.role === 'TOP') {
    return { coreDuties: evaluateTopCore(ctx), archetypeDuties: evaluateTopArchetype(ctx, archId) };
  }
  return { coreDuties: evaluateMidCore(ctx), archetypeDuties: evaluateMidArchetype(ctx, archId) };
}
