import {
  type ArchetypeDutyKey,
  type ChampionArchetypeId,
  type DutyMetricSnapshot,
  ROLE_SCORECARD_POLICY,
} from '@riftpulse/domain';
import { fmtK } from './kpiMathHelpers.ts';

const A = ROLE_SCORECARD_POLICY.archetype;

export const ARCHETYPE_LABELS: Readonly<Record<ChampionArchetypeId, string>> = {
  sup_tank: '탱커 · 이니시',
  sup_enchanter: '유틸 · 엔찬터',
  sup_catcher: '캐처 · 그랩',
  sup_mage: '딜 · 견제 포터',
  jug_tank: '탱커 · 이니시 정글',
  jug_bruiser: '브루저 · 템포 정글',
  jug_carry: '캐리 · 성장 정글',
  top_tank: '탱커 · 프론트 탑',
  top_split: '스플릿 · 브루저 탑',
  top_ranged: '원거리 · 딜러 탑',
  mid_mage: '메이지 · 컨트롤 미드',
  mid_assassin: '암살자 · 픽오프 미드',
  mid_roam: '로밍 · 유틸 미드',
  adc_hyper: '하이퍼캐리 원딜',
  adc_utility: '유틸 · 이니시 원딜',
  adc_lane: '라인전 압박 원딜',
};

export interface DutyCopyInfo {
  label: string;
  altLabel?: string;
  shortDesc: string;
  altShortDesc?: string;
}

const TANK_SOAK: DutyCopyInfo = {
  label: '팀 피해 흡수 비중',
  shortDesc: '앞라인에서 상대 스킬과 화력을 대신 받아낸 비중',
};
const CC_ENGAGE: DutyCopyInfo = {
  label: 'CC 교전 제어',
  altLabel: 'CC 킬 연계',
  shortDesc: '교전에서 상대를 묶어 아군 호응을 유도한 CC 누적 시간',
  altShortDesc: '적중시킨 CC가 실제 아군 킬로 연결된 횟수',
};
const EFF_DMG: DutyCopyInfo = {
  label: '유효 딜 비율',
  shortDesc: '전체 딜량 중 실제 킬로 이어진 교전에 기여한 실질 화력 비중',
};
const TF_SURV: DutyCopyInfo = {
  label: '한타 생존율',
  shortDesc: '12분 이후 다수 교전에서 살아남아 지속 기여한 비율',
};
const TURRET_PUSH: DutyCopyInfo = {
  label: '포탑 철거 압박',
  shortDesc: '사이드 압박 및 한타 승리 후 실제 포탑 철거로 전환한 딜량',
};

export const ARCHETYPE_DUTY_COPY: Readonly<Record<ArchetypeDutyKey, DutyCopyInfo>> = {
  top_arch_tank_soak: TANK_SOAK,
  top_arch_tank_cc: CC_ENGAGE,
  top_arch_ranged_eff: EFF_DMG,
  top_arch_ranged_dpg: {
    label: '골드당 딜 효율',
    shortDesc: '먹은 골드 비중 대비 챔피언 딜량 기여 효율',
  },
  top_arch_split_turret: TURRET_PUSH,
  top_arch_split_duel: {
    label: '사이드 1:1 압박',
    shortDesc: '솔로킬 또는 15분 맞라인 골드 우위로 사이드 주도권 확보',
  },
  jug_arch_tank_cc: CC_ENGAGE,
  jug_arch_tank_soak: TANK_SOAK,
  jug_arch_carry_farm: {
    label: '정글 성장 속도',
    shortDesc: '캐리 정글의 코어 타이밍을 앞당기는 분당 CS 및 초반 성장',
  },
  jug_arch_carry_eff: EFF_DMG,
  jug_arch_bruiser_tempo: {
    label: '초반 템포 주도',
    shortDesc: '15분 정글 골드 격차 및 바위게·초반 소규모 교전 주도',
  },
  jug_arch_bruiser_surv: TF_SURV,
  mid_arch_ass_pick: {
    label: '픽오프 · 솔로킬',
    shortDesc: '암살자로서 상대 핵심 타겟을 단독 또는 연계로 잘라낸 횟수',
  },
  mid_arch_ass_eff: EFF_DMG,
  mid_arch_roam_cc: CC_ENGAGE,
  mid_arch_roam_push: TURRET_PUSH,
  mid_arch_mage_eff: EFF_DMG,
  mid_arch_mage_surv: TF_SURV,
  adc_arch_util_kp: {
    label: '교전 관여 · 이니시 연계',
    shortDesc: '유틸 원딜의 핵심인 높은 교전 관여율과 CC 연계',
  },
  adc_arch_util_obj: TURRET_PUSH,
  adc_arch_lane_gd15: {
    label: '15분 바텀 라인 압박',
    shortDesc: '라인전 강캐 원딜로서 15분 맞라인 골드·CS 우위 확보',
  },
  adc_arch_lane_turret: TURRET_PUSH,
  adc_arch_hyper_share: {
    label: '팀 내 화력 비중',
    shortDesc: '하이퍼캐리로서 팀 전체 챔피언 딜량에서 차지한 비중',
  },
  adc_arch_hyper_dpg: {
    label: '골드당 딜 효율',
    shortDesc: '팀이 몰아준 골드를 실제 챔피언 딜로 전환한 효율',
  },
  sup_arch_ench_heal: {
    label: '아군 보호 · 어시스트',
    altLabel: '유효 힐 · 실드량',
    shortDesc: '엔찬터 서폿의 교전 아군 보좌(어시스트) 기여',
    altShortDesc: '실제 아군 피해를 막거나 회복한 유효 힐·실드량 및 구출',
  },
  sup_arch_ench_surv: TF_SURV,
  sup_arch_catch_pick: {
    label: '교전 킬·어시 창출',
    altLabel: '아군 연계 픽오프',
    shortDesc: '시야 밖 변수와 그랩·속박으로 상대를 먼저 잘라낸 기여',
  },
  sup_arch_catch_cc: CC_ENGAGE,
  sup_arch_mage_eff: EFF_DMG,
  sup_arch_mage_pressure: {
    label: '서폿 보정 화력 비중',
    shortDesc: '딜포터 픽의 이유인 바텀 견제와 팀 화력 보조 (기본 의무 충족이 전제)',
  },
  sup_arch_tank_cc: CC_ENGAGE,
  sup_arch_tank_soak: TANK_SOAK,
};

