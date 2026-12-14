import type { ArchetypeDutyKey, CoreDutyKey, RoleDutyKey } from '@riftpulse/domain';
import { CORE_DUTY_CATALOG, type DutyCopyMeta } from './coreDutyCatalog.ts';

const TANK_SOAK_META: DutyCopyMeta = {
  label: '팀 피해 흡수 비중',
  shortDesc: '앞라인에서 상대 스킬과 화력을 대신 받아낸 비중',
  passHint: '앞라인에서 충분한 피해를 흡수해 아군 딜러에게 안정적인 딜 각을 만들어 주었습니다.',
  enemyLoseHint: '피해 흡수는 했으나 상대 앞라인보다 버티는 힘이 부족했습니다.',
  warnHint: '한타 시작 전 시야 장악과 선진입 포지션으로 아군보다 먼저 스킬을 받아내 보세요.',
  failHint:
    '탱커/앞라인 역할 대비 피해 흡수 비중이 낮았습니다. 딜러 뒤가 아닌 최전선에서 각을 열어야 합니다.',
};

const CC_ENGAGE_META: DutyCopyMeta = {
  label: 'CC 교전 제어',
  altLabel: 'CC 킬 연계',
  shortDesc: '교전에서 상대를 묶어 아군 호응을 유도한 CC 누적 시간',
  altShortDesc: '적중시킨 CC가 실제 아군 킬로 연결된 횟수',
  passHint: '확실한 CC 연계로 아군 킬과 한타 승리를 열어 주었습니다.',
  enemyLoseHint: 'CC 기여는 있었으나 상대 이니시/제어력에 밀렸습니다.',
  warnHint: '아군 딜러 사거리와 호응 타이밍을 확인한 뒤 CC를 연계하면 킬 전환율이 크게 오릅니다.',
  failHint:
    '이니시/CC 역할 대비 교전 제어 기여가 부족했습니다. 오브젝트 선합류 후 먼저 각을 잡아보세요.',
};

const EFF_DMG_META: DutyCopyMeta = {
  label: '유효 딜 비율',
  shortDesc: '전체 딜량 중 실제 킬로 이어진 교전에 기여한 실질 화력 비중',
  passHint: '허수 딜이 아니라 실제 킬을 만들어내는 유효 화력 비중이 높았습니다.',
  enemyLoseHint: '유효 딜 비율은 준수했으나 상대 맞라이너보다 총 화력(DPM)이 밀렸습니다.',
  warnHint: '견제 후 킬각까지 이어지지 않는 소모전보다 오브젝트 교전 집중 화력을 높여보세요.',
  failHint: '실제 킬로 연결된 유효 딜 비중이 낮았습니다. 핵심 교전 합류와 타겟 집중이 필요합니다.',
};

const TF_SURV_META: DutyCopyMeta = {
  label: '한타 생존율',
  shortDesc: '12분 이후 다수 교전에서 살아남아 지속 기여한 비율',
  passHint: '교전에서 끝까지 살아남아 지속적인 영향력을 발휘했습니다.',
  enemyLoseHint: '한타 생존율은 양호했으나 전체 데스가 상대보다 많았습니다.',
  warnHint: '상대 핵심 진입 스킬이 빠진 뒤 포지션을 잡으면 생존율이 크게 올라갑니다.',
  failHint: '한타 초반에 너무 빨리 끊겼습니다. 안전 거리 유지와 생존 스킬 아끼기가 최우선입니다.',
};

const TURRET_PUSH_META: DutyCopyMeta = {
  label: '포탑 철거 압박',
  shortDesc: '사이드 압박 및 한타 승리 후 실제 포탑 철거로 전환한 딜량',
  passHint: '사이드와 포탑 철거로 상대 운영을 강하게 압박했습니다.',
  enemyLoseHint: '포탑 딜은 넣었으나 상대의 철거 속도가 더 빨랐습니다.',
  warnHint: '라인 주도권이나 교전 승리 직후 포탑 체력을 깎는 습관을 더 살려보세요.',
  failHint: '포탑 철거 기여가 부족했습니다. 킬 이후 집 대신 포탑 압박으로 이득을 굳히세요.',
};

