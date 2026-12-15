import { ROLE_LABELS, type Role } from '../../../shared/model/index.ts';
import { type IntentZoneSets, isPointInZones } from './parseVisionWards.ts';
import type {
  DeathRewindSnapshot,
  Point2D,
  VisionDeathEvent,
  VisionFrameSnapshot,
  VisionObjectiveEvent,
  VisionParticipantMeta,
  VisionSide,
  VisionWardRecord,
} from './visionCoreTypes.ts';
import type { RiotTimelineEventRaw } from './visionDatasetTypes.ts';
import { formatClock, interpolateParticipantPosition } from './visionPrimitives.ts';
import {
  classifyZoneName,
  distance2D,
  isBeyondMidlineForSide,
  isInRiverCorridor,
  isInSideLane,
} from './visionZones.ts';

interface NearestAllyResult {
  nearestAllyRole: Role | null;
  nearestAllyLabel: string;
  nearestAllyDistance: number | null;
  nearestAllyCoord: Point2D | null;
}

function findNearestLivingAlly(params: {
  isAllyDeath: boolean;
  participants: VisionParticipantMeta[];
  perspectiveSide: VisionSide;
  victimId: number;
  victimCoordAtRewind: Point2D;
  rewindSec: number;
  resolveTrackPosition: (pid: number, sec: number) => Point2D | null;
}): NearestAllyResult {
  const result: NearestAllyResult = {
    nearestAllyRole: null,
    nearestAllyLabel: '근처 아군 없음',
    nearestAllyDistance: null,
    nearestAllyCoord: null,
  };
  if (!params.isAllyDeath) return result;

  for (const p of params.participants) {
    if (p.team !== params.perspectiveSide || p.participantId === params.victimId) continue;
    const pPos = params.resolveTrackPosition(p.participantId, params.rewindSec);
    if (!pPos) continue;
    const d = Math.round(distance2D(params.victimCoordAtRewind, pPos));
    if (result.nearestAllyDistance === null || d < result.nearestAllyDistance) {
      result.nearestAllyDistance = d;
      result.nearestAllyRole = p.role;
      result.nearestAllyLabel = p.displayName;
      result.nearestAllyCoord = pPos;
    }
  }
  return result;
}

function diagnosePostShiftAllyDeath(params: {
  tSec: number;
  rewindSec: number;
  victimRole: Role | undefined;
  nearObj: VisionObjectiveEvent | undefined;
  previewCount: number;
  borderCount: number;
  activeAllyCount: number;
  pos: Point2D;
  perspectiveSide: VisionSide;
  nearestAllyLabel: string;
  nearestAllyDistance: number | null;
}): { coachingDiagnosis: string; severity: DeathRewindSnapshot['severity'] } {
  const {
    tSec,
    rewindSec,
    victimRole,
    nearObj,
    previewCount,
    borderCount,
    activeAllyCount,
    pos,
    perspectiveSide,
    nearestAllyLabel,
    nearestAllyDistance,
  } = params;
  const distText = nearestAllyDistance?.toLocaleString() ?? '-';

  if (nearObj && previewCount === 0) {
    return {
      severity: 'critical',
      coachingDiagnosis: `${formatClock(tSec)} ${ROLE_LABELS[victimRole ?? 'ADC']} ${nearObj.label} 교전 데스 — 30초 전(${formatClock(rewindSec)}) 상대 정글 골목길 '예고편 시야' 0개 상태에서 둥지 근처에 뭉쳐 기습을 허용했습니다.`,
    };
  }
  if (victimRole === 'SUP' && isInRiverCorridor(pos) && (nearestAllyDistance ?? 9999) > 2200) {
    return {
      severity: 'critical',
      coachingDiagnosis: `${formatClock(tSec)} 서폿 강가 단독 데스 — 30초 전(${formatClock(rewindSec)}) 미드 턴 없이 혼자 강가에 진입했습니다 (최단 아군 ${nearestAllyLabel} 거리 ${distText}).`,
    };
  }
  if ((isInSideLane(pos) || isBeyondMidlineForSide(pos, perspectiveSide)) && borderCount === 0) {
    return {
      severity: 'critical',
      coachingDiagnosis: `${formatClock(tSec)} ${ROLE_LABELS[victimRole ?? 'ADC']} 사이드 데스 — 30초 전(${formatClock(rewindSec)}) 미드 강가 '국경선 시야' 0개 상태에서 강을 넘어 압박했습니다 (최단 아군 거리 ${distText}).`,
    };
  }
  if (activeAllyCount <= 1) {
    return {
      severity: 'warning',
      coachingDiagnosis: `${formatClock(tSec)} ${ROLE_LABELS[victimRole ?? 'MID']} 시야 공백 데스 — 30초 전 아군 활성 핵심 와드가 ${activeAllyCount}개뿐인 어두운 맵에서 교전이 열렸습니다.`,
    };
  }
  return {
    severity: 'info',
    coachingDiagnosis: `${formatClock(tSec)} ${ROLE_LABELS[victimRole ?? 'TOP']} 데스 — 30초 전 활성 와드 ${activeAllyCount}개(국경선 ${borderCount}, 예고편 ${previewCount}) 상태였습니다.`,
  };
}

