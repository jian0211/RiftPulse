import {
  type AnalyzedMatch,
  type MapChampionSnapshot,
  type MapWardPin,
  ROLE_LABELS,
  ROLES,
  type Role,
} from '../../../shared/model/index.ts';
import { dedupeAndExpandTrack } from './participantTracks.ts';
import { parseRiotTimelineToVisionDataset } from './visionAnalyzer.ts';
import type {
  ParticipantTrackPoint,
  Point2D,
  VisionParticipantMeta,
  VisionSide,
} from './visionCoreTypes.ts';
import type {
  RiotTimelineEventRaw,
  RiotTimelineFrameRaw,
  VisionAnalysisDataset,
} from './visionDatasetTypes.ts';
import { FOUNTAIN_COORDS, formatClock } from './visionPrimitives.ts';
import { mirrorCoordForSide, PIT_CENTERS } from './visionZones.ts';

const BLUE_BASE_POSITIONS_BY_ROLE: Record<Role, Point2D> = {
  TOP: { x: 2400, y: 12100 },
  JUG: { x: 5200, y: 7400 },
  MID: { x: 6900, y: 6900 },
  ADC: { x: 11800, y: 2400 },
  SUP: { x: 11100, y: 3100 },
};

function buildFallbackParticipants(
  match: AnalyzedMatch,
  naturalSide: VisionSide,
  allyStartPid: number,
  enemyStartPid: number
): VisionParticipantMeta[] {
  const participants: VisionParticipantMeta[] = [];
  ROLES.forEach((role, idx) => {
    const ally = match.players.find((p) => p.role === role);
    const enemy = match.enemies?.find((e) => e.role === role);
    participants.push({
      participantId: allyStartPid + idx,
      team: naturalSide,
      role,
      championName: ally?.championName || `Ally_${role}`,
      displayName: ally
        ? `${ally.displayName} (${ally.championName})`
        : `아군 ${ROLE_LABELS[role]}`,
    });
    participants.push({
      participantId: enemyStartPid + idx,
      team: naturalSide === 'BLUE' ? 'RED' : 'BLUE',
      role,
      championName: enemy?.championName || `Enemy_${role}`,
      displayName: enemy
        ? `적 ${ROLE_LABELS[role]} (${enemy.championName})`
        : `적 ${ROLE_LABELS[role]}`,
    });
  });
  return participants.sort((a, b) => a.participantId - b.participantId);
}

function appendWardPinEvent(
  wp: MapWardPin,
  findPid: (role: Role, isAlly: boolean) => number,
  seenWardKeys: Set<string>,
  syntheticEvents: RiotTimelineEventRaw[]
): void {
  const dedup = `${wp.timestampSec}-${wp.team}-${wp.action}-${Math.round(wp.x / 100)}-${Math.round(wp.y / 100)}`;
  if (seenWardKeys.has(dedup)) return;
  seenWardKeys.add(dedup);
  const pid = findPid('SUP', wp.team === 'ally');
  syntheticEvents.push(
    wp.action === 'placed'
      ? {
          type: 'WARD_PLACED',
          timestamp: wp.timestampSec * 1000,
          creatorId: pid,
          wardType: wp.wardType || 'SIGHT_WARD',
          position: { x: wp.x, y: wp.y },
        }
      : {
          type: 'WARD_KILL',
          timestamp: wp.timestampSec * 1000,
          killerId: pid,
          wardType: wp.wardType || 'SIGHT_WARD',
          position: { x: wp.x, y: wp.y },
        }
  );
}

function appendObjectiveSyntheticEvent(
  o: AnalyzedMatch['objectiveWindows'][number],
  ourTeamId: number,
  findPid: (role: Role, isAlly: boolean) => number,
  seenWardKeys: Set<string>,
  syntheticEvents: RiotTimelineEventRaw[]
): void {
  const pit = PIT_CENTERS[o.objectiveType] || PIT_CENTERS.DRAGON;
  const killerTeamId = o.securedByUs ? ourTeamId : ourTeamId === 100 ? 200 : 100;
  syntheticEvents.push({
    type: 'ELITE_MONSTER_KILL',
    timestamp: o.timestampSec * 1000,
    killerTeamId,
    monsterType: o.objectiveType === 'VOID_GRUB' ? 'HORDE' : o.objectiveType,
    position: { x: pit.x, y: pit.y },
  });
  for (const wp of o.wardPins || []) {
    appendWardPinEvent(wp, findPid, seenWardKeys, syntheticEvents);
  }
}

