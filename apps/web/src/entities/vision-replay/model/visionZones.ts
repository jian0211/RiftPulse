import type { Point2D, VisionIntentId, VisionSide, VisionZonePolygon } from './visionCoreTypes.ts';

const RIFT_MIN_X = -120;
const RIFT_MAX_X = 14870;
const RIFT_MIN_Y = -120;
const RIFT_MAX_Y = 14980;

export const PIT_CENTERS = {
  BARON_NASHOR: { x: 5007, y: 10471, label: '바론 둥지' },
  RIFT_HERALD: { x: 4980, y: 10420, label: '협곡의 전령 둥지' },
  VOID_GRUB: { x: 4950, y: 10350, label: '공허 유충 둥지' },
  DRAGON: { x: 9866, y: 4414, label: '드래곤 둥지' },
} as const;

const PIT_INSIDE_RADIUS = 1280;

export function mirrorCoordForSide(pt: Point2D, side: VisionSide): Point2D {
  if (side === 'BLUE') return pt;
  return {
    x: Math.round(RIFT_MAX_X + RIFT_MIN_X - pt.x),
    y: Math.round(RIFT_MAX_Y + RIFT_MIN_Y - pt.y),
  };
}

function mirrorPolygonForSide(points: Point2D[], side: VisionSide): Point2D[] {
  if (side === 'BLUE') return points;
  return points.map((pt) => mirrorCoordForSide(pt, side));
}

export function projectToSvg1000(x: number, y: number): { sx: number; sy: number } {
  const nx = Math.max(0, Math.min(1, (x - RIFT_MIN_X) / (RIFT_MAX_X - RIFT_MIN_X)));
  const ny = Math.max(0, Math.min(1, (y - RIFT_MIN_Y) / (RIFT_MAX_Y - RIFT_MIN_Y)));
  return {
    sx: nx * 1000,
    sy: (1 - ny) * 1000,
  };
}

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Standard ray-casting Point-in-Polygon test in 15000x15000 Rift world space */
export function pointInPolygon(pt: Point2D, polygon: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i];
    const pj = polygon[j];
    if (!pi || !pj) continue;

    const intersect =
      pi.y > pt.y !== pj.y > pt.y &&
      pt.x < ((pj.x - pi.x) * (pt.y - pi.y)) / (pj.y - pi.y + 1e-9) + pi.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Canonical Target Zone Polygons defined from BLUE side perspective (attacking Top-Right).
 * When perspectiveSide === 'RED', getIntentZonesForSide() mirrors all polygons symmetrically.
 */