function buildDeathEvent(params: {
  ev: RiotTimelineEventRaw;
  index: number;
  victimId: number;
  frames: VisionFrameSnapshot[];
  participants: VisionParticipantMeta[];
  participantMap: Map<number, VisionParticipantMeta>;
  perspectiveSide: VisionSide;
  phaseShiftSec: number;
  objectives: VisionObjectiveEvent[];
  zones: IntentZoneSets;
  getTeamOfPid: (pid: number) => VisionSide;
  getActiveCoreWardsAt: (sec: number, onlyAlly?: boolean) => VisionWardRecord[];
  resolveTrackPosition: (pid: number, sec: number) => Point2D | null;
}): VisionDeathEvent {
  const {
    ev,
    index,
    victimId,
    frames,
    participants,
    participantMap,
    perspectiveSide,
    phaseShiftSec,
    objectives,
    zones,
    getTeamOfPid,
    getActiveCoreWardsAt,
    resolveTrackPosition,
  } = params;

  const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
  const victimTeam = getTeamOfPid(victimId);
  const isAllyDeath = victimTeam === perspectiveSide;
  const victim = participantMap.get(victimId);
  const killer = typeof ev.killerId === 'number' ? participantMap.get(ev.killerId) : undefined;
  const pos =
    ev.position && (ev.position.x !== 0 || ev.position.y !== 0)
      ? { x: Math.round(ev.position.x), y: Math.round(ev.position.y) }
      : (interpolateParticipantPosition(frames, victimId, tSec) ?? { x: 7400, y: 7400 });

  const nearObj = objectives.find(
    (o) => Math.abs(o.timestampSec - tSec) <= 45 && distance2D({ x: o.x, y: o.y }, pos) <= 3200
  );

  const rewindSec = Math.max(0, tSec - 30);
  const activeAllyAtRewind = getActiveCoreWardsAt(rewindSec, true);
  const activeEnemyAtRewind = getActiveCoreWardsAt(rewindSec, false);
  const borderCount = activeAllyAtRewind.filter((w) =>
    isPointInZones({ x: w.x, y: w.y }, zones.border)
  ).length;
  const darknessCount = activeAllyAtRewind.filter(
    (w) => w.wardType === 'CONTROL_WARD' && isPointInZones({ x: w.x, y: w.y }, zones.darkness)
  ).length;
  const previewCount = activeAllyAtRewind.filter((w) =>
    isPointInZones({ x: w.x, y: w.y }, zones.preview)
  ).length;

  const victimCoordAtRewind = resolveTrackPosition(victimId, rewindSec) ?? pos;
  const nearest = findNearestLivingAlly({
    isAllyDeath,
    participants,
    perspectiveSide,
    victimId,
    victimCoordAtRewind,
    rewindSec,
    resolveTrackPosition,
  });

  const afterPhaseShift = tSec >= phaseShiftSec;
  const diagnosis = !isAllyDeath
    ? {
        severity: 'info' as const,
        coachingDiagnosis: `${formatClock(tSec)} 적 ${ROLE_LABELS[victim?.role ?? 'MID']} 처치.`,
      }
    : !afterPhaseShift
      ? {
          severity: 'info' as const,
          coachingDiagnosis: `${formatClock(tSec)} 초반(15분 전) 데스 — 라인전 갱킹·교전 구간입니다.`,
        }
      : diagnosePostShiftAllyDeath({
          tSec,
          rewindSec,
          victimRole: victim?.role,
          nearObj,
          previewCount,
          borderCount,
          activeAllyCount: activeAllyAtRewind.length,
          pos,
          perspectiveSide,
          nearestAllyLabel: nearest.nearestAllyLabel,
          nearestAllyDistance: nearest.nearestAllyDistance,
        });

  return {
    id: `death-${index}-${tSec}`,
    timestampSec: tSec,
    victimTeam,
    isAllyDeath,
    victimId,
    victimRole: victim?.role ?? 'ADC',
    victimLabel: victim?.displayName ?? `참가자 ${victimId}`,
    killerLabel: killer?.displayName ?? '상대 챔피언',
    x: pos.x,
    y: pos.y,
    zoneLabel: classifyZoneName(pos, perspectiveSide),
    afterPhaseShift,
    nearObjectiveType: nearObj?.objectiveType ?? null,
    rewind: {
      rewindSec,
      activeAllyCoreWards: activeAllyAtRewind.length,
      activeEnemyCoreWards: activeEnemyAtRewind.length,
      hasBorderVision: borderCount > 0,
      hasDarknessVision: darknessCount > 0,
      hasPreviewVision: previewCount > 0,
      borderWardCount: borderCount,
      previewWardCount: previewCount,
      nearestAllyRole: nearest.nearestAllyRole,
      nearestAllyLabel: nearest.nearestAllyLabel,
      nearestAllyDistance: nearest.nearestAllyDistance,
      nearestAllyCoord: nearest.nearestAllyCoord,
      victimCoordAtRewind,
      coachingDiagnosis: diagnosis.coachingDiagnosis,
      severity: diagnosis.severity,
    },
  };
}

export function analyzeVisionDeaths(params: {
  allEvents: RiotTimelineEventRaw[];
  frames: VisionFrameSnapshot[];
  participants: VisionParticipantMeta[];
  participantMap: Map<number, VisionParticipantMeta>;
  perspectiveSide: VisionSide;
  phaseShiftSec: number;
  objectives: VisionObjectiveEvent[];
  zones: IntentZoneSets;
  getTeamOfPid: (pid: number) => VisionSide;
  getActiveCoreWardsAt: (sec: number, onlyAlly?: boolean) => VisionWardRecord[];
  resolveTrackPosition: (pid: number, sec: number) => Point2D | null;
}): VisionDeathEvent[] {
  const deaths: VisionDeathEvent[] = [];
  for (let i = 0; i < params.allEvents.length; i += 1) {
    const ev = params.allEvents[i];
    if (ev?.type !== 'CHAMPION_KILL') continue;
    const victimId = Number(ev.victimId || 0);
    if (victimId < 1 || victimId > 10) continue;
    deaths.push(buildDeathEvent({ ...params, ev, index: i, victimId }));
  }
  return deaths;
}
