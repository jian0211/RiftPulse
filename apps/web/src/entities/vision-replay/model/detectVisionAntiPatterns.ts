import type {
  VisionDeathEvent,
  VisionObjectiveEvent,
  VisionSide,
  VisionWardRecord,
} from './visionCoreTypes.ts';
import type { VisionAntiPatternSummary } from './visionDatasetTypes.ts';
import { formatClock } from './visionPrimitives.ts';
import { distance2D, isBeyondMidlineForSide, isInRiverCorridor } from './visionZones.ts';

function flagLateAftermathWards(
  coreWards: VisionWardRecord[],
  allyPostShiftDeaths: VisionDeathEvent[],
  objectives: VisionObjectiveEvent[],
  phaseShiftSec: number
): void {
  for (const w of coreWards) {
    if (!w.isAlly || w.placedSec < phaseShiftSec) continue;
    const recentLostFight = allyPostShiftDeaths.find(
      (d) =>
        w.placedSec >= d.timestampSec + 10 &&
        w.placedSec <= d.timestampSec + 45 &&
        distance2D({ x: w.x, y: w.y }, { x: d.x, y: d.y }) <= 2400
    );
    const upcomingObjSoon = objectives.some(
      (o) => o.timestampSec > w.placedSec && o.timestampSec - w.placedSec <= 65
    );
    if (recentLostFight && !upcomingObjSoon && !w.antiPatterns.includes('late_aftermath')) {
      w.antiPatterns.push('late_aftermath');
    }
  }
}

function collectSoloNoTurnOccurrences(
  coreWards: VisionWardRecord[],
  allyPostShiftDeaths: VisionDeathEvent[],
  perspectiveSide: VisionSide
): VisionAntiPatternSummary['occurrences'] {
  const occurrences: VisionAntiPatternSummary['occurrences'] = [];
  for (const d of allyPostShiftDeaths) {
    const placedWardRightBefore = coreWards.find(
      (w) =>
        w.isAlly &&
        w.creatorId === d.victimId &&
        w.placedSec <= d.timestampSec &&
        d.timestampSec - w.placedSec <= 25 &&
        (isInRiverCorridor({ x: w.x, y: w.y }) ||
          isBeyondMidlineForSide({ x: w.x, y: w.y }, perspectiveSide))
    );
    const isIsolatedSupportInRiver =
      d.victimRole === 'SUP' &&
      isInRiverCorridor({ x: d.x, y: d.y }) &&
      (d.rewind.nearestAllyDistance ?? 9999) >= 2200;

    if (!placedWardRightBefore && !isIsolatedSupportInRiver) continue;

    if (placedWardRightBefore && !placedWardRightBefore.antiPatterns.includes('solo_no_turn')) {
      placedWardRightBefore.antiPatterns.push('solo_no_turn');
    }
    occurrences.push({
      id: `ap-solo-${d.id}`,
      timestampSec: d.timestampSec,
      actorLabel: d.victimLabel,
      detail: `${formatClock(d.timestampSec)} ${d.victimLabel} — 미드 선푸시(턴) 없이 강가에 단독 진입하다 처치됨 (최단 아군 거리 ${d.rewind.nearestAllyDistance?.toLocaleString() ?? '-'})`,
      relatedDeathId: d.id,
    });
  }
  return occurrences;
}

export function detectVisionAntiPatterns(params: {
  coreWards: VisionWardRecord[];
  allyPostShiftDeaths: VisionDeathEvent[];
  objectives: VisionObjectiveEvent[];
  phaseShiftSec: number;
  perspectiveSide: VisionSide;
}): {
  antiPatterns: VisionAntiPatternSummary[];
  lateAftermathWards: VisionWardRecord[];
  pitInsideWardsAll: VisionWardRecord[];
  soloNoTurnOccurrences: VisionAntiPatternSummary['occurrences'];
} {
  const { coreWards, allyPostShiftDeaths, objectives, phaseShiftSec, perspectiveSide } = params;

  flagLateAftermathWards(coreWards, allyPostShiftDeaths, objectives, phaseShiftSec);
  const soloNoTurnOccurrences = collectSoloNoTurnOccurrences(
    coreWards,
    allyPostShiftDeaths,
    perspectiveSide
  );

  const lateAftermathWards = coreWards.filter((w) => w.antiPatterns.includes('late_aftermath'));
  const pitInsideWardsAll = coreWards.filter((w) => w.antiPatterns.includes('pit_inside'));

  const antiPatterns: VisionAntiPatternSummary[] = [
    {
      id: 'late_aftermath',
      title: '뒷북 와딩',
      subtitle: '교전이 끝나거나 웨이브가 밀려오는 뒤늦은 자리에 습관적으로 박은 와드',
      count: lateAftermathWards.length,
      occurrences: lateAftermathWards.map((w) => ({
        id: `ap-late-${w.id}`,
        timestampSec: w.placedSec,
        actorLabel: w.actorLabel,
        detail: `${formatClock(w.placedSec)} ${w.actorLabel} — 교전 종료 직후 ${w.zoneLabel}에 사후 와드(${w.wardLabel}) 설치`,
      })),
    },
    {
      id: 'solo_no_turn',
      title: '턴 없는 단독 작업',
      subtitle: '미드 라인 주도권 없이 서포터·단독 인원이 강가에 들어가다 잘린 패턴',
      count: soloNoTurnOccurrences.length,
      occurrences: soloNoTurnOccurrences,
    },
    {
      id: 'pit_inside',
      title: '둥지 안쪽 와딩',
      subtitle: '오브젝트 1분 전 예고편 골목 대신 둥지 코앞에만 박아 기습을 허용한 패턴',
      count: pitInsideWardsAll.length,
      occurrences: pitInsideWardsAll.map((w) => ({
        id: `ap-pit-${w.id}`,
        timestampSec: w.placedSec,
        actorLabel: w.actorLabel,
        detail: `${formatClock(w.placedSec)} ${w.actorLabel} — 골목길 예고편 시야 0개 상태에서 ${w.zoneLabel}에 ${w.wardLabel} 설치`,
      })),
    },
  ];

  return { antiPatterns, lateAftermathWards, pitInsideWardsAll, soloNoTurnOccurrences };
}
