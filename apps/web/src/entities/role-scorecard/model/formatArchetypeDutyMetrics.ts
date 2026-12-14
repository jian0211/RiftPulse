import {
  type ArchetypeDutyKey,
  type CoreDutyKey,
  type DutyMetricSnapshot,
  ROLE_SCORECARD_POLICY,
  type RoleDutyKey,
} from '@riftpulse/domain';
import { CORE_DUTY_FORMATTERS, type FormattedDutyMetrics } from './formatCoreDutyMetrics.ts';
import { fmtCount, fmtK, fmtSignedK, fmtSignedNum, NO_DATA_LABEL } from './formatNumber.ts';

type MetricFormatter = (m: DutyMetricSnapshot) => FormattedDutyMetrics;

const A = ROLE_SCORECARD_POLICY.archetype;

function fmtTankSoak(m: DutyMetricSnapshot, passPct: number): FormattedDutyMetrics {
  return {
    myDisplay: `${(m.primary ?? 0).toFixed(1)}%`,
    standardDisplay: `≥ ${passPct}%`,
    enemyDisplay: null,
    enemyDiffDisplay: null,
  };
}

function fmtCcEngage(
  m: DutyMetricSnapshot,
  passImmo: number,
  passCc: number
): FormattedDutyMetrics {
  const cum = Boolean(m.isCumulative);
  const cc = Math.round(m.secondary ?? m.primary ?? 0);
  const myDisplay = m.useAltMode ? `${fmtCount(m.primary ?? 0, cum)}회 (CC ${cc}초)` : `${cc}초`;
  return {
    myDisplay,
    standardDisplay: m.useAltMode ? `≥ ${passImmo}회` : `≥ ${passCc}초`,
    enemyDisplay: typeof m.enemyValue === 'number' ? `CC ${Math.round(m.enemyValue)}초` : null,
    enemyDiffDisplay: typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '초') : null,
  };
}

function fmtEffDmg(m: DutyMetricSnapshot, passEff: number): FormattedDutyMetrics {
  const dpm = Math.round(m.secondary ?? 0);
  const effText = typeof m.primary === 'number' ? `${Math.round(m.primary)}%` : NO_DATA_LABEL;
  return {
    myDisplay: `${effText} (DPM ${dpm})`,
    standardDisplay: `≥ ${passEff}%`,
    enemyDisplay: typeof m.enemyValue === 'number' ? `DPM ${Math.round(m.enemyValue)}` : null,
    enemyDiffDisplay: typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue) : null,
  };
}

function fmtTfSurv(m: DutyMetricSnapshot, passRate: number): FormattedDutyMetrics {
  const cum = Boolean(m.isCumulative);
  return {
    myDisplay: typeof m.primary === 'number' ? `${Math.round(m.primary)}%` : NO_DATA_LABEL,
    standardDisplay: `≥ ${passRate}%`,
    enemyDisplay: typeof m.enemyValue === 'number' ? `총 ${fmtCount(m.enemyValue, cum)}데스` : null,
    enemyDiffDisplay:
      typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '데스', cum ? 1 : 0) : null,
  };
}

function fmtTurretPush(m: DutyMetricSnapshot, passDmg: number): FormattedDutyMetrics {
  return {
    myDisplay: fmtK(m.primary ?? 0),
    standardDisplay: `≥ ${fmtK(passDmg)}`,
    enemyDisplay: typeof m.enemyValue === 'number' ? fmtK(m.enemyValue) : null,
    enemyDiffDisplay: typeof m.diffValue === 'number' ? fmtSignedK(m.diffValue) : null,
  };
}

function fmtDpg(m: DutyMetricSnapshot): FormattedDutyMetrics {
  return {
    myDisplay: `${(m.primary ?? 0).toFixed(2)}x`,
    standardDisplay: `≥ ${A.dpg.pass.toFixed(2)}x`,
    enemyDisplay: typeof m.enemyValue === 'number' ? `${m.enemyValue.toFixed(2)}x` : null,
    enemyDiffDisplay: typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, 'x', 2) : null,
  };
}

function fmtDamageShare(m: DutyMetricSnapshot, passShare: number): FormattedDutyMetrics {
  const share = (m.primary ?? 0).toFixed(1);
  const myDisplay =
    typeof m.secondary === 'number' && !m.isCumulative
      ? `${share}% (DPM ${Math.round(m.secondary)})`
      : `${share}%`;
  return {
    myDisplay,
    standardDisplay: `≥ ${passShare}%`,
    enemyDisplay: typeof m.enemyValue === 'number' ? `${m.enemyValue.toFixed(1)}%` : null,
    enemyDiffDisplay: typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '%p', 1) : null,
  };
}