const BLUE_INTENT_ZONES: VisionZonePolygon[] = [
  // ① Border Vision (국경선 시야) — Mid river flanks & enemy jungle entrances
  {
    id: 'border-top-mid',
    intent: 'border',
    label: '국경선 · 상단 미드 강가·칼날부리 입구',
    shortLabel: '상단 국경선',
    description: '미드 선푸시 후 탑 사이드 압박을 보호하는 상단 경계선 와드 구역',
    points: [
      { x: 5450, y: 8550 },
      { x: 6750, y: 10050 },
      { x: 8350, y: 9700 },
      { x: 7550, y: 8050 },
      { x: 6250, y: 7600 },
    ],
  },
  {
    id: 'border-bot-mid',
    intent: 'border',
    label: '국경선 · 하단 미드 강가·적 블루 입구',
    shortLabel: '하단 국경선',
    description: '미드 선푸시 후 바텀 사이드 압박을 보호하는 하단 경계선 와드 구역',
    points: [
      { x: 7600, y: 6350 },
      { x: 8450, y: 7350 },
      { x: 10200, y: 7900 },
      { x: 10550, y: 6150 },
      { x: 8900, y: 5250 },
    ],
  },

  // ② Darkness / Trap Vision (어둠 시야) — River pixel bushes & raptor back wall
  {
    id: 'darkness-baron-river',
    intent: 'darkness',
    label: '어둠 · 상단 픽셀 부쉬·바론 진입로',
    shortLabel: '바론 함정',
    description: '상대 시야를 렌즈·제어 와드로 지워 페이스체크를 유도하는 상단 강가 함정',
    points: [
      { x: 4650, y: 8800 },
      { x: 5650, y: 10150 },
      { x: 6850, y: 9550 },
      { x: 6150, y: 8250 },
    ],
  },
  {
    id: 'darkness-raptor-back',
    intent: 'darkness',
    label: '어둠 · 상대 칼날부리 뒤편·미드 우측 벽',
    shortLabel: '칼날부리 함정',
    description: '미드 로테이션 동선의 적 시야를 지우고 선제 기습 각을 만드는 구역',
    points: [
      { x: 7650, y: 9150 },
      { x: 8750, y: 10450 },
      { x: 9650, y: 9450 },
      { x: 8650, y: 8300 },
    ],
  },
  {
    id: 'darkness-dragon-river',
    intent: 'darkness',
    label: '어둠 · 하단 픽셀 부쉬·드래곤 진입로',
    shortLabel: '드래곤 함정',
    description: '드래곤 앞 강가 부쉬의 적 와드를 지워 상대 합류를 지연시키는 구역',
    points: [
      { x: 8150, y: 5250 },
      { x: 9250, y: 6250 },
      { x: 10450, y: 5500 },
      { x: 9550, y: 4550 },
    ],
  },

  // ③ Preview Vision (예고편 시야) — Deep enemy jungle choke points 60~45s before objective
  {
    id: 'preview-baron-choke',
    intent: 'preview',
    label: '예고편 · 바론 상대 정글 골목길 (레드·작골 진입)',
    shortLabel: '바론 예고편 CCTV',
    description: '바론 60~45초 전 상대가 걸어 나오는 정글 골목길을 미리 비추는 선제 시야',
    points: [
      { x: 6250, y: 10600 },
      { x: 7550, y: 12150 },
      { x: 9450, y: 11700 },
      { x: 9150, y: 10150 },
      { x: 7250, y: 9850 },
    ],
  },
  {
    id: 'preview-dragon-choke',
    intent: 'preview',
    label: '예고편 · 드래곤 상대 정글 골목길 (블루·삼거리 진입)',
    shortLabel: '드래곤 예고편 CCTV',
    description: '드래곤 60~45초 전 상대 본대 진입 경로를 미리 포착하는 골목길 CCTV',
    points: [
      { x: 10150, y: 6950 },
      { x: 11750, y: 8250 },
      { x: 12850, y: 6750 },
      { x: 12150, y: 5150 },
      { x: 10650, y: 5550 },
    ],
  },
];

export function getIntentZonesForSide(side: VisionSide): VisionZonePolygon[] {
  return BLUE_INTENT_ZONES.map((zone) => ({
    ...zone,
    points: mirrorPolygonForSide(zone.points, side),
  }));
}

export function isInsidePit(
  pt: Point2D,
  target: 'BARON_NASHOR' | 'DRAGON' | 'ANY' = 'ANY'
): boolean {
  const nearBaron = distance2D(pt, PIT_CENTERS.BARON_NASHOR) <= PIT_INSIDE_RADIUS;
  const nearDragon = distance2D(pt, PIT_CENTERS.DRAGON) <= PIT_INSIDE_RADIUS;
  if (target === 'BARON_NASHOR') return nearBaron;
  if (target === 'DRAGON') return nearDragon;
  return nearBaron || nearDragon;
}

export function isInRiverCorridor(pt: Point2D): boolean {
  // Summoner's Rift river lies near x + y ≈ 14800 with width ~2400
  const diagDist = Math.abs(pt.x + pt.y - 14850);
  return diagDist <= 2200 && pt.x >= 2400 && pt.x <= 12600 && pt.y >= 2400 && pt.y <= 12600;
}

export function isBeyondMidlineForSide(pt: Point2D, side: VisionSide): boolean {
  // Midline runs along x + y = 14850; Blue pushes toward x + y > 15200, Red toward x + y < 14500
  return side === 'BLUE' ? pt.x + pt.y > 15100 : pt.x + pt.y < 14600;
}

export function isInSideLane(pt: Point2D): boolean {
  const topLane = pt.x <= 4200 || pt.y >= 11200;
  const botLane = pt.x >= 10800 || pt.y <= 3800;
  return topLane || botLane;
}

