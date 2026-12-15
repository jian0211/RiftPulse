import type {
  Point2D,
  RawWardType,
  VisionObjectiveEvent,
  VisionParticipantMeta,
  VisionSide,
  VisionWardKillRecord,
  VisionWardRecord,
  VisionZonePolygon,
} from './visionCoreTypes.ts';
import type { RiotTimelineEventRaw } from './visionDatasetTypes.ts';
import {
  FOUNTAIN_COORDS,
  getDefaultWardDurationSec,
  getWardKoreanLabel,
  isCoreWardType,
  normalizeWardType,
} from './visionPrimitives.ts';
import { classifyZoneName, distance2D, pointInPolygon } from './visionZones.ts';

export interface RawObjectiveRecord {
  id: string;
  timestampSec: number;
  objectiveType: VisionObjectiveEvent['objectiveType'];
  securedByAlly: boolean;
  x: number;
  y: number;
}

export interface IntentZoneSets {
  all: VisionZonePolygon[];
  border: VisionZonePolygon[];
  darkness: VisionZonePolygon[];
  preview: VisionZonePolygon[];
}

export function isPointInZones(pt: Point2D, zones: VisionZonePolygon[]): boolean {
  return zones.some((z) => pointInPolygon(pt, z.points));
}

function enforceWardPlacementCaps(
  wards: VisionWardRecord[],
  creatorId: number,
  wardType: RawWardType,
  tSec: number
): void {
  if (wardType === 'CONTROL_WARD') {
    for (let wIdx = wards.length - 1; wIdx >= 0; wIdx -= 1) {
      const prev = wards[wIdx];
      if (
        prev &&
        prev.creatorId === creatorId &&
        prev.wardType === 'CONTROL_WARD' &&
        prev.endSec > tSec
      ) {
        prev.endSec = tSec;
        prev.uptimeSec = Math.max(1, prev.endSec - prev.placedSec);
        break;
      }
    }
    return;
  }

  if (wardType !== 'SIGHT_WARD' && wardType !== 'YELLOW_TRINKET') return;

  const activeStealthByCreator = wards.filter(
    (w) =>
      w.creatorId === creatorId &&
      (w.wardType === 'SIGHT_WARD' || w.wardType === 'YELLOW_TRINKET') &&
      w.placedSec <= tSec &&
      w.endSec > tSec
  );
  if (activeStealthByCreator.length < 3) return;

  activeStealthByCreator.sort((a, b) => a.placedSec - b.placedSec);
  const excessCount = activeStealthByCreator.length - 2;
  for (let ex = 0; ex < excessCount; ex += 1) {
    const oldest = activeStealthByCreator[ex];
    if (!oldest) continue;
    oldest.endSec = tSec;
    oldest.uptimeSec = Math.max(1, oldest.endSec - oldest.placedSec);
  }
}

function classifyWardIntent(
  core: boolean,
  isAlly: boolean,
  wardType: RawWardType,
  pos: Point2D,
  tSec: number,
  rawObjectives: RawObjectiveRecord[],
  zones: IntentZoneSets
): VisionWardRecord['classifiedIntent'] {
  if (!core || !isAlly) return 'none';
  const nearUpcomingObj = rawObjectives.some(
    (o) => tSec >= o.timestampSec - 75 && tSec <= o.timestampSec + 5
  );
  if (nearUpcomingObj && isPointInZones(pos, zones.preview)) return 'preview';
  if (wardType === 'CONTROL_WARD' && isPointInZones(pos, zones.darkness)) return 'darkness';
  if (isPointInZones(pos, zones.border)) return 'border';
  if (isPointInZones(pos, zones.preview)) return 'preview';
  if (isPointInZones(pos, zones.darkness)) return 'darkness';
  return 'none';
}

function matchKilledWard(
  wards: VisionWardRecord[],
  killerTeam: VisionSide,
  wardType: RawWardType,
  pos: Point2D,
  tSec: number
): string | undefined {
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let wIdx = wards.length - 1; wIdx >= 0; wIdx -= 1) {
    const w = wards[wIdx];
    if (!w || w.team === killerTeam || w.placedSec > tSec || w.endSec < tSec) continue;
    const d = distance2D({ x: w.x, y: w.y }, pos);
    const typeBonus = w.wardType === wardType ? 0 : 450;
    if (d + typeBonus < bestDist && d <= 2200) {
      bestDist = d + typeBonus;
      bestIdx = wIdx;
    }
  }

  const matched = bestIdx >= 0 ? wards[bestIdx] : undefined;
  if (!matched) return undefined;

  matched.endSec = tSec;
  matched.uptimeSec = Math.max(1, tSec - matched.placedSec);
  matched.destroyedEarly =
    matched.wardType === 'CONTROL_WARD' || matched.uptimeSec < matched.maxDurationSec * 0.92;
  matched.destroyedByTeam = killerTeam;
  return matched.id;
}