const ARCHETYPE_DUTY_CATALOG: Readonly<Record<ArchetypeDutyKey, DutyCopyMeta>> = {
  top_arch_tank_soak: TANK_SOAK_META,
  top_arch_tank_cc: CC_ENGAGE_META,
  top_arch_ranged_eff: EFF_DMG_META,
  top_arch_ranged_dpg: {
    label: '골드당 딜 효율',
    shortDesc: '먹은 골드 비중 대비 챔피언 딜량 기여 효율',
    passHint: '원거리/딜러 탑으로서 먹은 골드를 높은 화력으로 완벽히 전환했습니다.',
    enemyLoseHint: '효율은 좋았으나 상대 탑의 골드 전환 효율이 더 높았습니다.',
    warnHint: '한타 진입 전 견제 포지션을 미리 잡아 딜 기여도를 끌어올려 보세요.',
    failHint: '딜러 탑을 픽했으나 골드 대비 화력 전환이 부족했습니다.',
  },
  top_arch_split_turret: TURRET_PUSH_META,
  top_arch_split_duel: {
    label: '사이드 1:1 압박',
    shortDesc: '솔로킬 또는 15분 맞라인 골드 우위로 사이드 주도권 확보',
    passHint: '사이드 1:1 주도권을 잡아 상대의 인원 분산을 이끌어냈습니다.',
    enemyLoseHint: '주도권은 있었으나 상대가 더 크게 성장했습니다.',
    warnHint: '1코어 타이밍을 기준으로 확실한 1:1 압박 각을 만들어 보세요.',
    failHint: '스플릿 브루저의 강점인 사이드 주도권을 살리지 못했습니다.',
  },
  jug_arch_tank_cc: CC_ENGAGE_META,
  jug_arch_tank_soak: TANK_SOAK_META,
  jug_arch_carry_farm: {
    label: '정글 성장 속도',
    shortDesc: '캐리 정글의 코어 타이밍을 앞당기는 분당 CS 및 초반 성장',
    passHint: '캐리 정글답게 빠른 캠프 순환으로 성장 우위를 확보했습니다.',
    enemyLoseHint: '성장은 준수했으나 상대 정글이 더 빠르게 성장했습니다.',
    warnHint: '불확실한 갱킹 대기 시간을 줄이고 캠프 리젠 타이밍에 맞춰 순환하세요.',
    failHint: '캐리 정글을 픽했으나 성장 속도가 느려 중반 파워 스파이크가 밀렸습니다.',
  },
  jug_arch_carry_eff: EFF_DMG_META,
  jug_arch_bruiser_tempo: {
    label: '초반 템포 주도',
    shortDesc: '15분 정글 골드 격차 및 바위게·초반 소규모 교전 주도',
    passHint: '초반 정글 템포를 쥐고 상대 정글보다 먼저 움직였습니다.',
    enemyLoseHint: '초반 템포가 상대 정글에게 밀렸습니다.',
    warnHint: '첫 바위게·유충 타이밍에 미드/탑 주도권 있는 쪽으로 동선을 설계하세요.',
    failHint: '초반 15분 정글 격차가 벌어져 중반 교전 주도권을 내주었습니다.',
  },
  jug_arch_bruiser_surv: TF_SURV_META,
  mid_arch_ass_pick: {
    label: '픽오프 · 솔로킬',
    shortDesc: '암살자로서 상대 핵심 타겟을 단독 또는 연계로 잘라낸 횟수',
    passHint: '암살자답게 확실한 픽오프와 킬 창출로 상대 진형을 흔들었습니다.',
    enemyLoseHint: '킬은 만들었으나 상대 미드의 킬 영향력이 더 컸습니다.',
    warnHint: '시야 없는 측면 진입으로 상대 원딜·서폿의 이동 동선을 끊어보세요.',
    failHint: '암살자 픽의 핵심인 변수 창출(픽오프·킬 압박)이 부족했습니다.',
  },
  mid_arch_ass_eff: EFF_DMG_META,
  mid_arch_roam_cc: CC_ENGAGE_META,
  mid_arch_roam_push: TURRET_PUSH_META,
  mid_arch_mage_eff: EFF_DMG_META,
  mid_arch_mage_surv: TF_SURV_META,
  adc_arch_util_kp: {
    label: '교전 관여 · 이니시 연계',
    shortDesc: '유틸 원딜의 핵심인 높은 교전 관여율과 CC 연계',
    passHint: '유틸 원딜답게 높은 교전 관여와 원거리 CC로 팀 싸움을 열어 주었습니다.',
    enemyLoseHint: '관여율은 좋았으나 상대 원딜의 교전 기여가 더 컸습니다.',
    warnHint: '글로벌 궁극기나 장거리 CC로 미드·정글 소규모 교전부터 적극 지원하세요.',
    failHint: '유틸 원딜을 픽했으나 교전 관여율이 낮아 픽의 장점을 살리지 못했습니다.',
  },
  adc_arch_util_obj: TURRET_PUSH_META,
  adc_arch_lane_gd15: {
    label: '15분 바텀 라인 압박',
    shortDesc: '라인전 강캐 원딜로서 15분 맞라인 골드·CS 우위 확보',
    passHint: '초반 라인전 강점을 확실히 살려 바텀 주도권과 골드 격차를 벌렸습니다.',
    enemyLoseHint: '초반 격차를 만들지 못해 상대 원딜에게 편한 성장을 내주었습니다.',
    warnHint: '초반 라인 푸시 후 1차 포탑 압박과 첫 드래곤 주도권으로 연결해 보세요.',
    failHint: '라인전 압박형 원딜로 초반에 밀리면 중후반 캐리력이 급감합니다.',
  },
  adc_arch_lane_turret: TURRET_PUSH_META,
  adc_arch_hyper_share: {
    label: '팀 내 화력 비중',
    shortDesc: '하이퍼캐리로서 팀 전체 챔피언 딜량에서 차지한 비중',
    passHint: '팀의 핵심 하이퍼캐리로서 충분한 화력 비중을 책임졌습니다.',
    enemyLoseHint: '기준은 넘겼으나 상대 원딜의 화력 비중이 더 높았습니다.',
    warnHint: '안전한 포지션을 유지하면서도 앞라인부터 끊임없이 평타 딜을 누적하세요.',
    failHint: '하이퍼캐리 원딜 대비 팀 내 딜 비중이 낮았습니다.',
  },
  adc_arch_hyper_dpg: {
    label: '골드당 딜 효율',
    shortDesc: '팀이 몰아준 골드를 실제 챔피언 딜로 전환한 효율',
    passHint: '먹은 골드 이상으로 화력을 뿜어내며 캐리 역할을 완수했습니다.',
    enemyLoseHint: '효율은 괜찮았으나 상대 원딜의 골드 전환 효율이 더 좋았습니다.',
    warnHint: '2~3코어 완성 시점의 오브젝트 한타에서 적극적으로 딜을 쏟아부으세요.',
    failHint: '성장 대비 실제 교전 딜 전환이 아쉬웠습니다.',
  },
  sup_arch_ench_heal: {
    label: '아군 보호 · 어시스트',
    altLabel: '유효 힐 · 실드량',
    shortDesc: '엔찬터 서폿의 교전 아군 보좌(어시스트) 기여',
    altShortDesc: '실제 아군 피해를 막거나 회복한 유효 힐·실드량 및 구출',
    passHint: '유틸 서폿답게 아군 캐리를 훌륭하게 보호하며 한타 지속력을 높였습니다.',
    enemyLoseHint: '보좌는 했으나 상대 서폿의 교전 지원이 더 컸습니다.',
    warnHint: '아군 캐리가 물리는 타이밍에 맞춰 핵심 보호 스킬을 아껴 써보세요.',
    failHint: '유틸 서폿의 핵심인 아군 보호·힐·실드 기여도가 부족했습니다.',
  },
  sup_arch_ench_surv: TF_SURV_META,
  sup_arch_catch_pick: {
    label: '교전 킬·어시 창출',
    altLabel: '아군 연계 픽오프',
    shortDesc: '시야 밖 변수와 그랩·속박으로 상대를 먼저 잘라낸 기여',
    passHint: '캐처 서폿답게 날카로운 변수 창출과 픽오프로 교전을 열었습니다.',
    enemyLoseHint: '변수는 만들었으나 상대 서폿의 교전 관여가 더 높았습니다.',
    warnHint: '오브젝트 40초 전 어두운 길목에서 정글과 함께 잘라먹기 각을 노려보세요.',
    failHint: '캐처 서폿의 핵심인 픽오프·변수 창출 기여가 부족했습니다.',
  },
  sup_arch_catch_cc: CC_ENGAGE_META,
  sup_arch_mage_eff: EFF_DMG_META,
  sup_arch_mage_pressure: {
    label: '서폿 보정 화력 비중',
    shortDesc: '딜포터 픽의 이유인 바텀 견제와 팀 화력 보조 (기본 의무 충족이 전제)',
    passHint: '딜포터로서 충분한 화력을 보탰습니다. 기본 시야·합류와 함께 유지하세요.',
    enemyLoseHint: '딜 비중은 채웠으나 상대 서폿보다 화력이 밀렸습니다.',
    warnHint: '초반 라인전 견제와 오브젝트 전 포킹으로 상대 체력을 먼저 깎아두세요.',
    failHint: '딜포터를 픽했으나 화력 기여가 낮았습니다. 딜과 시야 균형을 점검하세요.',
  },
  sup_arch_tank_cc: CC_ENGAGE_META,
  sup_arch_tank_soak: TANK_SOAK_META,
};

export function getDutyCopyMeta(key: RoleDutyKey): DutyCopyMeta {
  if (key in CORE_DUTY_CATALOG) {
    return CORE_DUTY_CATALOG[key as CoreDutyKey];
  }
  return ARCHETYPE_DUTY_CATALOG[key as ArchetypeDutyKey];
}