export const STANDARD_DISPLAY_BUILDERS: Readonly<
  Record<ArchetypeDutyKey, (m: DutyMetricSnapshot) => string>
> = {
  top_arch_tank_soak: () => `≥ ${A.tankSoak.top.pass}%`,
  top_arch_tank_cc: (m) =>
    m.useAltMode ? `≥ ${A.ccEngage.top.passImmo}회` : `≥ ${A.ccEngage.top.passCc}초`,
  top_arch_ranged_eff: () => `≥ ${A.effDmg.carry.pass}%`,
  top_arch_ranged_dpg: () => `≥ ${A.dpg.pass.toFixed(2)}x`,
  top_arch_split_turret: () => `≥ ${fmtK(A.turretPush.topSplit.pass)}`,
  top_arch_split_duel: () =>
    `솔로킬 ≥ ${A.topSplitDuel.passSolo} 또는 GD@15 ≥ +${A.topSplitDuel.passGd}G`,
  jug_arch_tank_cc: (m) =>
    m.useAltMode ? `≥ ${A.ccEngage.jug.passImmo}회` : `≥ ${A.ccEngage.jug.passCc}초`,
  jug_arch_tank_soak: () => `≥ ${A.tankSoak.jug.pass}%`,
  jug_arch_carry_farm: () => `≥ ${A.jugCarryFarm.pass.toFixed(1)} CS/분`,
  jug_arch_carry_eff: () => `≥ ${A.effDmg.carry.pass}%`,
  jug_arch_bruiser_tempo: () => `GD@15 ≥ ${A.jugBruiserTempo.passGd}G`,
  jug_arch_bruiser_surv: () => `≥ ${A.tfSurv.jugBruiser.pass}%`,
  mid_arch_ass_pick: (m) =>
    m.useAltMode
      ? `합계 ≥ ${A.midAssPick.passPickMetric}회`
      : `킬 ≥ ${A.midAssPick.passKills} 또는 솔로킬 ≥ ${A.midAssPick.passSolo}`,
  mid_arch_ass_eff: () => `≥ ${A.effDmg.carry.pass}%`,
  mid_arch_roam_cc: (m) =>
    m.useAltMode ? `≥ ${A.ccEngage.mid.passImmo}회` : `≥ ${A.ccEngage.mid.passCc}초`,
  mid_arch_roam_push: () => `≥ ${fmtK(A.turretPush.midRoam.pass)}`,
  mid_arch_mage_eff: () => `≥ ${A.effDmg.carry.pass}%`,
  mid_arch_mage_surv: () => `≥ ${A.tfSurv.midMage.pass}%`,
  adc_arch_util_kp: () => `KP ≥ ${A.adcUtilKp.pass}%`,
  adc_arch_util_obj: () => `≥ ${fmtK(A.turretPush.adcUtil.pass)}`,
  adc_arch_lane_gd15: () => `GD@15 ≥ +${A.adcLaneGd15.pass}G`,
  adc_arch_lane_turret: () => `≥ ${fmtK(A.turretPush.adcLane.pass)}`,
  adc_arch_hyper_share: () => `≥ ${A.adcHyperShare.pass}%`,
  adc_arch_hyper_dpg: () => `≥ ${A.dpg.pass.toFixed(2)}x`,
  sup_arch_ench_heal: (m) =>
    m.useAltMode ? `≥ ${A.supEnchHeal.passPerMin}/분` : `≥ ${A.supEnchHeal.passAssists} 어시스트`,
  sup_arch_ench_surv: () => `≥ ${A.tfSurv.supEnchanter.pass}%`,
  sup_arch_catch_pick: (m) =>
    m.useAltMode ? `≥ ${A.supCatchPick.passPicks}회` : `≥ ${A.supCatchPick.passKa} 관여`,
  sup_arch_catch_cc: (m) =>
    m.useAltMode ? `≥ ${A.ccEngage.sup.passImmo}회` : `≥ ${A.ccEngage.sup.passCc}초`,
  sup_arch_mage_eff: () => `≥ ${A.effDmg.supMage.pass}%`,
  sup_arch_mage_pressure: () => `≥ ${A.supMageShare.pass}%`,
  sup_arch_tank_cc: (m) =>
    m.useAltMode ? `≥ ${A.ccEngage.sup.passImmo}회` : `≥ ${A.ccEngage.sup.passCc}초`,
  sup_arch_tank_soak: () => `≥ ${A.tankSoak.sup.pass}%`,
};
