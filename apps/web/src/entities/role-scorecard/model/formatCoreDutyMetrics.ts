import {
  type CoreDutyKey,
  type DutyMetricSnapshot,
  ROLE_SCORECARD_POLICY,
} from '@riftpulse/domain';
import { fmtCount, fmtK, fmtSignedK, fmtSignedNum, NO_DATA_LABEL } from './formatNumber.ts';

export interface FormattedDutyMetrics {
  myDisplay: string;
  standardDisplay: string;
  enemyDisplay: string | null;
  enemyDiffDisplay: string | null;
}

type MetricFormatter = (m: DutyMetricSnapshot) => FormattedDutyMetrics;

function fmtDeathsEnemy(m: DutyMetricSnapshot, includeDiff = true) {
  const cum = Boolean(m.isCumulative);
  const dec = cum ? 1 : 0;
  return {
    enemyDisplay: typeof m.enemyValue === 'number' ? `총 ${fmtCount(m.enemyValue, cum)}데스` : null,
    enemyDiffDisplay:
      includeDiff && typeof m.diffValue === 'number'
        ? fmtSignedNum(m.diffValue, '데스', dec)
        : null,
  };
}

function fmtKpDuty(m: DutyMetricSnapshot, passMin: number): FormattedDutyMetrics {
  const my = m.primary ?? 0;
  return {
    myDisplay: `${Math.round(my)}%`,
    standardDisplay: `≥ ${passMin}%`,
    enemyDisplay: typeof m.enemyValue === 'number' ? `${Math.round(m.enemyValue)}%` : null,
    enemyDiffDisplay: typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '%p') : null,
  };
}

function fmtLane15(m: DutyMetricSnapshot, passCs: number, passGd: number): FormattedDutyMetrics {
  const cum = Boolean(m.isCumulative);
  const cs = m.primary ?? 0;
  const gd = m.secondary ?? 0;
  return {
    myDisplay: `CS ${fmtSignedNum(cs, '', cum ? 1 : 0)} · ${fmtSignedK(gd)}G`,
    standardDisplay: `CS ≥ ${passCs} · 골드 ≥ ${passGd}G`,
    enemyDisplay: '맞라이너 기준 0',
    enemyDiffDisplay: `${fmtSignedNum(cs, ' CS', cum ? 1 : 0)}`,
  };
}

const P = ROLE_SCORECARD_POLICY.core;

export const CORE_DUTY_FORMATTERS: Readonly<Record<CoreDutyKey, MetricFormatter>> = {
  top_core_lane15: (m) => fmtLane15(m, P.topLane15.passCs, P.topLane15.passGd),
  top_core_isolated: (m) => ({
    myDisplay: `${fmtCount(m.primary ?? 0, Boolean(m.isCumulative))}회`,
    standardDisplay: `≤ ${P.topIsolated.passMax}회`,
    ...fmtDeathsEnemy(m, true),
  }),
  top_core_costly: (m) => ({
    myDisplay: `${fmtCount(m.primary ?? 0, Boolean(m.isCumulative))}회`,
    standardDisplay: `≤ ${P.topCostly.passMax}회`,
    ...fmtDeathsEnemy(m, false),
  }),
  jug_core_obj: (m) => ({
    myDisplay: fmtK(m.primary ?? 0),
    standardDisplay: `≥ ${fmtK(P.jugObj.passMin)}`,
    enemyDisplay: typeof m.enemyValue === 'number' ? fmtK(m.enemyValue) : null,
    enemyDiffDisplay: typeof m.diffValue === 'number' ? fmtSignedK(m.diffValue) : null,
  }),
  jug_core_kp: (m) => fmtKpDuty(m, P.jugKp.passMin),
  jug_core_preobj: (m) => {
    const cum = Boolean(m.isCumulative);
    return {
      myDisplay: `직전 ${fmtCount(m.primary ?? 0, cum)}회 · 고립 ${fmtCount(m.secondary ?? 0, cum)}회`,
      standardDisplay: `직전 ${P.jugPreObj.passPre}회 · 고립 ≤ ${P.jugPreObj.passIso}회`,
      ...fmtDeathsEnemy(m, true),
    };
  },
  mid_core_lane15: (m) => fmtLane15(m, P.midLane15.passCs, P.midLane15.passGd),
  mid_core_kp: (m) => fmtKpDuty(m, P.midKp.passMin),
  mid_core_preobj: (m) => {
    const cum = Boolean(m.isCumulative);
    return {
      myDisplay: `직전 ${fmtCount(m.primary ?? 0, cum)}회 · 손해 ${fmtCount(m.secondary ?? 0, cum)}회`,
      standardDisplay: `직전 ≤ ${P.midPreObj.passPre}회 · 손해 ≤ ${P.midPreObj.passCostly}회`,
      ...fmtDeathsEnemy(m, true),
    };
  },
  adc_core_farm: (m) => ({
    myDisplay: `${(m.primary ?? 0).toFixed(1)} CS/분`,
    standardDisplay: `≥ ${P.adcFarm.passMin.toFixed(1)} CS/분`,
    enemyDisplay: typeof m.enemyValue === 'number' ? `${m.enemyValue.toFixed(1)}/분` : null,
    enemyDiffDisplay: typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '/분', 1) : null,
  }),
  adc_core_surv: (m) => ({
    myDisplay: typeof m.primary === 'number' ? `${Math.round(m.primary)}%` : NO_DATA_LABEL,
    standardDisplay: `≥ ${P.adcSurv.passMin}%`,
    ...fmtDeathsEnemy(m, true),
  }),
  adc_core_risk: (m) => {
    const cum = Boolean(m.isCumulative);
    return {
      myDisplay: `고립 ${fmtCount(m.primary ?? 0, cum)} · 손해 ${fmtCount(m.secondary ?? 0, cum)}회`,
      standardDisplay: `고립 ≤ ${P.adcRisk.passIso} · 손해 ≤ ${P.adcRisk.passCostly}회`,
      enemyDisplay: null,
      enemyDiffDisplay: null,
    };
  },
  sup_core_vision: (m) => {
    const cum = Boolean(m.isCumulative);
    return {
      myDisplay: `${(m.primary ?? 0).toFixed(2)}/분 (제거 ${fmtCount(m.secondary ?? 0, cum)})`,
      standardDisplay: `≥ ${P.supVision.passMin.toFixed(2)}/분`,
      enemyDisplay: typeof m.enemyValue === 'number' ? `${m.enemyValue.toFixed(2)}/분` : null,
      enemyDiffDisplay:
        typeof m.diffValue === 'number' ? fmtSignedNum(m.diffValue, '/분', 2) : null,
    };
  },
  sup_core_kp: (m) => fmtKpDuty(m, P.supKp.passMin),
  sup_core_risk: (m) => {
    const cum = Boolean(m.isCumulative);
    return {
      myDisplay: `직전 ${fmtCount(m.primary ?? 0, cum)} · 손해 ${fmtCount(m.secondary ?? 0, cum)}회`,
      standardDisplay: `직전 ≤ ${P.supRisk.passPre} · 손해 ≤ ${P.supRisk.passCostly}회`,
      ...fmtDeathsEnemy(m, true),
    };
  },
};
