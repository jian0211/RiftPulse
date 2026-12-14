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
} from './dutyScoring.ts';
import { ROLE_SCORECARD_POLICY } from './policy.ts';
import type { DutyEvaluationResult } from './schema.ts';

function evaluateJungleCore(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, objDmg } = ctx;
  const p = ROLE_SCORECARD_POLICY.core;
  const m = ROLE_SCORECARD_POLICY.margins;

  return [
    finalizeDutyResult({
      key: 'jug_core_obj',
      tier: 'core',
      standardLevel: tierHigher(objDmg, p.jugObj.passMin, p.jugObj.warnMin),
      vsEnemy: compareHigherBetter(objDmg, enemy?.damageDealtToObjectives, m.objDmg),
      metrics: { primary: objDmg, ...pairDiff(objDmg, enemy?.damageDealtToObjectives) },
    }),
    finalizeDutyResult({
      key: 'jug_core_kp',
      tier: 'core',
      standardLevel: tierHigher(player.killParticipation, p.jugKp.passMin, p.jugKp.warnMin),
      vsEnemy: compareHigherBetter(player.killParticipation, enemy?.killParticipation, m.kp),
      metrics: {
        primary: player.killParticipation,
        ...pairDiff(player.killParticipation, enemy?.killParticipation),
      },
    }),
    finalizeDutyResult({
      key: 'jug_core_preobj',
      tier: 'core',
      standardLevel: tierDualLower(
        player.preObjectiveDeaths,
        player.isolatedDeaths,
        p.jugPreObj.passPre,
        p.jugPreObj.passIso,
        p.jugPreObj.warnPre,
        p.jugPreObj.warnIso
      ),
      vsEnemy: compareLowerBetter(player.totalDeaths, enemy?.deaths, m.deaths),
      metrics: {
        primary: player.preObjectiveDeaths,
        secondary: player.isolatedDeaths,
        ...pairDiff(player.totalDeaths, enemy?.deaths),
      },
    }),
  ];
}

function evaluateJungleCarry(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, cspm } = ctx;
  const a = ROLE_SCORECARD_POLICY.archetype;
  const jgCs10 = player.jungleCsBefore10Minutes;
  const hasJgCs10 = typeof jgCs10 === 'number' && jgCs10 > 0;

  return [
    finalizeDutyResult({
      key: 'jug_arch_carry_farm',
      tier: 'archetype',
      standardLevel: tierHigher(cspm, a.jugCarryFarm.pass, a.jugCarryFarm.warn),
      vsEnemy: compareHigherBetter(cspm, enemy?.cspm, ROLE_SCORECARD_POLICY.margins.cspmJug),
      metrics: {
        primary: cspm,
        secondary: hasJgCs10 ? jgCs10 : null,
        useAltMode: hasJgCs10,
        ...pairDiff(cspm, enemy?.cspm),
      },
    }),
    evaluateEffDmg('jug_arch_carry_eff', ctx, a.effDmg.carry.pass, a.effDmg.carry.warn),
  ];
}

function evaluateJungleArchetype(
  ctx: PlayerEvalContext,
  archId: ChampionArchetypeId
): DutyEvaluationResult[] {
  const a = ROLE_SCORECARD_POLICY.archetype;
  if (archId === 'jug_tank') {
    return [
      evaluateCcEngage('jug_arch_tank_cc', ctx, a.ccEngage.jug.passImmo, a.ccEngage.jug.passCc),
      evaluateTankSoak('jug_arch_tank_soak', ctx, a.tankSoak.jug.pass, a.tankSoak.jug.warn),
    ];
  }
  if (archId === 'jug_carry') return evaluateJungleCarry(ctx);

  const scuttles = ctx.player.scuttleCrabKills ?? 0;
  return [
    finalizeDutyResult({
      key: 'jug_arch_bruiser_tempo',
      tier: 'archetype',
      standardLevel: tierHigher(
        ctx.player.goldDiff15,
        a.jugBruiserTempo.passGd,
        a.jugBruiserTempo.warnGd
      ),
      vsEnemy: compareHigherBetter(ctx.player.goldDiff15, 0, ROLE_SCORECARD_POLICY.margins.gd15),
      metrics: {
        primary: ctx.player.goldDiff15,
        secondary: scuttles > 0 ? scuttles : null,
        useAltMode: scuttles > 0,
        diffValue: ctx.player.goldDiff15,
      },
    }),
    evaluateTfSurvival(
      'jug_arch_bruiser_surv',
      ctx,
      a.tfSurv.jugBruiser.pass,
      a.tfSurv.jugBruiser.warn
    ),
  ];
}

