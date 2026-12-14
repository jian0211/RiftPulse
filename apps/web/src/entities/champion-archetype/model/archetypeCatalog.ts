import type { ChampionArchetypeId, RoleId } from '@riftpulse/domain';

export interface ChampionArchetypeInfo {
  id: ChampionArchetypeId;
  role: RoleId;
  label: string;
  shortTag: string;
  summary: string;
  keyMetrics: string[];
}

export const ARCHETYPE_CATALOG: Record<ChampionArchetypeId, ChampionArchetypeInfo> = {
  sup_tank: {
    id: 'sup_tank',
    role: 'SUP',
    label: '탱커 · 이니시',
    shortTag: '탱커/이니시',
    summary: '선진입 CC로 한타를 열고 전방에서 상대 스킬을 흡수하는 역할',
    keyMetrics: ['CC 킬 연계 / CC 시간', '팀 피해 흡수 비중'],
  },
  sup_enchanter: {
    id: 'sup_enchanter',
    role: 'SUP',
    label: '유틸 · 엔찬터',
    shortTag: '유틸/힐·실드',
    summary: '후방에서 아군 캐리를 힐·실드로 보호하며 한타 지속력을 극대화하는 역할',
    keyMetrics: ['유효 힐·실드 / 아군 구출', '한타 생존율'],
  },
  sup_catcher: {
    id: 'sup_catcher',
    role: 'SUP',
    label: '캐처 · 그랩',
    shortTag: '캐처/픽오프',
    summary: '시야 밖 변수 창출과 그랩·속박으로 상대를 먼저 잘라내는 역할',
    keyMetrics: ['아군 연계 픽오프', 'CC 킬 연계 / 로밍 관여'],
  },
  sup_mage: {
    id: 'sup_mage',
    role: 'SUP',
    label: '딜 · 견제 포터',
    shortTag: '딜/견제',
    summary: '라인전 견제와 포킹 화력으로 바텀 주도권을 잡되, 서폿 기본 시야·합류를 병행하는 역할',
    keyMetrics: ['유효 딜 비율', '15분 라인 압박 (GD@15)'],
  },
  jug_tank: {
    id: 'jug_tank',
    role: 'JUG',
    label: '탱커 · 이니시 정글',
    shortTag: '탱커/이니시',
    summary: '오브젝트 선진입과 확실한 CC 연계로 팀 한타 각을 여는 역할',
    keyMetrics: ['CC 킬 연계 / CC 시간', '팀 피해 흡수 비중'],
  },
  jug_bruiser: {
    id: 'jug_bruiser',
    role: 'JUG',
    label: '브루저 · 템포 정글',
    shortTag: '브루저/템포',
    summary: '초반 교전·갱킹으로 주도권을 굴리고 중반 오브젝트 한타에서 어그로를 끄는 역할',
    keyMetrics: ['초반 정글 템포 / 교전 관여', '한타 생존율'],
  },
  jug_carry: {
    id: 'jug_carry',
    role: 'JUG',
    label: '캐리 · 성장 정글',
    shortTag: '캐리/성장',
    summary: '빠른 캠프 성장으로 코어를 앞당기고 중후반 딜링으로 게임을 끝내는 역할',
    keyMetrics: ['성장 속도 (CS/분 · 골드)', '유효 딜 비율'],
  },
  top_tank: {
    id: 'top_tank',
    role: 'TOP',
    label: '탱커 · 프론트 탑',
    shortTag: '탱커/프론트',
    summary: '라인전을 안정적으로 버틴 뒤 한타 최전선에서 피해 흡수와 CC를 책임지는 역할',
    keyMetrics: ['팀 피해 흡수 비중', 'CC 킬 연계 / 한타 생존'],
  },
  top_split: {
    id: 'top_split',
    role: 'TOP',
    label: '스플릿 · 브루저 탑',
    shortTag: '스플릿/브루저',
    summary: '사이드 라인 1:1 압박과 포탑 철거로 상대 인원을 분산시키는 역할',
    keyMetrics: ['포탑 철거 딜량', '15분 맞라인 우위 (GD@15)'],
  },
  top_ranged: {
    id: 'top_ranged',
    role: 'TOP',
    label: '원거리 · 딜러 탑',
    shortTag: '딜러/견제',
    summary: '초반 사거리 우위와 한타 광역 화력으로 골드를 딜로 전환하는 역할',
    keyMetrics: ['유효 딜 비율', '골드당 딜 효율'],
  },
  mid_mage: {
    id: 'mid_mage',
    role: 'MID',
    label: '메이지 · 컨트롤 미드',
    shortTag: '메이지/화력',
    summary: '미드 라인 주도권과 안정적인 포지셔닝으로 한타 핵심 광역 딜을 넣는 역할',
    keyMetrics: ['유효 딜 비율', '한타 생존율'],
  },
  mid_assassin: {
    id: 'mid_assassin',
    role: 'MID',
    label: '암살자 · 픽오프 미드',
    shortTag: '암살/픽오프',
    summary: '기동성과 폭발 딜로 상대 핵심 딜러를 자르고 사이드 로밍으로 변수를 만드는 역할',
    keyMetrics: ['픽오프 · 솔로킬', '손해 데스 억제'],
  },
  mid_roam: {
    id: 'mid_roam',
    role: 'MID',
    label: '로밍 · 유틸 미드',
    shortTag: '로밍/유틸',
    summary: '빠른 라인 푸시 후 정글·사이드 합류와 CC로 팀 전체 템포를 끌어올리는 역할',
    keyMetrics: ['CC 킬 연계 / CC 시간', '포탑 · 오브젝트 합류 딜'],
  },
  adc_hyper: {
    id: 'adc_hyper',
    role: 'ADC',
    label: '하이퍼캐리 원딜',
    shortTag: '하이퍼캐리',
    summary: '후반 3코어 이상 성장 후 팀 최대 지속 딜과 오브젝트 마무리를 책임지는 역할',
    keyMetrics: ['팀 내 딜 비중', '골드당 딜 효율'],
  },
  adc_utility: {
    id: 'adc_utility',
    role: 'ADC',
    label: '유틸 · 이니시 원딜',
    shortTag: '유틸/이니시',
    summary: '원거리 CC·시야·합류로 팀 교전을 열고 안정적인 보조 화력을 넣는 역할',
    keyMetrics: ['교전 관여율 (KP) · CC 연계', '오브젝트 · 포탑 딜'],
  },
  adc_lane: {
    id: 'adc_lane',
    role: 'ADC',
    label: '라인전 압박 원딜',
    shortTag: '라인압박',
    summary: '초반 바텀 주도권과 1차 포탑 압박으로 스노우볼을 여는 역할',
    keyMetrics: ['15분 맞라인 골드차 (GD@15)', '포탑 철거 딜량'],
  },
};

export function getChampionArchetypeInfo(id: ChampionArchetypeId): ChampionArchetypeInfo {
  return ARCHETYPE_CATALOG[id];
}
