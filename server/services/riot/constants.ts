import type { ObjectiveVisionWindow, RegionCode, Role } from '../../../src/types/analytics.ts';

export const REGION_HOSTS: Record<RegionCode, string> = {
  kr: 'asia.api.riotgames.com',
  na: 'americas.api.riotgames.com',
  eu: 'europe.api.riotgames.com',
  sea: 'sea.api.riotgames.com',
};

export const MIN_FLEX_ROSTER_COUNT = 2;

export const QUEUE_LABELS: Record<number, string> = {
  440: '자유랭크 5:5',
  420: '솔로/듀오 랭크',
  400: '일반 (교차 선택)',
  430: '일반 (빠른 대전)',
  490: '빠른 대전',
  700: '격전 (Clash)',
  0: '사용자 설정 (내전)',
};

export const LEGENDARY_ITEM_NAMES: Record<number, string> = {
  // Fighter / Bruiser / Assassin
  3078: '삼위일체',
  3071: '칠흑의 양날 도끼',
  3153: '몰락한 왕의 검',
  6631: '발걸음 분쇄기',
  6610: '갈라진 하늘',
  3074: '굶주린 히드라',
  3748: '거대한 히드라',
  6698: '불경한 히드라',
  3053: '스테락의 도전',
  3161: '쇼진의 창',
  3181: '선체파괴자',
  3156: '맬모셔스의 아귀',
  6333: '죽음의 무도',
  3026: '수호 천사',
  3142: '요우무의 유령검',
  6692: '월식',
  6697: '오만',
  6701: '기회',
  6699: '벼락폭풍검',
  6696: '원칙의 원형낫',
  6694: '세릴다의 원한',
  6695: '독사의 송곳니',
  3179: '그림자 검',
  3814: '밤의 끝자락',
  6609: '화공 펑크 사슬검',
  3004: '마나무네',
  // Marksman / Crit / On-Hit
  3031: '무한의 대검',
  6672: '크라켄 학살자',
  3032: '윤 탈 야생화살',
  3094: '고속 연사포',
  3046: '유령 무희',
  3085: '루난의 허리케인',
  3036: '도미닉 경의 인사',
  3033: '필멸자의 운명',
  6676: '징수의 총',
  3124: '구인수의 격노검',
  3072: '피바라기',
  3508: '정수 약탈자',
  6673: '불멸의 철갑궁',
  6675: '나보리 명멸검',
  3091: '마법사의 최후',
  3139: '헤르메스의 시미터',
  3302: '경계',
  // Mage / AP
  6655: '루덴의 동반자',
  2503: '어둠불꽃 횃불',
  6653: '리안드리의 고통',
  3157: '존야의 모래시계',
  3115: '내셔의 이빨',
  4645: '그림자불꽃',
  4646: '폭풍 쇄도',
  3089: '라바돈의 죽음모자',
  3118: '악의',
  6657: '영겁의 지팡이',
  3003: '대천사의 지팡이',
  3100: '리치 베인',
  3102: '밴시의 장막',
  3116: '라일라이의 수정홀',
  3135: '공허의 지팡이',
  3137: '무덤꽃',
  3152: '마법공학 로켓 벨트',
  3165: '모렐로노미콘',
  4628: '지평선의 초점',
  4629: '우주의 추진력',
  4633: '균열 생성기',
  3041: '메자이의 영혼약탈자',
  // Tank
  3068: '태양불꽃 방패',
  6664: '공허한 광휘',
  6662: '얼어붙은 건틀릿',
  3084: '강철심장',
  6665: '해신 작쇼',
  2502: '끝없는 절망',
  2504: '케이닉 루컨',
  3075: '가시 갑옷',
  3143: '란두인의 예언',
  3110: '얼어붙은 심장',
  3065: '정령의 형상',
  3742: '망자의 갑옷',
  3083: '워모그의 갑옷',
  3119: '혹한의 손길',
  8020: '심연의 가면',
  // Support
  3190: '강철의 솔라리 펜던트',
  3107: '구원',
  3222: '미카엘의 축복',
  3504: '불타는 향로',
  6617: '월석 재생기',
  6620: '헬리아의 메아리',
  6621: '새벽핵',
  3109: '기사의 맹세',
  3050: '지크의 융합',
  4005: '제국의 명령',
  2065: '슈렐리아의 군가',
};