function evaluateAdcCore(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, cspm, tfSurv, costlyDeaths } = ctx;
  const p = ROLE_SCORECARD_POLICY.core;
  const m = ROLE_SCORECARD_POLICY.margins;

  return [
    finalizeDutyResult({
      key: 'adc_core_farm',
      tier: 'core',
      standardLevel: tierHigher(cspm, p.adcFarm.passMin, p.adcFarm.warnMin),
      vsEnemy: compareHigherBetter(cspm, enemy?.cspm, m.cspmAdc),
      metrics: { primary: cspm, ...pairDiff(cspm, enemy?.cspm) },
    }),
    finalizeDutyResult({
      key: 'adc_core_surv',
      tier: 'core',
      standardLevel: tierHigher(tfSurv, p.adcSurv.passMin, p.adcSurv.warnMin),
      vsEnemy: compareLowerBetter(player.totalDeaths, enemy?.deaths, m.deaths),
      metrics: { primary: tfSurv, ...pairDiff(player.totalDeaths, enemy?.deaths) },
    }),
    finalizeDutyResult({
      key: 'adc_core_risk',
      tier: 'core',
      standardLevel: tierDualLower(
        player.isolatedDeaths,
        costlyDeaths,
        p.adcRisk.passIso,
        p.adcRisk.passCostly,
        p.adcRisk.warnIso,
        p.adcRisk.warnCostly
      ),
      vsEnemy: 'na',
      metrics: { primary: player.isolatedDeaths, secondary: costlyDeaths },
    }),
  ];
}

function evaluateAdcUtility(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, ccSec } = ctx;
  const a = ROLE_SCORECARD_POLICY.archetype;
  const immoKills = player.immobilizeAndKillWithAlly;
  const hasImmo = typeof immoKills === 'number' && immoKills > 0;

  return [
    finalizeDutyResult({
      key: 'adc_arch_util_kp',
      tier: 'archetype',
      standardLevel: tierHigher(player.killParticipation, a.adcUtilKp.pass, a.adcUtilKp.warn),
      vsEnemy: compareHigherBetter(
        player.killParticipation,
        enemy?.killParticipation,
        ROLE_SCORECARD_POLICY.margins.kp
      ),
      metrics: {
        primary: player.killParticipation,
        secondary: hasImmo ? immoKills : ccSec,
        useAltMode: hasImmo,
        ...pairDiff(player.killParticipation, enemy?.killParticipation),
      },
    }),
    evaluateTurretPush(
      'adc_arch_util_obj',
      ctx,
      a.turretPush.adcUtil.pass,
      a.turretPush.adcUtil.warn
    ),
  ];
}

function evaluateAdcHyper(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, dpm } = ctx;
  const a = ROLE_SCORECARD_POLICY.archetype;
  const m = ROLE_SCORECARD_POLICY.margins;

  return [
    finalizeDutyResult({
      key: 'adc_arch_hyper_share',
      tier: 'archetype',
      standardLevel: tierHigher(player.damageShare, a.adcHyperShare.pass, a.adcHyperShare.warn),
      vsEnemy: compareHigherBetter(player.damageShare, enemy?.damageShare, m.dmgShare),
      metrics: {
        primary: player.damageShare,
        secondary: dpm,
        ...pairDiff(player.damageShare, enemy?.damageShare),
      },
    }),
    finalizeDutyResult({
      key: 'adc_arch_hyper_dpg',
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

function evaluateAdcArchetype(
  ctx: PlayerEvalContext,
  archId: ChampionArchetypeId
): DutyEvaluationResult[] {
  const a = ROLE_SCORECARD_POLICY.archetype;
  if (archId === 'adc_utility') return evaluateAdcUtility(ctx);
  if (archId === 'adc_lane') {
    return [
      finalizeDutyResult({
        key: 'adc_arch_lane_gd15',
        tier: 'archetype',
        standardLevel: tierHigher(ctx.player.goldDiff15, a.adcLaneGd15.pass, a.adcLaneGd15.warn),
        vsEnemy: compareHigherBetter(ctx.player.goldDiff15, 0, ROLE_SCORECARD_POLICY.margins.gd15),
        metrics: {
          primary: ctx.player.goldDiff15,
          secondary: ctx.player.csDiff15,
          diffValue: ctx.player.goldDiff15,
        },
      }),
      evaluateTurretPush(
        'adc_arch_lane_turret',
        ctx,
        a.turretPush.adcLane.pass,
        a.turretPush.adcLane.warn
      ),
    ];
  }
  return evaluateAdcHyper(ctx);
}

export function evaluateJungleAdcDuties(
  ctx: PlayerEvalContext,
  archId: ChampionArchetypeId
): { coreDuties: DutyEvaluationResult[]; archetypeDuties: DutyEvaluationResult[] } {
  if (ctx.player.role === 'JUG') {
    return {
      coreDuties: evaluateJungleCore(ctx),
      archetypeDuties: evaluateJungleArchetype(ctx, archId),
    };
  }
  return { coreDuties: evaluateAdcCore(ctx), archetypeDuties: evaluateAdcArchetype(ctx, archId) };
}
