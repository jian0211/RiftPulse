import type { ObjectiveVisionWindow, RegionCode, Role } from '../../../src/types/analytics.ts';

export const REGION_HOSTS: Record<RegionCode, string> = {
  kr: 'asia.api.riotgames.com',
  na: 'americas.api.riotgames.com',
  eu: 'europe.api.riotgames.com',
  sea: 'sea.api.riotgames.com',
};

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
  3078: '삼위일체',
  3071: '칠흑의 양날 도끼',
  3153: '몰락한 왕의 검',
  6631: '발걸음 분쇄기',
  6610: '갈라진 하늘',
  3074: '굶주린 히드라',
  3748: '거대한 히드라',
  3031: '무한의 대검',
  6672: '크라켄 학살자',
  3094: '고속 연사포',
  3036: '도미닉 경의 인사',
  6676: '징수의 총',
  3124: '구인수의 격노검',
  6655: '루덴의 동반자',
  6653: '리안드리의 고통',
  3157: '존야의 모래시계',
  3115: '내셔의 이빨',
  4645: '그림자불꽃',
  3089: '라바돈의 죽음모자',
  3118: '악의',
  3068: '태양불꽃 방패',
  6662: '얼어붙은 건틀릿',
  3084: '강철심장',
  3190: '강철의 솔라리 펜던트',
  3107: '구원',
  3222: '미카엘의 축복',
  3504: '불타는 향로',
  6617: '월석 재생기',
  3142: '요우무의 유령검',
  6692: '월식',
  6697: '오만',
};

export const NON_CORE_ITEMS = new Set<number>([
  1001, 3006, 3009, 3020, 3047, 3111, 3117, 3158, 3340, 3363, 3364, 2055, 2003,
  2031, 1054, 1055, 1056, 1082, 1083, 3865, 3866, 3867, 3869, 3870, 3871, 3876,
  3877, 1101, 1102, 1103,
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