function classifyLaneOrJungleName(pt: Point2D, side: VisionSide): string {
  if (isInRiverCorridor(pt)) {
    return pt.y > 7500 ? '상단 강가' : '하단 강가';
  }
  if (pt.x < 3500 && pt.y > 10500) return '탑 사이드 라인';
  if (pt.x > 10500 && pt.y < 4200) return '바텀 사이드 라인';
  if (Math.abs(pt.x - pt.y) < 1600 && pt.x > 4600 && pt.x < 10400) return '미드 중앙';
  if (pt.x + pt.y > 14850) {
    return side === 'BLUE' ? '상대 정글 영역' : '아군 정글 영역';
  }
  return side === 'BLUE' ? '아군 정글 영역' : '상대 정글 영역';
}

export function classifyZoneName(pt: Point2D, side: VisionSide): string {
  if (distance2D(pt, PIT_CENTERS.BARON_NASHOR) <= 1350) return '바론 둥지 안쪽';
  if (distance2D(pt, PIT_CENTERS.DRAGON) <= 1350) return '드래곤 둥지 안쪽';

  const zones = getIntentZonesForSide(side);
  for (const z of zones) {
    if (pointInPolygon(pt, z.points)) return z.shortLabel;
  }

  return classifyLaneOrJungleName(pt, side);
}

export interface VisionIntentGuideMeta {
  id: VisionIntentId;
  number: string;
  title: string;
  english: string;
  tagline: string;
  definition: string;
  timing: string;
  consequenceIfMissing: string;
  accentHex: string;
  fillRgba: string;
  strokeHex: string;
}

export const VISION_INTENT_GUIDES: VisionIntentGuideMeta[] = [
  {
    id: 'border',
    number: '01',
    title: '국경선 시야',
    english: 'Border Vision',
    tagline: '사이드 라이너의 안전 보장',
    definition:
      '미드 웨이브를 먼저 민 뒤, 미드 양쪽 강가 부쉬와 상대 정글 입구에 경계선을 그어 아군이 맵의 절반 이상을 안전하게 밟도록 여는 시야입니다.',
    timing: '15분 전환점 이후 미드 선푸시 직후 · 사이드 2차 압박 전',
    consequenceIfMissing:
      '원딜·탑이 강을 넘어 사이드를 밀다 상대 로테이션을 0초 전에 발견하고 연속 솔로 데스로 초반 리드를 반납합니다.',
    accentHex: '#84CC16',
    fillRgba: 'rgba(132, 204, 22, 0.19)',
    strokeHex: '#A3E635',
  },
  {
    id: 'darkness',
    number: '02',
    title: '어둠 시야',
    english: 'Darkness / Trap Vision',
    tagline: '상대의 발걸음 강제 (Face-check 유도)',
    definition:
      '내 와드를 늘리는 것이 아니라, 오브젝트 쪽 강가 부쉬와 칼날부리 뒤편의 상대 시야를 렌즈와 제어 와드로 지워 상대가 눈을 감고 들어오게 만드는 함정 시야입니다.',
    timing: '오브젝트 T-75초 ~ T-30초 · 상대 합류 직전 부쉬 장악 시',
    consequenceIfMissing:
      '상대가 우리 포지션을 다 보고 편하게 포킹·진입 각을 재기 때문에, 골드가 앞서 있어도 선제 이니시에이팅 주도권을 빼앗깁니다.',
    accentHex: '#C084FC',
    fillRgba: 'rgba(192, 132, 252, 0.20)',
    strokeHex: '#D8B4FE',
  },
  {
    id: 'preview',
    number: '03',
    title: '예고편 시야',
    english: 'Preview Vision',
    tagline: '한타 구도 선제 설계',
    definition:
      '드래곤·바론·유충 스폰 60~45초 전, 둥지 바로 앞이 아니라 상대 진영에서 걸어 나오는 중간 골목길(Choke Point)에 미리 박아두는 CCTV 시야입니다.',
    timing: '오브젝트 스폰 60~45초 전 (T-60s ~ T-45s 셋업 윈도우)',
    consequenceIfMissing:
      '둥지 안쪽에만 와드를 박으면 상대가 이미 진형을 완성하고 덮친 뒤에야 발견해 바론/드래곤 한타에서 대패합니다.',
    accentHex: '#F59E0B',
    fillRgba: 'rgba(245, 158, 11, 0.20)',
    strokeHex: '#FBBF24',
  },
];