function buildSyntheticEventsFromMatch(
  match: AnalyzedMatch,
  findPid: (role: Role, isAlly: boolean) => number
): RiotTimelineEventRaw[] {
  const syntheticEvents: RiotTimelineEventRaw[] = [];
  const seenWardKeys = new Set<string>();

  for (const d of match.deathEvents) {
    syntheticEvents.push({
      type: 'CHAMPION_KILL',
      timestamp: d.timestampSec * 1000,
      victimId: findPid(d.victimRole, true),
      killerId: findPid('JUG', false),
      position: { x: d.x, y: d.y },
    });
    for (const wp of d.wardPins || []) {
      appendWardPinEvent(wp, findPid, seenWardKeys, syntheticEvents);
    }
  }

  for (const o of match.objectiveWindows) {
    appendObjectiveSyntheticEvent(o, match.ourTeamId, findPid, seenWardKeys, syntheticEvents);
  }

  return syntheticEvents;
}

function findSnapSourceAtMinute(
  match: AnalyzedMatch,
  tSec: number
): MapChampionSnapshot[] | undefined {
  return (
    match.deathEvents.find(
      (d) => Math.abs(d.timestampSec - tSec) <= 45 && (d.championSnapshots?.length ?? 0) > 0
    )?.championSnapshots ??
    match.objectiveWindows.find(
      (o) => Math.abs(o.timestampSec - tSec) <= 45 && (o.championSnapshots?.length ?? 0) > 0
    )?.championSnapshots
  );
}

function buildParticipantFramesForMinute(params: {
  min: number;
  participants: VisionParticipantMeta[];
  naturalSide: VisionSide;
  snapSource: MapChampionSnapshot[] | undefined;
  allyTotal: number;
  enemyTotal: number;
}): NonNullable<RiotTimelineFrameRaw['participantFrames']> {
  const participantFrames: NonNullable<RiotTimelineFrameRaw['participantFrames']> = {};
  for (const p of params.participants) {
    const isAlly = p.team === params.naturalSide;
    const snap = params.snapSource?.find((s) => s.role === p.role && s.isAlly === isAlly);
    const fallbackPos =
      params.min === 0
        ? FOUNTAIN_COORDS[p.team]
        : mirrorCoordForSide(BLUE_BASE_POSITIONS_BY_ROLE[p.role], p.team);
    participantFrames[String(p.participantId)] = {
      participantId: p.participantId,
      position: snap ? { x: snap.x, y: snap.y } : fallbackPos,
      totalGold: Math.round((isAlly ? params.allyTotal : params.enemyTotal) / 5),
      level: Math.min(18, Math.max(1, Math.floor(1 + params.min * 0.6))),
    };
  }
  return participantFrames;
}

function buildSyntheticFrames(params: {
  match: AnalyzedMatch;
  participants: VisionParticipantMeta[];
  naturalSide: VisionSide;
  syntheticEvents: RiotTimelineEventRaw[];
}): RiotTimelineFrameRaw[] {
  const { match, participants, naturalSide, syntheticEvents } = params;
  const totalMinutes = Math.max(16, Math.ceil(match.gameDurationSec / 60));
  const goldByMin = new Map<number, number>();
  for (const pt of match.goldTimeline) goldByMin.set(pt.minute, pt.teamGoldDiff);

  const rawFrames: RiotTimelineFrameRaw[] = [];
  for (let min = 0; min <= totalMinutes; min += 1) {
    const tSec = min * 60;
    const diff = goldByMin.get(min) ?? (min === 15 ? match.goldDiff15 : 0);
    const baseGold = 2500 + min * 1650;
    const participantFrames = buildParticipantFramesForMinute({
      min,
      participants,
      naturalSide,
      snapSource: findSnapSourceAtMinute(match, tSec),
      allyTotal: Math.round(baseGold + diff / 2),
      enemyTotal: Math.round(baseGold - diff / 2),
    });

    const prevMs = (min - 1) * 60_000;
    const currMs = min * 60_000;
    const evs = syntheticEvents.filter((ev) =>
      min === 0 ? ev.timestamp === 0 : ev.timestamp > prevMs && ev.timestamp <= currMs
    );
    rawFrames.push({ timestamp: currMs, participantFrames, events: evs });
  }
  return rawFrames;
}