function handleWardPlaced(params: {
  ev: RiotTimelineEventRaw;
  index: number;
  wards: VisionWardRecord[];
  perspectiveSide: VisionSide;
  durationSec: number;
  participantMap: Map<number, VisionParticipantMeta>;
  getTeamOfPid: (pid: number) => VisionSide;
  resolveTrackPosition: (pid: number, sec: number) => Point2D | null;
  rawObjectives: RawObjectiveRecord[];
  zones: IntentZoneSets;
}): boolean {
  const {
    ev,
    index,
    wards,
    perspectiveSide,
    durationSec,
    participantMap,
    getTeamOfPid,
    resolveTrackPosition,
    rawObjectives,
    zones,
  } = params;

  const creatorId = Number(ev.creatorId || 0);
  const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
  if (creatorId < 1 || creatorId > 10 || tSec <= 5) return false;

  const wardType = normalizeWardType(ev.wardType);
  const core = isCoreWardType(wardType);
  const team = getTeamOfPid(creatorId);
  const isAlly = team === perspectiveSide;
  const actor = participantMap.get(creatorId);
  const hasExplicitPos = Boolean(ev.position && (ev.position.x !== 0 || ev.position.y !== 0));
  const pos =
    hasExplicitPos && ev.position
      ? { x: Math.round(ev.position.x), y: Math.round(ev.position.y) }
      : (resolveTrackPosition(creatorId, tSec) ?? { x: 7400, y: 7400 });

  if (!hasExplicitPos && tSec < 25 && distance2D(pos, FOUNTAIN_COORDS[team]) < 1400) {
    return !core;
  }

  const maxDur = getDefaultWardDurationSec(wardType, tSec);
  enforceWardPlacementCaps(wards, creatorId, wardType, tSec);

  const classifiedIntent = classifyWardIntent(
    core,
    isAlly,
    wardType,
    pos,
    tSec,
    rawObjectives,
    zones
  );
  const endSec = wardType === 'CONTROL_WARD' ? durationSec : Math.min(durationSec, tSec + maxDur);

  wards.push({
    id: `ward-${index}-${tSec}`,
    team,
    isAlly,
    creatorId,
    actorRole: actor?.role ?? 'SUP',
    actorLabel: actor?.displayName ?? `참가자 ${creatorId}`,
    wardType,
    wardLabel: getWardKoreanLabel(wardType),
    category: core ? 'core' : 'filtered',
    placedSec: tSec,
    endSec,
    maxDurationSec: maxDur,
    destroyedEarly: false,
    uptimeSec: Math.max(1, endSec - tSec),
    x: pos.x,
    y: pos.y,
    positionEstimated: !hasExplicitPos,
    zoneLabel: classifyZoneName(pos, perspectiveSide),
    classifiedIntent,
    antiPatterns: [],
  });

  return !core;
}

function handleWardKill(params: {
  ev: RiotTimelineEventRaw;
  index: number;
  wards: VisionWardRecord[];
  wardKills: VisionWardKillRecord[];
  perspectiveSide: VisionSide;
  participantMap: Map<number, VisionParticipantMeta>;
  getTeamOfPid: (pid: number) => VisionSide;
  resolveTrackPosition: (pid: number, sec: number) => Point2D | null;
  zones: IntentZoneSets;
}): void {
  const {
    ev,
    index,
    wards,
    wardKills,
    perspectiveSide,
    participantMap,
    getTeamOfPid,
    resolveTrackPosition,
    zones,
  } = params;

  const killerId = Number(ev.killerId || 0);
  const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
  if (killerId < 1 || killerId > 10 || tSec <= 5) return;

  const wardType = normalizeWardType(ev.wardType);
  const core = isCoreWardType(wardType);
  const killerTeam = getTeamOfPid(killerId);
  const actor = participantMap.get(killerId);
  const pos =
    ev.position && (ev.position.x !== 0 || ev.position.y !== 0)
      ? { x: Math.round(ev.position.x), y: Math.round(ev.position.y) }
      : (resolveTrackPosition(killerId, tSec) ?? { x: 7400, y: 7400 });

  const matchedWardId = matchKilledWard(wards, killerTeam, wardType, pos, tSec);

  wardKills.push({
    id: `wkill-${index}-${tSec}`,
    timestampSec: tSec,
    killerTeam,
    isAllyKill: killerTeam === perspectiveSide,
    actorRole: actor?.role ?? 'SUP',
    actorLabel: actor?.displayName ?? `참가자 ${killerId}`,
    wardType,
    category: core ? 'core' : 'filtered',
    x: pos.x,
    y: pos.y,
    zoneLabel: classifyZoneName(pos, perspectiveSide),
    inDarknessZone: isPointInZones(pos, zones.darkness),
    matchedWardId,
  });
}

export function parseWardsAndKills(params: {
  allEvents: RiotTimelineEventRaw[];
  perspectiveSide: VisionSide;
  durationSec: number;
  participantMap: Map<number, VisionParticipantMeta>;
  getTeamOfPid: (pid: number) => VisionSide;
  resolveTrackPosition: (pid: number, sec: number) => Point2D | null;
  rawObjectives: RawObjectiveRecord[];
  zones: IntentZoneSets;
}): {
  wards: VisionWardRecord[];
  wardKills: VisionWardKillRecord[];
  filteredOutWardCount: number;
} {
  const wards: VisionWardRecord[] = [];
  const wardKills: VisionWardKillRecord[] = [];
  let filteredOutWardCount = 0;

  for (let i = 0; i < params.allEvents.length; i += 1) {
    const ev = params.allEvents[i];
    if (!ev) continue;
    if (ev.type === 'WARD_PLACED') {
      if (handleWardPlaced({ ...params, ev, index: i, wards })) {
        filteredOutWardCount += 1;
      }
    } else if (ev.type === 'WARD_KILL') {
      handleWardKill({ ...params, ev, index: i, wards, wardKills });
    }
  }

  return { wards, wardKills, filteredOutWardCount };
}
