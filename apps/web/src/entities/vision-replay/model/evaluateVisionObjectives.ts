import {
  type IntentZoneSets,
  isPointInZones,
  type RawObjectiveRecord,
} from './parseVisionWards.ts';
import type {
  VisionObjectiveEvent,
  VisionWardKillRecord,
  VisionWardRecord,
} from './visionCoreTypes.ts';
import { getObjectiveLabel } from './visionPrimitives.ts';
import { isInsidePit } from './visionZones.ts';

function formatObjectiveVerdictAndNote(params: {
  objLabel: string;
  securedByAlly: boolean;
  previewCount: number;
  pitInsideCount: number;
}): { verdictLabel: string; coachingNote: string } {
  const { objLabel, securedByAlly, previewCount, pitInsideCount } = params;
  if (previewCount > 0) {
    return {
      verdictLabel: securedByAlly
        ? '예고편 시야 선점 → 오브젝트 확보'
        : '예고편 시야 확보 (교전 패배)',
      coachingNote: `${objLabel} T-60초 구간에 상대 정글 골목길 예고편 와드 ${previewCount}개를 미리 배치했습니다.`,
    };
  }
  if (pitInsideCount > 0) {
    return {
      verdictLabel: '둥지 안쪽 와딩 적발 · 예고편 시야 0개',
      coachingNote: `${objLabel} 1분 전 골목길 예고편 시야 없이 둥지 안쪽에만 와드 ${pitInsideCount}개를 박아 상대 본대 진입을 너무 늦게 포착했습니다.`,
    };
  }
  return {
    verdictLabel: '예고편 시야 미확보 상태로 오브젝트 진입',
    coachingNote: `${objLabel} 스폰 60~45초 전 상대 정글 진입로(예고편 구역) 와드가 0개였습니다.`,
  };
}

function evaluateSingleObjective(params: {
  obj: RawObjectiveRecord;
  coreWards: VisionWardRecord[];
  wardKills: VisionWardKillRecord[];
  phaseShiftSec: number;
  zones: IntentZoneSets;
}): VisionObjectiveEvent {
  const { obj, coreWards, wardKills, phaseShiftSec, zones } = params;
  const setupStartSec = Math.max(0, obj.timestampSec - 60);
  const afterPhaseShift = obj.timestampSec >= phaseShiftSec;
  const targetPit: 'BARON_NASHOR' | 'DRAGON' =
    obj.objectiveType === 'DRAGON' ? 'DRAGON' : 'BARON_NASHOR';

  const allyWardsInSetup = coreWards.filter(
    (w) =>
      w.isAlly &&
      ((w.placedSec >= setupStartSec && w.placedSec <= obj.timestampSec) ||
        (w.placedSec < setupStartSec && w.endSec >= setupStartSec + 15))
  );

  const previewWards = allyWardsInSetup.filter((w) =>
    isPointInZones({ x: w.x, y: w.y }, zones.preview)
  );
  const pitInsideWards = allyWardsInSetup.filter(
    (w) =>
      w.placedSec >= setupStartSec &&
      w.placedSec <= obj.timestampSec &&
      isInsidePit({ x: w.x, y: w.y }, targetPit)
  );
  const darknessClears = wardKills.filter(
    (wk) =>
      wk.isAllyKill &&
      wk.category === 'core' &&
      wk.timestampSec >= setupStartSec - 15 &&
      wk.timestampSec <= obj.timestampSec &&
      wk.inDarknessZone
  ).length;
  const darknessControls = allyWardsInSetup.filter(
    (w) => w.wardType === 'CONTROL_WARD' && isPointInZones({ x: w.x, y: w.y }, zones.darkness)
  ).length;

  if (afterPhaseShift && pitInsideWards.length > 0 && previewWards.length === 0) {
    for (const w of pitInsideWards) {
      if (!w.antiPatterns.includes('pit_inside')) w.antiPatterns.push('pit_inside');
    }
  }

  const objLabel = getObjectiveLabel(obj.objectiveType);
  const { verdictLabel, coachingNote } = formatObjectiveVerdictAndNote({
    objLabel,
    securedByAlly: obj.securedByAlly,
    previewCount: previewWards.length,
    pitInsideCount: pitInsideWards.length,
  });

  return {
    ...obj,
    setupStartSec,
    label: objLabel,
    previewWardsInSetup: previewWards.length,
    darknessActionsInSetup: darknessClears + darknessControls,
    pitInsideWardsInSetup: pitInsideWards.length,
    hasPreviewCoverage: previewWards.length > 0,
    afterPhaseShift,
    verdictLabel,
    coachingNote,
  };
}

export function evaluateVisionObjectives(params: {
  rawObjectives: RawObjectiveRecord[];
  coreWards: VisionWardRecord[];
  wardKills: VisionWardKillRecord[];
  phaseShiftSec: number;
  zones: IntentZoneSets;
}): VisionObjectiveEvent[] {
  return params.rawObjectives.map((obj) => evaluateSingleObjective({ ...params, obj }));
}
