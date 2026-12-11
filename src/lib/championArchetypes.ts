import type {
  ChampionArchetypeId,
  ChampionArchetypeInfo,
  Role,
} from '../types/analytics.ts';

export const ARCHETYPE_CATALOG: Record<ChampionArchetypeId, ChampionArchetypeInfo> = {
  // SUP (4)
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

  // JUG (3)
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

  // TOP (3)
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

  // MID (3)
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

  // ADC (3)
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

export const ROLE_CORE_DUTY_SUMMARY: Record<Role, string[]> = {
  TOP: ['15분 라인전 (CS·골드차)', '고립 데스 억제', '손해 데스 억제'],
  JUG: ['오브젝트 확보·관여', '교전 관여율 (KP)', '오브젝트 직전 생존'],
  MID: ['15분 라인전 (CS·골드차)', '교전 합류율 (KP)', '오브젝트 직전 생존'],
  ADC: ['안전 성장 (CS/분)', '한타 생존율', '손해·고립 데스 억제'],
  SUP: ['시야 장악 (VSPM · 와드 제거)', '교전·오브젝트 관여 (KP)', '손해 데스 억제'],
};

const SUP_TANK = new Set([
  'Alistar', 'Amumu', 'Braum', 'Galio', 'Leona', 'Maokai', 'Nautilus', 'Poppy',
  'Rakan', 'Rell', 'Sett', 'Shen', 'TahmKench', 'Taric', 'Zac', 'Ornn', 'Malphite',
  'Sejuani', 'Pantheon', 'Gragas',
]);
const SUP_ENCHANTER = new Set([
  'Janna', 'Karma', 'Lulu', 'Milio', 'Nami', 'Renata', 'Sona', 'Soraka', 'Yuumi',
  'Seraphine', 'Ivern', 'Senna', 'Bard',
]);
const SUP_CATCHER = new Set([
  'Blitzcrank', 'Morgana', 'Neeko', 'Pyke', 'Swain', 'Thresh', 'Zyra', 'Fiddlesticks',
  'Elise', 'Ashe',
]);
const SUP_MAGE = new Set([
  'Brand', 'Hwei', 'Lux', 'Mel', 'Velkoz', 'Xerath', 'Shaco', 'Heimerdinger',
  'Teemo', 'Zilean', 'Annie', 'Syndra', 'Orianna', 'Taliyah',
]);

const JUG_TANK = new Set([
  'Amumu', 'Ivern', 'Maokai', 'Nunu', 'Poppy', 'Rammus', 'Rell', 'Sejuani',
  'Skarner', 'Zac', 'DrMundo', 'Shen', 'Chogath', 'Sion', 'Ornn', 'Malphite',
  'Udyr', 'Volibear', 'Gragas',
]);
const JUG_CARRY = new Set([
  'Belveth', 'Brand', 'Evelynn', 'Fiddlesticks', 'Graves', 'Gwen', 'Karthus',
  'Kayn', 'Khazix', 'Kindred', 'Lillia', 'MasterYi', 'Nidalee', 'Rengar', 'Shaco',
  'Shyvana', 'Taliyah', 'Viego', 'Zyra', 'Diana', 'Ekko', 'Zed', 'Talon', 'Qiyana',
  'Morgana', 'Sylas', 'Naafiri', 'Ambessa',
]);

const TOP_TANK = new Set([
  'Chogath', 'DrMundo', 'Gragas', 'KSante', 'Malphite', 'Maokai', 'Ornn', 'Poppy',
  'Shen', 'Sion', 'TahmKench', 'Zac', 'Sejuani', 'Skarner', 'Galio', 'Rammus',
  'Singed', 'Volibear',
]);
const TOP_RANGED = new Set([
  'Aurora', 'Gnar', 'Heimerdinger', 'Jayce', 'Kayle', 'Kennen', 'Quinn', 'Rumble',
  'Smolder', 'Teemo', 'Vayne', 'Vladimir', 'Ryze', 'Kassadin', 'Cassiopeia',
  'Swain', 'Varus', 'Graves', 'Akshan', 'Gangplank', 'Urgot', 'Viktor', 'Karma',
]);

const MID_ASSASSIN = new Set([
  'Akali', 'Akshan', 'Diana', 'Ekko', 'Fizz', 'Irelia', 'Kassadin', 'Katarina',
  'Leblanc', 'Naafiri', 'Pantheon', 'Qiyana', 'Sylas', 'Talon', 'Yasuo', 'Yone',
  'Zed', 'Tristana', 'Pyke', 'Rengar', 'Aurora',
]);
const MID_ROAM = new Set([
  'AurelionSol', 'Galio', 'Karma', 'Lissandra', 'Malzahar', 'Neeko', 'Ryze',
  'Seraphine', 'Swain', 'Taliyah', 'TwistedFate', 'Zilean', 'Ahri', 'Annie',
  'Gragas', 'Sion', 'Rumble',
]);

const ADC_UTILITY = new Set([
  'Ashe', 'Jhin', 'Senna', 'Seraphine', 'Sivir', 'Varus', 'Swain', 'Ziggs',
  'Hwei', 'Karthus', 'Brand', 'Lux', 'Veigar', 'Mel',
]);
const ADC_LANE = new Set([
  'Caitlyn', 'Corki', 'Draven', 'Ezreal', 'Kalista', 'Lucian', 'MissFortune',
  'Samira', 'Tristana', 'Nilah',
]);

function normalizeChampName(name: string): string {
  return String(name || '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '');
}

export function resolveChampionArchetype(
  championName: string,
  role: Role
): ChampionArchetypeInfo {
  const key = normalizeChampName(championName);

  if (role === 'SUP') {
    if (SUP_ENCHANTER.has(key)) return ARCHETYPE_CATALOG.sup_enchanter;
    if (SUP_CATCHER.has(key)) return ARCHETYPE_CATALOG.sup_catcher;
    if (SUP_MAGE.has(key)) return ARCHETYPE_CATALOG.sup_mage;
    if (SUP_TANK.has(key)) return ARCHETYPE_CATALOG.sup_tank;
    return ARCHETYPE_CATALOG.sup_tank;
  }

  if (role === 'JUG') {
    if (JUG_TANK.has(key)) return ARCHETYPE_CATALOG.jug_tank;
    if (JUG_CARRY.has(key)) return ARCHETYPE_CATALOG.jug_carry;
    return ARCHETYPE_CATALOG.jug_bruiser;
  }

  if (role === 'TOP') {
    if (TOP_TANK.has(key)) return ARCHETYPE_CATALOG.top_tank;
    if (TOP_RANGED.has(key)) return ARCHETYPE_CATALOG.top_ranged;
    return ARCHETYPE_CATALOG.top_split;
  }

  if (role === 'MID') {
    if (MID_ASSASSIN.has(key)) return ARCHETYPE_CATALOG.mid_assassin;
    if (MID_ROAM.has(key)) return ARCHETYPE_CATALOG.mid_roam;
    return ARCHETYPE_CATALOG.mid_mage;
  }

  // ADC
  if (ADC_UTILITY.has(key)) return ARCHETYPE_CATALOG.adc_utility;
  if (ADC_LANE.has(key)) return ARCHETYPE_CATALOG.adc_lane;
  return ARCHETYPE_CATALOG.adc_hyper;
}

export interface CompIdentityProfile {
  primaryStyle: string;
  tags: string[];
  frontlineCount: number;
  engageCount: number;
  scalingCarryCount: number;
  splitCount: number;
  winPlanHint: string;
}

export function analyzeTeamCompIdentity(
  slots: Array<{ championName: string; role: Role }>
): CompIdentityProfile {
  const archetypes = slots.map((s) => resolveChampionArchetype(s.championName, s.role));

  const frontlineCount = archetypes.filter((a) =>
    ['top_tank', 'jug_tank', 'sup_tank', 'top_split', 'jug_bruiser'].includes(a.id)
  ).length;
  const engageCount = archetypes.filter((a) =>
    ['top_tank', 'jug_tank', 'sup_tank', 'sup_catcher', 'jug_bruiser', 'mid_roam', 'adc_utility'].includes(a.id)
  ).length;
  const scalingCarryCount = archetypes.filter((a) =>
    ['adc_hyper', 'mid_mage', 'jug_carry', 'top_ranged'].includes(a.id)
  ).length;
  const splitCount = archetypes.filter((a) =>
    ['top_split', 'mid_assassin'].includes(a.id)
  ).length;
  const enchanterCount = archetypes.filter((a) => a.id === 'sup_enchanter').length;
  const lanePressureCount = archetypes.filter((a) =>
    ['adc_lane', 'sup_mage', 'top_ranged', 'jug_bruiser'].includes(a.id)
  ).length;

  const tags: string[] = [];
  if (engageCount >= 3) tags.push('강한 이니시');
  if (frontlineCount >= 2) tags.push(`앞라인 ${frontlineCount}명`);
  else tags.push('앞라인 부족 주의');
  if (scalingCarryCount >= 2) tags.push('중후반 한타 화력');
  if (enchanterCount >= 1 && scalingCarryCount >= 1) tags.push('캐리 보호 조합');
  if (splitCount >= 2) tags.push('1-3-1 사이드 압박');
  if (lanePressureCount >= 2) tags.push('초반 라인 주도권');

  let primaryStyle = '밸런스 한타 조합';
  let winPlanHint =
    '15분까지 무리 없이 버틴 뒤 오브젝트 합류 인원 우세로 5:5 한타를 설계하는 조합입니다.';

  if (engageCount >= 3 && frontlineCount >= 2) {
    primaryStyle = '정면 이니시 · 한타 조합';
    winPlanHint =
      '오브젝트 직전 선합류 후 확실한 선이니시로 한타를 열면 강합니다. 싸우기 전 고립 데스만 피하세요.';
  } else if (enchanterCount >= 1 && scalingCarryCount >= 2) {
    primaryStyle = '후반 캐리 보호 조합';
    winPlanHint =
      '초반 무리한 소규모 교전을 줄이고, 원딜/메이지가 2~3코어 타이밍까지 안전하게 성장해 한타 생존율을 높이는 게 핵심입니다.';
  } else if (splitCount >= 2) {
    primaryStyle = '사이드 스플릿 · 픽오프 조합';
    winPlanHint =
      '정면 5:5보다 사이드 포탑 압박과 시야 밖 잘라먹기(픽오프)로 수적 우위를 만든 뒤 오브젝트를 챙기세요.';
  } else if (lanePressureCount >= 2) {
    primaryStyle = '초반 주도권 · 스노우볼 조합';
    winPlanHint =
      '14분 전 라인 주도권과 첫 유충·드래곤을 먼저 선점해 15분 골드차(+1,500G 이상)를 벌려야 유리합니다.';
  } else if (frontlineCount <= 1) {
    primaryStyle = '포킹 · 카이팅 조합 (앞라인 얇음)';
    winPlanHint =
      '앞라인이 얇아 먼저 물리면 불리합니다. 오브젝트 선합류 후 받아치는 구도와 한타 생존 포지셔닝이 중요합니다.';
  }

  return {
    primaryStyle,
    tags,
    frontlineCount,
    engageCount,
    scalingCarryCount,
    splitCount,
    winPlanHint,
  };
}

export interface ArchetypeRadarPoint {
  axis: string;
  coreDuty: number;
  withArchetype: number;
}

const ROLE_RADAR_BASE: Record<Role, [number, number, number, number, number]> = {
  // [성장·라인전, 화력·철거, CC·변수, 생존·탱킹, 시야·합류]
  TOP: [65, 45, 40, 60, 45],
  JUG: [55, 45, 50, 55, 65],
  MID: [65, 55, 45, 50, 60],
  ADC: [70, 70, 25, 60, 35],
  SUP: [25, 25, 50, 60, 75],
};

const ARCHETYPE_RADAR_BOOST: Record<
  ChampionArchetypeId,
  [number, number, number, number, number]
> = {
  sup_tank: [5, 5, 40, 35, 15],
  sup_enchanter: [10, 5, 15, 35, 25],
  sup_catcher: [5, 15, 45, 10, 25],
  sup_mage: [30, 55, 15, 5, 10],
  jug_tank: [5, 5, 40, 40, 15],
  jug_bruiser: [20, 25, 20, 25, 20],
  jug_carry: [40, 45, 5, 15, 10],
  top_tank: [5, 5, 40, 35, 20],
  top_split: [25, 45, 10, 20, 10],
  top_ranged: [30, 50, 10, 10, 10],
  mid_mage: [20, 40, 15, 25, 10],
  mid_assassin: [20, 35, 30, 15, 20],
  mid_roam: [10, 20, 40, 10, 35],
  adc_hyper: [25, 30, 5, 25, 10],
  adc_utility: [10, 15, 50, 20, 25],
  adc_lane: [25, 25, 20, 15, 25],
};

export function getArchetypeRadarData(
  role: Role,
  archetypeId: ChampionArchetypeId
): ArchetypeRadarPoint[] {
  const axes = ['성장·라인전', '화력·철거', 'CC·변수', '생존·탱킹', '시야·합류'];
  const base = ROLE_RADAR_BASE[role];
  const boost = ARCHETYPE_RADAR_BOOST[archetypeId] || [20, 20, 20, 20, 20];

  return axes.map((axis, i) => ({
    axis,
    coreDuty: base[i],
    withArchetype: Math.min(100, base[i] + boost[i]),
  }));
}

// --- Quantitative Draft X-Ray & Power Curve Engine (Zero-API instant metrics) ---

const AP_CHAMPIONS = new Set([
  'Ahri', 'Akali', 'Amumu', 'Anivia', 'Annie', 'AurelionSol', 'Aurora', 'Azir',
  'Bard', 'Brand', 'Cassiopeia', 'Chogath', 'Diana', 'Ekko', 'Elise', 'Evelynn',
  'Fiddlesticks', 'Fizz', 'Galio', 'Gragas', 'Gwen', 'Heimerdinger', 'Hwei',
  'Ivern', 'Janna', 'Karma', 'Karthus', 'Kassadin', 'Kennen', 'Leblanc', 'Lillia',
  'Lissandra', 'Lulu', 'Lux', 'Malphite', 'Malzahar', 'Maokai', 'Mel', 'Milio',
  'Mordekaiser', 'Morgana', 'Nami', 'Neeko', 'Nidalee', 'Nunu', 'Orianna',
  'Renata', 'Rumble', 'Ryze', 'Sejuani', 'Seraphine', 'Singed', 'Sona', 'Soraka',
  'Swain', 'Sylas', 'Syndra', 'Taliyah', 'Teemo', 'TwistedFate', 'Veigar',
  'Velkoz', 'Vex', 'Viktor', 'Vladimir', 'Xerath', 'Yuumi', 'Zac', 'Ziggs',
  'Zilean', 'Zoe', 'Zyra', 'Alistar', 'Braum', 'Leona', 'Nautilus', 'Rakan',
  'Rell', 'TahmKench', 'Taric', 'Thresh', 'Blitzcrank',
]);

const MIXED_CHAMPIONS = new Set([
  'Corki', 'Ezreal', 'Jax', 'Kaisa', 'Katarina', 'Kayle', 'KogMaw', 'Shaco',
  'Shyvana', 'Smolder', 'Twitch', 'Udyr', 'Varus', 'Volibear', 'Warwick',
  'Yone', 'Ornn', 'Shen', 'Skarner', 'Zeri',
]);

const EARLY_SPIKE_CHAMPIONS = new Set([
  'Renekton', 'Pantheon', 'Darius', 'Jayce', 'Rumble', 'LeeSin', 'Elise',
  'Nidalee', 'XinZhao', 'JarvanIV', 'RekSai', 'Draven', 'Lucian', 'Kalista',
  'Caitlyn', 'Karma', 'Pyke', 'Nautilus', 'Leona', 'Blitzcrank', 'Leblanc',
  'Talon', 'Qiyana', 'Tristana', 'Kled', 'Olaf', 'Trundle', 'Riven', 'Sett',
]);

const LATE_SCALING_CHAMPIONS = new Set([
  'Kayle', 'Kassadin', 'AurelionSol', 'Smolder', 'Jinx', 'KogMaw', 'Vayne',
  'Aphelios', 'Sivir', 'Twitch', 'Zeri', 'Azir', 'Viktor', 'Orianna', 'Syndra',
  'Vladimir', 'Veigar', 'Ryze', 'Senna', 'Sona', 'Ornn', 'KSante', 'Sion',
  'Gwen', 'Jax', 'Fiora', 'Camille', 'Kindred', 'Karthus', 'MasterYi', 'Belveth',
  'Lillia', 'Hwei', 'Cassiopeia', 'Mundo', 'DrMundo', 'Chogath', 'Gangplank',
]);

const LONG_RANGE_POKE_CHAMPIONS = new Set([
  'Jayce', 'Varus', 'Ezreal', 'Xerath', 'Hwei', 'Lux', 'Ziggs', 'Caitlyn',
  'Jhin', 'Velkoz', 'Zoe', 'Nidalee', 'Corki', 'Karma', 'Ashe', 'Seraphine',
  'Viktor', 'Azir', 'Orianna', 'Syndra', 'Taliyah', 'Senna', 'Mel', 'Smolder',
]);

export type DamageProfileType = 'AD' | 'AP' | 'MIXED';

export function resolveChampionDamageType(
  championName: string,
  role: Role
): DamageProfileType {
  const key = normalizeChampName(championName);
  if (MIXED_CHAMPIONS.has(key)) return 'MIXED';
  if (AP_CHAMPIONS.has(key)) return 'AP';
  if (role === 'MID') return 'AP';
  return 'AD';
}

export interface CompXRaySideMetrics {
  adShare: number; // 0..100
  apShare: number; // 0..100
  damageWarning: string | null;
  axes: {
    lanePrio: number;
    frontline: number;
    engage: number;
    teamfightDps: number;
    rangePoke: number;
    scaling: number;
  };
  powerCurve: {
    early: number; // 0..100 (0~14m)
    mid: number; // 0..100 (14~25m)
    late: number; // 0..100 (25m+)
  };
  goldenWindowLabel: string;
  executionDifficulty: 'low' | 'medium' | 'high';
  executionDifficultyLabel: string;
  bottlenecks: string[];
  identity: CompIdentityProfile;
}

export interface DraftXRayComparison {
  ally: CompXRaySideMetrics;
  enemy: CompXRaySideMetrics | null;
  clockVerdict: string;
  powerCurveSeries: Array<{
    phase: string;
    window: string;
    ally: number;
    enemy: number | null;
  }>;
  axisComparison: Array<{
    key: keyof CompXRaySideMetrics['axes'];
    label: string;
    ally: number;
    enemy: number | null;
  }>;
}

function clampScore(v: number): number {
  return Math.max(20, Math.min(98, Math.round(v)));
}

function computeSideXRay(
  slots: Array<{ championName: string; role: Role }>
): CompXRaySideMetrics {
  const identity = analyzeTeamCompIdentity(slots);
  const archetypes = slots.map((s) => ({
    ...s,
    key: normalizeChampName(s.championName),
    arch: resolveChampionArchetype(s.championName, s.role),
    dmg: resolveChampionDamageType(s.championName, s.role),
  }));

  // Damage share (weight carries more than support)
  let adWeight = 0;
  let apWeight = 0;
  archetypes.forEach((item) => {
    const roleWeight =
      item.role === 'ADC' || item.role === 'MID'
        ? 1.4
        : item.role === 'TOP' || item.role === 'JUG'
          ? 1.0
          : item.arch.id === 'sup_mage'
            ? 0.9
            : 0.35;
    if (item.dmg === 'AD') adWeight += roleWeight;
    else if (item.dmg === 'AP') apWeight += roleWeight;
    else {
      adWeight += roleWeight * 0.5;
      apWeight += roleWeight * 0.5;
    }
  });
  const totalWeight = Math.max(0.1, adWeight + apWeight);
  const adShare = Math.round((adWeight / totalWeight) * 100);
  const apShare = 100 - adShare;

  let damageWarning: string | null = null;
  if (adShare >= 78) {
    damageWarning = `AD 비중 ${adShare}% 편중 · 상대 탱커 방어력 아이템 효율 급증 주의`;
  } else if (apShare >= 78) {
    damageWarning = `AP 비중 ${apShare}% 편중 · 상대 마법 저항력(헤르메스/대자연) 대응 주의`;
  }

  const earlyHits = archetypes.filter(
    (a) =>
      EARLY_SPIKE_CHAMPIONS.has(a.key) ||
      ['adc_lane', 'sup_mage', 'jug_bruiser'].includes(a.arch.id)
  ).length;
  const lateHits = archetypes.filter(
    (a) =>
      LATE_SCALING_CHAMPIONS.has(a.key) ||
      ['adc_hyper', 'top_tank', 'sup_enchanter'].includes(a.arch.id)
  ).length;
  const rangeHits = archetypes.filter(
    (a) =>
      LONG_RANGE_POKE_CHAMPIONS.has(a.key) ||
      ['sup_mage', 'mid_mage', 'top_ranged', 'adc_utility'].includes(a.arch.id)
  ).length;
  const hardEngageHits = archetypes.filter((a) =>
    ['top_tank', 'jug_tank', 'sup_tank', 'sup_catcher'].includes(a.arch.id)
  ).length;
  const enchanterHits = archetypes.filter((a) => a.arch.id === 'sup_enchanter').length;
  const assassinSplitHits = archetypes.filter((a) =>
    ['mid_assassin', 'top_split', 'jug_carry'].includes(a.arch.id)
  ).length;

  const lanePrio = clampScore(42 + earlyHits * 11 + rangeHits * 4);
  const frontline = clampScore(26 + identity.frontlineCount * 22 + (hardEngageHits >= 2 ? 6 : 0));
  const engage = clampScore(28 + identity.engageCount * 16 + hardEngageHits * 8);
  const teamfightDps = clampScore(44 + identity.scalingCarryCount * 14 + enchanterHits * 10);
  const rangePoke = clampScore(30 + rangeHits * 14);
  const scaling = clampScore(36 + lateHits * 13 + identity.scalingCarryCount * 6 - earlyHits * 2);

  const earlyPower = clampScore(44 + earlyHits * 11 - lateHits * 3);
  const midPower = clampScore(50 + identity.engageCount * 7 + earlyHits * 4 + lateHits * 3);
  const latePower = clampScore(38 + lateHits * 13 + identity.scalingCarryCount * 7 - earlyHits * 3);

  let goldenWindowLabel = '전 구간 밸런스형';
  if (earlyPower - latePower >= 14) {
    goldenWindowLabel = '초반 급한 조합 (0~20분 스노우볼 필수)';
  } else if (latePower - earlyPower >= 14) {
    goldenWindowLabel = '후반 밸류 조합 (25분 이후 기대값 우세)';
  } else if (midPower >= earlyPower && midPower >= latePower) {
    goldenWindowLabel = '중반 1~2코어 오브젝트 한타 승부';
  }

  // Execution difficulty
  let difficultyScore = 0;
  if (identity.frontlineCount <= 1) difficultyScore += 2;
  if (hardEngageHits === 0) difficultyScore += 2;
  if (assassinSplitHits >= 2) difficultyScore += 1;
  if (earlyPower - latePower >= 16) difficultyScore += 1;
  if (adShare >= 78 || apShare >= 78) difficultyScore += 1;

  const executionDifficulty: 'low' | 'medium' | 'high' =
    difficultyScore >= 4 ? 'high' : difficultyScore >= 2 ? 'medium' : 'low';
  const executionDifficultyLabel =
    executionDifficulty === 'high'
      ? '높음 (한 번 실수 시 복구 까다로움)'
      : executionDifficulty === 'medium'
        ? '보통 (조건부 구도 설계 필요)'
        : '낮음 (직관적이고 안정적인 한타 구도)';

  const bottlenecks: string[] = [];
  if (identity.frontlineCount <= 1) {
    bottlenecks.push('앞라인 얇음 (탱커·브루저 1명 이하 — 시야 선점 및 받아치기 필수)');
  }
  if (hardEngageHits === 0) {
    bottlenecks.push('확정 선이니시 부족 (상대 실수 유도 또는 사이드 압박으로 각 창출 필요)');
  }
  if (damageWarning) {
    bottlenecks.push(damageWarning);
  }
  if (rangePoke <= 46 && engage <= 56) {
    bottlenecks.push('사거리·진입 수단 동시 열세 (오브젝트 선합류 없이는 대치전 불리)');
  }

  return {
    adShare,
    apShare,
    damageWarning,
    axes: {
      lanePrio,
      frontline,
      engage,
      teamfightDps,
      rangePoke,
      scaling,
    },
    powerCurve: {
      early: earlyPower,
      mid: midPower,
      late: latePower,
    },
    goldenWindowLabel,
    executionDifficulty,
    executionDifficultyLabel,
    bottlenecks,
    identity,
  };
}

export function analyzeDraftXRay(
  allySlots: Array<{ championName: string; role: Role }>,
  enemySlots?: Array<{ championName: string; role: Role }>
): DraftXRayComparison {
  const ally = computeSideXRay(allySlots);
  const enemy =
    enemySlots && enemySlots.length > 0 ? computeSideXRay(enemySlots) : null;

  let clockVerdict = ally.goldenWindowLabel;
  if (enemy) {
    const earlyDiff = ally.powerCurve.early - enemy.powerCurve.early;
    const lateDiff = ally.powerCurve.late - enemy.powerCurve.late;
    if (earlyDiff >= 8 && lateDiff <= -8) {
      clockVerdict = '우리가 급한 팀 · 15~22분 전 오브젝트·골드 격차를 반드시 벌려야 합니다.';
    } else if (lateDiff >= 8 && earlyDiff <= -8) {
      clockVerdict = '시간은 우리 편 · 초반 무리한 교전을 피하고 25분 이후 한타로 끌고 가야 유리합니다.';
    } else if (ally.powerCurve.mid - enemy.powerCurve.mid >= 8) {
      clockVerdict = '중반 1~2코어 타이밍(14~24분) 오브젝트 한타가 최대 승부처입니다.';
    } else if (lateDiff >= 6) {
      clockVerdict = '초반 반반만 가도 후반 밸류에서 앞서는 구도입니다.';
    } else if (earlyDiff >= 6) {
      clockVerdict = '초반 라인 주도권과 정글 템포로 먼저 스노우볼을 굴리는 쪽이 유리합니다.';
    } else {
      clockVerdict = '초·중·후반 밸류가 팽팽한 정면 승부 · 오브젝트 선합류와 시야 싸움이 핵심입니다.';
    }
  }

  const powerCurveSeries = [
    {
      phase: '초반',
      window: '0~14분',
      ally: ally.powerCurve.early,
      enemy: enemy ? enemy.powerCurve.early : null,
    },
    {
      phase: '중반',
      window: '14~25분',
      ally: ally.powerCurve.mid,
      enemy: enemy ? enemy.powerCurve.mid : null,
    },
    {
      phase: '후반',
      window: '25분+',
      ally: ally.powerCurve.late,
      enemy: enemy ? enemy.powerCurve.late : null,
    },
  ];

  const axisMeta: Array<{ key: keyof CompXRaySideMetrics['axes']; label: string }> = [
    { key: 'lanePrio', label: '초반 주도권' },
    { key: 'frontline', label: '앞라인·탱킹' },
    { key: 'engage', label: '선 이니시' },
    { key: 'teamfightDps', label: '한타 화력' },
    { key: 'rangePoke', label: '사거리·포킹' },
    { key: 'scaling', label: '후반 밸류' },
  ];

  const axisComparison = axisMeta.map((m) => ({
    key: m.key,
    label: m.label,
    ally: ally.axes[m.key],
    enemy: enemy ? enemy.axes[m.key] : null,
  }));

  return {
    ally,
    enemy,
    clockVerdict,
    powerCurveSeries,
    axisComparison,
  };
}

