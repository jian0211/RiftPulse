import type { RichStoryBeat } from './storyBeatTypes.ts';
import type {
  VisionAntiPatternId,
  VisionDeathEvent,
  VisionIntentId,
  VisionObjectiveEvent,
} from './visionCoreTypes.ts';
import { formatClock } from './visionPrimitives.ts';
import { distance2D, isInRiverCorridor, PIT_CENTERS, VISION_INTENT_GUIDES } from './visionZones.ts';

const ANTI_PATTERN_LABELS: Record<VisionAntiPatternId, string> = {
  late_aftermath: '뒷북 와딩',
  solo_no_turn: '턴 없는 단독 작업',
  pit_inside: '둥지 안쪽 와딩',
};

export function getAntiPatternKoreanLabel(id: VisionAntiPatternId): string {
  return ANTI_PATTERN_LABELS[id];
}

export function getIntentKoreanLabel(intent: VisionIntentId | null): string {
  if (!intent) return '초반 점 시야 (라인전)';
  const found = VISION_INTENT_GUIDES.find((g) => g.id === intent);
  return found ? found.title : intent;
}

function isNearMajorPit(x: number, y: number, radius = 3200): boolean {
  const distBaron = distance2D({ x, y }, PIT_CENTERS.BARON_NASHOR);
  const distDragon = distance2D({ x, y }, PIT_CENTERS.DRAGON);
  return distBaron <= radius || distDragon <= radius;
}

export function resolveRecommendedIntentForBeat(
  beat: RichStoryBeat,
  afterPhaseShift: boolean,
  linkedObjective: VisionObjectiveEvent | null,
  linkedDeath: VisionDeathEvent | null
): { intent: VisionIntentId | null; reason: string } {
  if (!afterPhaseShift) {
    return {
      intent: null,
      reason: '15분 전환점 이전은 갱킹 방어용 점 시야 단계로, 3대 의도 구역을 숨깁니다.',
    };
  }

  if (beat.kind === 'objective' || linkedObjective) {
    if (linkedObjective?.hasPreviewCoverage && linkedObjective.darknessActionsInSetup === 0) {
      return {
        intent: 'darkness',
        reason:
          '예고편 시야는 확보되었으나 강가·부쉬 적 시야 지우기(어둠 시야)가 보강 포인트입니다.',
      };
    }
    return {
      intent: 'preview',
      reason: '오브젝트 60~45초 전 상대 접근 골목길에 미리 깔아두는 예고편 시야가 핵심입니다.',
    };
  }

  if (linkedDeath?.nearObjectiveType || isNearMajorPit(beat.x, beat.y, 2600)) {
    if (isInRiverCorridor({ x: beat.x, y: beat.y })) {
      return {
        intent: 'darkness',
        reason: '오브젝트 인근 강가 교전으로, 적 시야 제거와 매복 통제(어둠 시야)가 핵심입니다.',
      };
    }
    return {
      intent: 'preview',
      reason: '오브젝트 진입 동선 사고로, 상대 진입 골목길 CCTV(예고편 시야)가 필요합니다.',
    };
  }

  return {
    intent: 'border',
    reason:
      '사이드·정글 운영 중 고립 사고를 막기 위한 미드 강가·정글 입구 국경선 시야가 핵심입니다.',
  };
}

export interface ChapterVerdictResult {
  verdictStatus: 'good' | 'warn' | 'bad' | 'early';
  verdictHeadline: string;
  verdictDetail: string;
}

function evaluateBorderVerdict(
  borderWards: number,
  antiPatternsInWindow: VisionAntiPatternId[],
  rewindSec: number,
  linkedDeath: VisionDeathEvent | null
): ChapterVerdictResult {
  if (borderWards === 0 || antiPatternsInWindow.includes('solo_no_turn')) {
    return {
      verdictStatus: 'bad',
      verdictHeadline: '국경선 시야 0개 · 시야 허가증 없이 전진',
      verdictDetail:
        linkedDeath?.rewind.coachingDiagnosis ||
        `사건 30초 전(${formatClock(rewindSec)}) 국경선 구역 아군 와드가 0개였습니다. 미드 웨이브 선푸시 후 강가·정글 입구 경계선 시야를 먼저 확보해야 했습니다.`,
    };
  }
  return {
    verdictStatus: 'good',
    verdictHeadline: `국경선 시야 ${borderWards}개 유지 중`,
    verdictDetail: `T-30s(${formatClock(rewindSec)}) 시점 국경선 와드 ${borderWards}개가 작동 중이었습니다. 시야 자체보다 교전 합류 거리와 포지션 각도가 핵심 변수였습니다.`,
  };
}