const ARCHETYPE_DUTY_FORMATTERS: Readonly<Record<ArchetypeDutyKey, MetricFormatter>> = {
  top_arch_tank_soak: (m) => fmtTankSoak(m, A.tankSoak.top.pass),
  top_arch_tank_cc: (m) => fmtCcEngage(m, A.ccEngage.top.passImmo, A.ccEngage.top.passCc),
  top_arch_ranged_eff: (m) => fmtEffDmg(m, A.effDmg.carry.pass),
  top_arch_ranged_dpg: fmtDpg,
  top_arch_split_turret: (m) => fmtTurretPush(m, A.turretPush.topSplit.pass),
  top_arch_split_duel: (m) => {
    const cum = Boolean(m.isCumulative);
    const gd = m.secondary ?? 0;
    return {
      myDisplay: `솔로킬 ${fmtCount(m.primary ?? 0, cum)} · GD@15 ${fmtSignedK(gd)}G`,
      standardDisplay: `솔로킬 ≥ ${A.topSplitDuel.passSolo} 또는 GD@15 ≥ +${A.topSplitDuel.passGd}G`,
      enemyDisplay: cum ? '기준선 0G' : null,
      enemyDiffDisplay: cum ? `${fmtSignedK(gd)}G` : null,
    };
  },
  jug_arch_tank_cc: (m) => fmtCcEngage(m, A.ccEngage.jug.passImmo, A.ccEngage.jug.passCc),
  jug_arch_tank_soak: (m) => fmtTankSoak(m, A.tankSoak.jug.pass),
  jug_arch_carry_farm: (m) => {
    const cspm = (m.primary ?? 0).toFixed(1);
    return {
      myDisplay:
        m.useAltMode && typeof m.secondary === 'number' && !m.isCumulative
          ? `${cspm}/분 (10분 정글 ${Math.round(m.secondary)})`
          : `${cspm} CS/분`,
      standardDisplay: `≥ ${A.jugCarryFarm.pass.toFixed(1)} CS/분`,
      enemyDisplay: typeof m.enemyValue === 'number' ? `${m.enemyValue.toFixed(1)}/분` : null,
      enemyDiffDisplay:
        typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '/분', 1) : null,
    };
  },
  jug_arch_carry_eff: (m) => fmtEffDmg(m, A.effDmg.carry.pass),
  jug_arch_bruiser_tempo: (m) => {
    const gd = m.primary ?? 0;
    return {
      myDisplay:
        m.useAltMode && typeof m.secondary === 'number' && !m.isCumulative
          ? `GD@15 ${fmtSignedK(gd)}G · 바위게 ${Math.round(m.secondary)}`
          : `GD@15 ${fmtSignedK(gd)}G`,
      standardDisplay: `GD@15 ≥ ${A.jugBruiserTempo.passGd}G`,
      enemyDisplay: '상대 정글 기준 0G',
      enemyDiffDisplay: `${fmtSignedK(gd)}G`,
    };
  },
  jug_arch_bruiser_surv: (m) => fmtTfSurv(m, A.tfSurv.jugBruiser.pass),
  mid_arch_ass_pick: (m) => {
    const cum = Boolean(m.isCumulative);
    const myDisplay = m.useAltMode
      ? `픽오프 ${fmtCount(m.primary ?? 0, cum)} · 솔로킬 ${fmtCount(m.secondary ?? 0, cum)}`
      : `솔로킬 ${fmtCount(m.primary ?? 0, cum)} · 킬 ${fmtCount(m.secondary ?? 0, cum)}`;
    return {
      myDisplay,
      standardDisplay: m.useAltMode
        ? `합계 ≥ ${A.midAssPick.passPickMetric}회`
        : `킬 ≥ ${A.midAssPick.passKills} 또는 솔로킬 ≥ ${A.midAssPick.passSolo}`,
      enemyDisplay:
        typeof m.enemyValue === 'number' ? `상대 ${fmtCount(m.enemyValue, cum)}킬` : null,
      enemyDiffDisplay:
        typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '킬', cum ? 1 : 0) : null,
    };
  },
  mid_arch_ass_eff: (m) => fmtEffDmg(m, A.effDmg.carry.pass),
  mid_arch_roam_cc: (m) => fmtCcEngage(m, A.ccEngage.mid.passImmo, A.ccEngage.mid.passCc),
  mid_arch_roam_push: (m) => fmtTurretPush(m, A.turretPush.midRoam.pass),
  mid_arch_mage_eff: (m) => fmtEffDmg(m, A.effDmg.carry.pass),
  mid_arch_mage_surv: (m) => fmtTfSurv(m, A.tfSurv.midMage.pass),
  adc_arch_util_kp: (m) => {
    const kp = Math.round(m.primary ?? 0);
    const myDisplay = m.isCumulative
      ? `${kp}%`
      : m.useAltMode
        ? `KP ${kp}% · CC연계 ${Math.round(m.secondary ?? 0)}`
        : `KP ${kp}% (CC ${Math.round(m.secondary ?? 0)}초)`;
    return {
      myDisplay,
      standardDisplay: `KP ≥ ${A.adcUtilKp.pass}%`,
      enemyDisplay: typeof m.enemyValue === 'number' ? `${Math.round(m.enemyValue)}%` : null,
      enemyDiffDisplay: typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '%p') : null,
    };
  },
  adc_arch_util_obj: (m) => fmtTurretPush(m, A.turretPush.adcUtil.pass),
  adc_arch_lane_gd15: (m) => {
    const cum = Boolean(m.isCumulative);
    const gd = m.primary ?? 0;
    const cs = m.secondary ?? 0;
    return {
      myDisplay: `GD@15 ${fmtSignedK(gd)}G · CS ${fmtSignedNum(cs, '', cum ? 1 : 0)}`,
      standardDisplay: `GD@15 ≥ +${A.adcLaneGd15.pass}G`,
      enemyDisplay: '상대 원딜 기준 0G',
      enemyDiffDisplay: `${fmtSignedK(gd)}G`,
    };
  },
  adc_arch_lane_turret: (m) => fmtTurretPush(m, A.turretPush.adcLane.pass),
  adc_arch_hyper_share: (m) => fmtDamageShare(m, A.adcHyperShare.pass),
  adc_arch_hyper_dpg: fmtDpg,
  sup_arch_ench_heal: (m) => {
    const cum = Boolean(m.isCumulative);
    if (m.useAltMode) {
      const perMin = Math.round(m.primary ?? 0);
      const saveTag = !cum && (m.tertiary ?? 0) > 0 ? ` · 구출 ${Math.round(m.tertiary ?? 0)}` : '';
      const myDisplay =
        !cum && typeof m.secondary === 'number'
          ? `${fmtK(m.secondary)} (${perMin}/분${saveTag})`
          : `${perMin}/분`;
      return {
        myDisplay,
        standardDisplay: `≥ ${A.supEnchHeal.passPerMin}/분`,
        enemyDisplay: null,
        enemyDiffDisplay: null,
      };
    }
    return {
      myDisplay: `${fmtCount(m.primary ?? 0, cum)} 어시스트`,
      standardDisplay: `≥ ${A.supEnchHeal.passAssists} 어시스트`,
      enemyDisplay: null,
      enemyDiffDisplay: null,
    };
  },
  sup_arch_ench_surv: (m) => fmtTfSurv(m, A.tfSurv.supEnchanter.pass),
  sup_arch_catch_pick: (m) => {
    const cum = Boolean(m.isCumulative);
    return {
      myDisplay: m.useAltMode
        ? `${cum ? '픽오프 ' : ''}${fmtCount(m.primary ?? 0, cum)}회`
        : `${fmtCount(m.primary ?? 0, cum)} 관여`,
      standardDisplay: m.useAltMode
        ? `≥ ${A.supCatchPick.passPicks}회`
        : `≥ ${A.supCatchPick.passKa} 관여`,
      enemyDisplay:
        typeof m.enemyValue === 'number' ? `상대 ${fmtCount(m.enemyValue, cum)} 관여` : null,
      enemyDiffDisplay:
        typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '', cum ? 1 : 0) : null,
    };
  },
  sup_arch_catch_cc: (m) => fmtCcEngage(m, A.ccEngage.sup.passImmo, A.ccEngage.sup.passCc),
  sup_arch_mage_eff: (m) => fmtEffDmg(m, A.effDmg.supMage.pass),
  sup_arch_mage_pressure: (m) => fmtDamageShare(m, A.supMageShare.pass),
  sup_arch_tank_cc: (m) => fmtCcEngage(m, A.ccEngage.sup.passImmo, A.ccEngage.sup.passCc),
  sup_arch_tank_soak: (m) => fmtTankSoak(m, A.tankSoak.sup.pass),
};

export function formatDutyMetrics(
  key: RoleDutyKey,
  metrics: DutyMetricSnapshot
): FormattedDutyMetrics {
  if (key in CORE_DUTY_FORMATTERS) {
    return CORE_DUTY_FORMATTERS[key as CoreDutyKey](metrics);
  }
  return ARCHETYPE_DUTY_FORMATTERS[key as ArchetypeDutyKey](metrics);
}