export const NON_CORE_ITEMS = new Set<number>([
  // Boots, consumables, trinkets, starter & jungle/support quest items
  1001, 3006, 3009, 3020, 3047, 3111, 3117, 3158, 3010, 3013, 3340, 3363, 3364,
  2055, 2003, 2010, 2031, 2033, 1054, 1055, 1056, 1082, 1083, 3865, 3866, 3867,
  3869, 3870, 3871, 3876, 3877, 1101, 1102, 1103,
  // Mid-tier Epic components (must never be misclassified as completed 1st core)
  2020, 2021, 2022, 3024, 3044, 3051, 3066, 3067, 3070, 3076, 3077, 3082, 3086,
  3105, 3108, 3113, 3114, 3123, 3133, 3134, 3140, 3144, 3145, 3147, 3155, 3211,
  3801, 3802, 3803, 3916, 4630, 4632, 4642, 6660, 6670, 6690,
]);

export function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x1 - x2, y1 - y2);
}

export function classifyRiftZone(x: number, y: number, ourTeamId: 100 | 200): string {
  // Baron/Voidgrub pit ~(5007, 10471), Dragon pit ~(9866, 4414)
  if (dist(x, y, 5007, 10471) <= 2300) return '바론 · 유충 둥지';
  if (dist(x, y, 9866, 4414) <= 2300) return '드래곤 둥지';

  // Diagonal mid lane check (|x - y| < 1700 and middle area)
  if (Math.abs(x - y) < 1650 && x > 3200 && x < 11800) {
    return '미드 라인 · 중앙';
  }

  // Top lane perimeter
  if (x < 2600 || y > 12400) {
    return '탑 사이드 라인';
  }
  // Bot lane perimeter
  if (y < 2600 || x > 12400) {
    return '바텀 사이드 라인';
  }

  // River diagonal (x + y ≈ 14800)
  if (Math.abs(x + y - 14800) < 1900) {
    return x < 7400 ? '탑 강가' : '바텀 강가';
  }

  const isBlueHalf = x + y < 14800;
  const isAllySide = (ourTeamId === 100 && isBlueHalf) || (ourTeamId === 200 && !isBlueHalf);
  const isTopHalf = y > x;

  if (isAllySide) {
    return isTopHalf ? '아군 상단 정글' : '아군 하단 정글';
  }
  return isTopHalf ? '상대 상단 정글' : '상대 하단 정글';
}

export function mapRiotPosition(pos?: string): Role | null {
  switch (pos) {
    case 'TOP':
      return 'TOP';
    case 'JUNGLE':
      return 'JUG';
    case 'MIDDLE':
      return 'MID';
    case 'BOTTOM':
      return 'ADC';
    case 'UTILITY':
      return 'SUP';
    default:
      return null;
  }
}

export function inferCompTag(champions: string[]): string {
  const joined = champions.join(',').toLowerCase();
  const engageHits = ['jarvan', 'nautilus', 'rell', 'ornn', 'vi', 'sejuani', 'amumu', 'malphite', 'leona', 'alistar', 'rakan', 'maokai', 'wukong', 'orianna', 'kaisa', 'yone'].filter((c) => joined.includes(c)).length;
  const pokeHits = ['jayce', 'varus', 'ezreal', 'xerath', 'hwei', 'karma', 'nidalee', 'lux', 'corki', 'ziggs', 'caitlyn', 'jhin'].filter((c) => joined.includes(c)).length;
  const splitHits = ['jax', 'fiora', 'camille', 'tryndamere', 'yorick', 'gwen', 'twistedfate', 'trundle', 'aatrox'].filter((c) => joined.includes(c)).length;

  if (engageHits >= 2) return '돌진 · 한타 조합';
  if (pokeHits >= 2) return '포킹 · 라인 주도권 조합';
  if (splitHits >= 2) return '사이드 · 스플릿 조합';
  return '밸런스 · 오브젝트 조합';
}

export function mapObjectiveType(
  monsterType?: string
): ObjectiveVisionWindow['objectiveType'] | null {
  if (!monsterType) return null;
  if (monsterType === 'HORDE' || monsterType === 'VOID_GRUB') return 'VOID_GRUB';
  if (monsterType === 'DRAGON') return 'DRAGON';
  if (monsterType === 'RIFTHERALD' || monsterType === 'RIFT_HERALD') return 'RIFT_HERALD';
  if (monsterType === 'BARON_NASHOR') return 'BARON_NASHOR';
  return null;
}

export function extractMatchNumericId(matchId: string): bigint {
  const parts = matchId.split('_');
  const numPart = parts[parts.length - 1] || '0';
  try {
    return BigInt(numPart);
  } catch {
    return 0n;
  }
}