function evaluatePreviewVerdict(
  previewWards: number,
  hasRecommendedVision: boolean,
  antiPatternsInWindow: VisionAntiPatternId[],
  rewindSec: number,
  linkedObjective: VisionObjectiveEvent | null
): ChapterVerdictResult {
  const hasPitInside = antiPatternsInWindow.includes('pit_inside');
  if (hasPitInside || !hasRecommendedVision) {
    return {
      verdictStatus: 'bad',
      verdictHeadline: hasPitInside
        ? '예고편 시야 누락 · 둥지 안쪽 와딩 탐지'
        : '오브젝트 예고편 시야 부재',
      verdictDetail:
        linkedObjective?.coachingNote ||
        `사건 30초 전(${formatClock(rewindSec)}) 상대 진입 골목길(예고편 구역) 와드가 ${previewWards}개였습니다. 둥지 코앞이 아닌 45~60초 전 길목 CCTV가 필요했습니다.`,
    };
  }
  return {
    verdictStatus: 'good',
    verdictHeadline: `예고편 시야 선점 (${Math.max(previewWards, linkedObjective?.previewWardsInSetup ?? 0)}개)`,
    verdictDetail:
      linkedObjective?.coachingNote ||
      `T-30s(${formatClock(rewindSec)}) 시점에 상대 진입로 예고편 와드가 미리 깔려 있어 한타 구도를 먼저 읽을 수 있었습니다.`,
  };
}

export function evaluateChapterVerdict(params: {
  afterPhaseShift: boolean;
  phaseShiftSec: number;
  rewindSec: number;
  recommendedIntent: VisionIntentId | null;
  allyAtT30Count: number;
  enemyAtT30Count: number;
  borderWards: number;
  previewWards: number;
  darknessActions: number;
  hasRecommendedVision: boolean;
  antiPatternsInWindow: VisionAntiPatternId[];
  linkedDeath: VisionDeathEvent | null;
  linkedObjective: VisionObjectiveEvent | null;
}): ChapterVerdictResult {
  if (!params.afterPhaseShift) {
    return {
      verdictStatus: 'early',
      verdictHeadline: `전환점(${formatClock(params.phaseShiftSec)}) 이전 · 초반 점 시야 단계`,
      verdictDetail: `T-30s(${formatClock(params.rewindSec)}) 시점 아군 활성 와드 ${params.allyAtT30Count}개 vs 상대 ${params.enemyAtT30Count}개. 15분 전환점 전에는 라인전 갱킹 방어와 첫 오브젝트 합류 타이밍에 집중합니다.`,
    };
  }

  if (params.recommendedIntent === 'border') {
    return evaluateBorderVerdict(
      params.borderWards,
      params.antiPatternsInWindow,
      params.rewindSec,
      params.linkedDeath
    );
  }

  if (params.recommendedIntent === 'preview') {
    return evaluatePreviewVerdict(
      params.previewWards,
      params.hasRecommendedVision,
      params.antiPatternsInWindow,
      params.rewindSec,
      params.linkedObjective
    );
  }

  if (params.darknessActions === 0) {
    return {
      verdictStatus: 'warn',
      verdictHeadline: '어둠 시야 작업 부족 · 상대 시야 제거 미흡',
      verdictDetail:
        '직전 60초 강가·부쉬 구역의 적 와드 제거 및 제어 와드 점유가 0회였습니다. 렌즈와 제어 와드로 상대의 페이스체크를 유도하는 어둠 시야가 부족했습니다.',
    };
  }
  return {
    verdictStatus: 'good',
    verdictHeadline: `어둠 시야 확보 (${params.darknessActions}회 지우기/제어)`,
    verdictDetail: `직전 60초 강가·부쉬 시야 지우기/제어 와드 ${params.darknessActions}회로 상대의 진입 시야를 잘 차단했습니다.`,
  };
}
