import type { CoreDutyKey, RoleId } from '@riftpulse/domain';

export interface DutyCopyMeta {
  label: string;
  altLabel?: string;
  shortDesc: string;
  altShortDesc?: string;
  passHint: string;
  enemyLoseHint: string;
  warnHint: string;
  failHint: string;
}

export const ROLE_TITLES: Readonly<Record<RoleId, string>> = {
  TOP: '사이드 주도권 · 고립 억제',
  JUG: '초반 템포 · 오브젝트 설계',
  MID: '라인 선푸시 · 합류 · 화력',
  ADC: '안전 성장 · 최대 화력 · 생존',
  SUP: '시야 경제 · 선세팅 · 교전 제어',
};

export const ROLE_LABELS_KO: Readonly<Record<RoleId, string>> = {
  TOP: '탑',
  JUG: '정글',
  MID: '미드',
  ADC: '원딜',
  SUP: '서폿',
};

export const CORE_DUTY_CATALOG: Readonly<Record<CoreDutyKey, DutyCopyMeta>> = {
  top_core_lane15: {
    label: '15분 라인전 기반',
    shortDesc: '초반 맞라인 CS·골드 격차를 버티거나 앞서 나가는 기본기',
    passHint: '초반 15분 라인전을 안정적으로 버텨 팀의 초반 기반을 지켜냈습니다.',
    enemyLoseHint: '기준선은 지켰으나 상대 탑이 더 큰 격차를 벌렸습니다.',
    warnHint: '불리한 상성일수록 무리한 딜교환 대신 경험치와 웨이브 손실 최소화에 집중하세요.',
    failHint: '15분 라인전 격차가 크게 벌어졌습니다. 초반 솔로킬·갱킹 회피가 최우선 과제입니다.',
  },
  top_core_isolated: {
    label: '고립 데스 억제',
    shortDesc: '사이드 라인에서 아군 합류 없이 혼자 끊기는 실수 방지',
    passHint: '사이드 압박 중에도 적 위치를 의식해 고립사를 잘 억제했습니다.',
    enemyLoseHint: '고립사는 적었으나 전체 데스가 상대 탑보다 많았습니다.',
    warnHint: '상대 정글·서폿 위치가 안 보일 때는 강가 너머 푸시를 한 템포 멈추세요.',
    failHint: '사이드 고립 데스가 잦아 상대에게 공짜 현상금과 오브젝트 각을 내주었습니다.',
  },
  top_core_costly: {
    label: '손해 데스 억제',
    shortDesc: '교환 이득 없이 일방적으로 잘린 순손실 데스 관리',
    passHint: '불필요한 일방적 데스 없이 팀에 이득을 남기는 플레이를 했습니다.',
    enemyLoseHint: '손해 데스는 적었으나 상대 탑보다 데스가 많았습니다.',
    warnHint: '오브젝트 1분 전 무리한 사이드 깊숙이 진입을 줄이면 손해 데스가 크게 줍니다.',
    failHint: '교환 이득 없는 손해 데스가 많았습니다. 아군 본대와 라인 타이밍을 맞춰주세요.',
  },
  jug_core_obj: {
    label: '오브젝트 주도권',
    shortDesc: '용·유충·전령·바론 등 핵심 오브젝트 딜·확보 기여',
    passHint: '오브젝트 주도권을 적극적으로 설계하고 확보에 크게 기여했습니다.',
    enemyLoseHint: '오브젝트 딜은 넣었으나 상대 정글의 오브젝트 장악력이 더 높았습니다.',
    warnHint: '유충·드래곤 생성 40초 전에 동선을 미리 해당 진영으로 맞춰 보세요.',
    failHint:
      '오브젝트 기여도가 크게 부족했습니다. 5인 팀 정글의 1순위 책임은 오브젝트 설계입니다.',
  },
  jug_core_kp: {
    label: '교전 관여율 (KP)',
    shortDesc: '팀 전체 킬 중 정글이 갱킹·합류로 관여한 비율',
    passHint: '팀 교전과 갱킹에 꾸준히 합류해 정글 영향력을 확실히 발휘했습니다.',
    enemyLoseHint: '관여율은 준수했으나 상대 정글이 더 많은 교전에 개입했습니다.',
    warnHint: '캠프 정리에만 묶이지 말고 라인 주도권 있는 쪽으로 먼저 동선을 연결하세요.',
    failHint: '교전 관여율이 너무 낮아 아군 라인들이 수적 열세에 놓였습니다.',
  },
  jug_core_preobj: {
    label: '오브젝트 직전 생존',
    shortDesc: '강타를 쥔 정글러가 오브젝트 직전 잘리지 않는 리스크 관리',
    passHint: '강타를 지닌 정글러가 중요 타이밍에 절대 잘리지 않고 팀을 지켰습니다.',
    enemyLoseHint: '오브젝트 직전은 버텼으나 전체 데스가 상대 정글보다 많았습니다.',
    warnHint: '오브젝트 1분 전 카정이나 시야 없는 강가 단독 진입을 피하세요.',
    failHint: '오브젝트 직전 정글 데스가 발생해 팀 전체 오브젝트 설계가 무너졌습니다.',
  },
  mid_core_lane15: {
    label: '15분 라인전 기반',
    shortDesc: '미드 라인 주도권의 기반이 되는 15분 CS·골드 격차',
    passHint: '미드 라인전을 탄탄하게 가져가 정글·오브젝트 주도권의 발판을 만들었습니다.',
    enemyLoseHint: '기준선은 지켰으나 상대 미드가 더 앞서 나갔습니다.',
    warnHint: '미니언 웨이브를 먼저 정리하고 시야를 잡으면 주도권 유지가 쉬워집니다.',
    failHint: '미드 라인전이 크게 밀려 아군 정글과 오브젝트 합류가 연쇄적으로 늦어졌습니다.',
  },
  mid_core_kp: {
    label: '교전 합류율 (KP)',
    shortDesc: '중앙 라인으로서 강가·오브젝트 교전에 합류한 비율',
    passHint: '미드 합류가 빨라 강가 교전과 한타에서 수적 우위를 만들어 주었습니다.',
    enemyLoseHint: '합류는 했으나 상대 미드가 더 많은 교전에 관여했습니다.',
    warnHint: '정글이 오브젝트나 강가에 들어갈 때 미드 웨이브를 선푸시해 먼저 합류하세요.',
    failHint: '미드 교전 합류율이 낮아 팀이 계속 소수전 열세에 빠졌습니다.',
  },
  mid_core_preobj: {
    label: '오브젝트 직전 생존',
    shortDesc: '미드 선푸시·시야 싸움 중 오브젝트 직전 잘림 방지',
    passHint: '핵심 딜러인 미드가 오브젝트 직전에 잘리지 않고 안정적으로 합류했습니다.',
    enemyLoseHint: '오브젝트 직전은 버텼으나 전체 데스가 상대 미드보다 많았습니다.',
    warnHint: '오브젝트 1분 전 사이드 파밍 시 상대 서폿/정글 위치를 꼭 확인하세요.',
    failHint: '오브젝트 직전 데스로 팀의 핵심 화력 없이 한타를 치르게 되었습니다.',
  },
  adc_core_farm: {
    label: '안전 성장 (CS/분)',
    shortDesc: '원딜의 기본 화력 기반이 되는 꾸준한 파밍 속도',
    passHint: '안정적인 CS 수급으로 중후반 코어 타이밍을 제때 맞췄습니다.',
    enemyLoseHint: '파밍은 준수했으나 상대 원딜이 더 빠르게 성장했습니다.',
    warnHint: '중반 이후 미드 웨이브를 놓치지 않고 챙기면 CS/분이 크게 오릅니다.',
    failHint: '원딜 성장 속도가 기준에 미달했습니다. 교전 사이사이 웨이브 수급을 우선하세요.',
  },
  adc_core_surv: {
    label: '한타 생존율',
    shortDesc: '후반 핵심 딜러가 한타에서 끝까지 살아남는 포지셔닝',
    passHint: '한타에서 끝까지 살아남아 팀의 지속 딜과 마무리를 책임졌습니다.',
    enemyLoseHint: '생존율은 양호했으나 상대 원딜보다 전체 데스가 많았습니다.',
    warnHint: '상대 핵심 이니시 스킬이 빠질 때까지 반 발짝 뒤에서 대기해 보세요.',
    failHint: '원딜이 한타 초반에 먼저 끊겨 팀 딜량이 급감했습니다. 생존 포지셔닝이 최우선입니다.',
  },
  adc_core_risk: {
    label: '고립·손해 데스 억제',
    shortDesc: '원딜이 혼자 라인을 밀거나 시야 없이 잘리는 치명적 실수 방지',
    passHint: '불필요한 고립사 없이 안전하게 성장과 교전을 이어갔습니다.',
    enemyLoseHint: '고립사는 적었으나 데스 관리가 아쉬웠습니다.',
    warnHint: '중반 이후 사이드 웨이브를 혼자 깊게 밀지 말고 서폿·본대와 동행하세요.',
    failHint: '원딜의 단독 잘림과 손해 데스가 잦아 팀의 후반 보험이 무너졌습니다.',
  },
  sup_core_vision: {
    label: '시야 장악 (VSPM)',
    shortDesc: '모든 서폿의 제1의무 — 분당 시야점수 및 적 와드 제거',
    passHint: '서폿의 핵심 의무인 시야 장악과 와드 제거를 탄탄하게 수행했습니다.',
    enemyLoseHint: '시야 점수는 준수했으나 상대 서폿의 시야 장악력이 더 높았습니다.',
    warnHint: '서폿 퀘스트 완료 직후 렌즈로 교체하고 오브젝트 주변 시야를 먼저 지워보세요.',
    failHint: '시야 장악이 서폿 기준에 크게 미달했습니다. 딜/킬보다 시야 확보가 우선입니다.',
  },
  sup_core_kp: {
    label: '교전 · 오브젝트 관여',
    shortDesc: '서폿은 딜량이 아닌 교전 합류(KP)와 오브젝트 참여로 기여',
    passHint: '팀 교전과 오브젝트 싸움에 꾸준히 합류해 서폿 존재감을 보여주었습니다.',
    enemyLoseHint: '합류율은 괜찮았으나 상대 서폿의 로밍·교전 관여가 더 높았습니다.',
    warnHint: '바텀 라인을 밀어둔 타이밍에 정글·미드와 함께 움직여 관여율을 높여보세요.',
    failHint: '팀 교전 관여율이 낮아 서폿 없이 4:5 싸움이 반복되었습니다.',
  },
  sup_core_risk: {
    label: '손해 · 직전 데스 억제',
    shortDesc: '시야 작업 중 단독 짤림 및 오브젝트 직전 데스 방지',
    passHint: '시야 작업 중 무리하게 끊기지 않고 안정적으로 팀을 보좌했습니다.',
    enemyLoseHint: '위험 데스는 적었으나 전체 데스가 상대 서폿보다 많았습니다.',
    warnHint: '어두운 정글에 혼자 와드 박으러 가지 말고 정글·미드와 2인 1조로 움직이세요.',
    failHint: '시야 작업 중 단독 짤림과 오브젝트 직전 데스가 팀에 큰 손실을 주었습니다.',
  },
};
