import type { ChampionArchetypeId } from '../champion-archetype/index.ts';
import {
  compareHigherBetter,
  compareLowerBetter,
  evaluateCcEngage,
  evaluateEffDmg,
  evaluateTankSoak,
  evaluateTfSurvival,
  finalizeDutyResult,
  type PlayerEvalContext,
  pairDiff,
  tierDualLower,
  tierHigher,
} from './dutyScoring.ts';
import { ROLE_SCORECARD_POLICY } from './policy.ts';
import type { DutyEvaluationResult } from './schema.ts';

function evaluateSupportCore(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, costlyDeaths } = ctx;
  const p = ROLE_SCORECARD_POLICY.core;
  const m = ROLE_SCORECARD_POLICY.margins;

  return [
    finalizeDutyResult({
      key: 'sup_core_vision',
      tier: 'core',
      standardLevel: tierHigher(player.vspm, p.supVision.passMin, p.supVision.warnMin),
      vsEnemy: compareHigherBetter(player.vspm, enemy?.vspm, m.vspm),
      metrics: {
        primary: player.vspm,
        secondary: player.wardsKilled,
        ...pairDiff(player.vspm, enemy?.vspm),
      },
    }),
    finalizeDutyResult({
      key: 'sup_core_kp',
      tier: 'core',
      standardLevel: tierHigher(player.killParticipation, p.supKp.passMin, p.supKp.warnMin),
      vsEnemy: compareHigherBetter(player.killParticipation, enemy?.killParticipation, m.kp),
      metrics: {
        primary: player.killParticipation,
        ...pairDiff(player.killParticipation, enemy?.killParticipation),
      },
    }),
    finalizeDutyResult({
      key: 'sup_core_risk',
      tier: 'core',
      standardLevel: tierDualLower(
        player.preObjectiveDeaths,
        costlyDeaths,
        p.supRisk.passPre,
        p.supRisk.passCostly,
        p.supRisk.warnPre,
        p.supRisk.warnCostly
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

function evaluateSupportEnchanter(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, durationMin } = ctx;
  const a = ROLE_SCORECARD_POLICY.archetype;
  const effHeal = player.effectiveHealAndShielding;
  const hasHeal = typeof effHeal === 'number' && effHeal > 0;
  const healPerMin = hasHeal ? Math.round(effHeal / durationMin) : 0;

  const healLevel = hasHeal
    ? tierHigher(healPerMin, a.supEnchHeal.passPerMin, a.supEnchHeal.warnPerMin)
    : tierHigher(player.assists, a.supEnchHeal.passAssists, a.supEnchHeal.warnAssists);

  return [
    finalizeDutyResult({
      key: 'sup_arch_ench_heal',
      tier: 'archetype',
      standardLevel: healLevel,
      vsEnemy: hasHeal
        ? 'na'
        : compareHigherBetter(
            player.assists,
            enemy?.assists,
            ROLE_SCORECARD_POLICY.margins.assistsOrKa
          ),
      metrics: {
        primary: hasHeal ? healPerMin : player.assists,
        secondary: hasHeal ? effHeal : null,
        tertiary: hasHeal ? (player.saveAllyFromDeath ?? 0) : null,
        useAltMode: hasHeal,
      },
    }),
    evaluateTfSurvival(
      'sup_arch_ench_surv',
      ctx,
      a.tfSurv.supEnchanter.pass,
      a.tfSurv.supEnchanter.warn
    ),
  ];
}

function evaluateSupportCatcher(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy } = ctx;
  const a = ROLE_SCORECARD_POLICY.archetype;
  const picks = player.pickKillWithAlly ?? 0;
  const hasPicks = typeof player.pickKillWithAlly === 'number' && player.pickKillWithAlly > 0;
  const myKa = player.kills + player.assists;
  const enemyKa = enemy ? enemy.kills + enemy.assists : undefined;

  const pickLevel = hasPicks
    ? tierHigher(picks, a.supCatchPick.passPicks, a.supCatchPick.warnPicks)
    : tierHigher(myKa, a.supCatchPick.passKa, a.supCatchPick.warnKa);

  return [
    finalizeDutyResult({
      key: 'sup_arch_catch_pick',
      tier: 'archetype',
      standardLevel: pickLevel,
      vsEnemy: compareHigherBetter(myKa, enemyKa, ROLE_SCORECARD_POLICY.margins.assistsOrKa),
      metrics: {
        primary: hasPicks ? picks : myKa,
        useAltMode: hasPicks,
        ...pairDiff(myKa, enemyKa),
      },
    }),
    evaluateCcEngage('sup_arch_catch_cc', ctx, a.ccEngage.sup.passImmo, a.ccEngage.sup.passCc),
  ];
}

function evaluateSupportMage(ctx: PlayerEvalContext): DutyEvaluationResult[] {
  const { player, enemy, dpm } = ctx;
  const a = ROLE_SCORECARD_POLICY.archetype;

  return [
    evaluateEffDmg('sup_arch_mage_eff', ctx, a.effDmg.supMage.pass, a.effDmg.supMage.warn),
    finalizeDutyResult({
      key: 'sup_arch_mage_pressure',
      tier: 'archetype',
      standardLevel: tierHigher(player.damageShare, a.supMageShare.pass, a.supMageShare.warn),
      vsEnemy: compareHigherBetter(
        player.damageShare,
        enemy?.damageShare,
        ROLE_SCORECARD_POLICY.margins.dmgShare
      ),
      metrics: {
        primary: player.damageShare,
        secondary: dpm,
        ...pairDiff(player.damageShare, enemy?.damageShare),
      },
    }),
  ];
}

export function evaluateSupportDuties(
  ctx: PlayerEvalContext,
  archId: ChampionArchetypeId
): { coreDuties: DutyEvaluationResult[]; archetypeDuties: DutyEvaluationResult[] } {
  const coreDuties = evaluateSupportCore(ctx);
  const a = ROLE_SCORECARD_POLICY.archetype;

  if (archId === 'sup_enchanter') {
    return { coreDuties, archetypeDuties: evaluateSupportEnchanter(ctx) };
  }
  if (archId === 'sup_catcher') {
    return { coreDuties, archetypeDuties: evaluateSupportCatcher(ctx) };
  }
  if (archId === 'sup_mage') {
    return { coreDuties, archetypeDuties: evaluateSupportMage(ctx) };
  }
  return {
    coreDuties,
    archetypeDuties: [
      evaluateCcEngage('sup_arch_tank_cc', ctx, a.ccEngage.sup.passImmo, a.ccEngage.sup.passCc),
      evaluateTankSoak('sup_arch_tank_soak', ctx, a.tankSoak.sup.pass, a.tankSoak.sup.warn),
    ],
  };
}