function appendSnapshotAnchorsForParticipant(
  s: MapChampionSnapshot,
  centerSec: number,
  bucket: ParticipantTrackPoint[],
  isDeadAt: (t: number) => boolean
): void {
  if (s.waypoints && s.waypoints.length > 0) {
    for (const wp of s.waypoints) {
      if (!isDeadAt(wp.tSec)) {
        bucket.push({
          timestampSec: Math.round(wp.tSec),
          x: Math.round(wp.x),
          y: Math.round(wp.y),
          kind: 'event',
        });
      }
    }
    return;
  }
  if (!isDeadAt(centerSec)) {
    bucket.push({
      timestampSec: Math.round(centerSec),
      x: Math.round(s.x),
      y: Math.round(s.y),
      kind: 'event',
    });
  }
}

function collectSnapshotAnchors(
  snaps: MapChampionSnapshot[] | undefined,
  centerSec: number,
  findPid: (role: Role, isAlly: boolean) => number,
  parsed: VisionAnalysisDataset,
  extraAnchorsByPid: Record<number, ParticipantTrackPoint[]>
): void {
  if (!snaps) return;
  for (const s of snaps) {
    const pid = findPid(s.role, s.isAlly);
    const bucket = extraAnchorsByPid[pid] ?? [];
    extraAnchorsByPid[pid] = bucket;
    const intervals = parsed.deathIntervals?.[pid] ?? [];
    const isDeadAt = (t: number) => intervals.some((iv) => t >= iv.deathSec && t < iv.respawnSec);
    appendSnapshotAnchorsForParticipant(s, centerSec, bucket, isDeadAt);
  }
}

/**
 * Tier B Graceful Fallback Adapter:
 * Reconstructs a playable VisionAnalysisDataset directly from a stored RiftPulse AnalyzedMatch
 * when the full Riot Match-V5 raw timeline cannot be fetched (e.g. missing RIOT_API_KEY or static mode).
 */
export function buildVisionDatasetFromAnalyzedMatch(
  match: AnalyzedMatch,
  perspectiveSideOverride?: VisionSide,
  fallbackReason?: string
): VisionAnalysisDataset {
  const naturalSide: VisionSide = match.ourTeamId === 200 ? 'RED' : 'BLUE';
  const perspectiveSide = perspectiveSideOverride ?? naturalSide;
  const allyStartPid = naturalSide === 'BLUE' ? 1 : 6;
  const enemyStartPid = naturalSide === 'BLUE' ? 6 : 1;

  const participants = buildFallbackParticipants(match, naturalSide, allyStartPid, enemyStartPid);
  const findPid = (role: Role, isAlly: boolean): number => {
    const idx = Math.max(0, ROLES.indexOf(role));
    return (isAlly ? allyStartPid : enemyStartPid) + idx;
  };

  const syntheticEvents = buildSyntheticEventsFromMatch(match, findPid);
  const rawFrames = buildSyntheticFrames({ match, participants, naturalSide, syntheticEvents });

  const parsed = parseRiotTimelineToVisionDataset(
    {
      metadata: { matchId: match.matchId },
      info: { frameInterval: 60_000, frames: rawFrames },
      _participantsMeta: participants,
    },
    {
      perspectiveSide,
      mode: 'synced_fallback',
      title: `동기화 경기 복기 · ${match.matchId} (${match.win ? '승리' : '패배'})`,
      subtitle: `${match.compTag} · ${formatClock(match.gameDurationSec)} · 저장된 데스·오브젝트 주변 와드 핀 기반`,
      matchId: match.matchId,
      notice:
        fallbackReason ||
        '저장된 경기 요약 데이터(데스·오브젝트 60초 와드 핀)로 복기 중입니다. 전체 분 단위 와드 수명까지 보려면 RIOT_API_KEY를 설정하거나 Riot Timeline JSON을 붙여넣으세요.',
    }
  );

  const extraAnchorsByPid: Record<number, ParticipantTrackPoint[]> = {};
  for (const d of match.deathEvents) {
    collectSnapshotAnchors(d.championSnapshots, d.timestampSec, findPid, parsed, extraAnchorsByPid);
  }
  for (const o of match.objectiveWindows) {
    collectSnapshotAnchors(o.championSnapshots, o.timestampSec, findPid, parsed, extraAnchorsByPid);
  }

  if (parsed.participantTracks) {
    for (const [pidStr, extras] of Object.entries(extraAnchorsByPid)) {
      const pid = Number(pidStr);
      parsed.participantTracks[pid] = dedupeAndExpandTrack([
        ...(parsed.participantTracks[pid] ?? []),
        ...extras,
      ]);
    }
  }

  return parsed;
}
