import { expandTrackWithNavPaths } from './riftNavGraph.ts';
import type {
  ParticipantDeathInterval,
  ParticipantTrackPoint,
  Point2D,
  ResolvedParticipantState,
  VisionFrameSnapshot,
} from './visionCoreTypes.ts';
import type { VisionAnalysisDataset } from './visionDatasetTypes.ts';
import { interpolateParticipantPosition } from './visionPrimitives.ts';
import { distance2D } from './visionZones.ts';

const TRACK_POINT_PRIORITY: Record<ParticipantTrackPoint['kind'], number> = {
  death: 6,
  respawn: 5,
  fountain: 4,
  recall_start: 3,
  event: 2,
  frame: 1,
};

function interpolateTrackSegment(
  a: ParticipantTrackPoint,
  b: ParticipantTrackPoint,
  sec: number
): Point2D {
  if (a.kind === 'death' && b.kind === 'respawn') return { x: b.x, y: b.y };
  if (a.kind === 'recall_start' && b.kind === 'fountain') {
    return sec >= b.timestampSec ? { x: b.x, y: b.y } : { x: a.x, y: a.y };
  }
  const span = Math.max(1, b.timestampSec - a.timestampSec);
  const t = (sec - a.timestampSec) / span;
  return {
    x: Math.round(a.x + (b.x - a.x) * t),
    y: Math.round(a.y + (b.y - a.y) * t),
  };
}

function interpolateTrackPoint(track: ParticipantTrackPoint[], sec: number): Point2D | null {
  const first = track[0];
  const last = track[track.length - 1];
  if (!first || !last) return null;
  if (sec <= first.timestampSec) return { x: first.x, y: first.y };
  if (sec >= last.timestampSec) return { x: last.x, y: last.y };

  for (let i = 0; i < track.length - 1; i += 1) {
    const a = track[i];
    const b = track[i + 1];
    if (a && b && sec >= a.timestampSec && sec <= b.timestampSec) {
      return interpolateTrackSegment(a, b, sec);
    }
  }
  return null;
}

/**
 * Resolves a participant's exact alive/dead status and event-anchored position at `sec`.
 * - While dead (deathSec <= sec < respawnSec), returns `isDead: true, pos: null` so dead champions are hidden.
 * - At `respawnSec`, reappears cleanly at the team's Fountain and walks toward subsequent real anchors.
 */
export function resolveParticipantStateAt(
  dataset: VisionAnalysisDataset,
  participantId: number,
  sec: number
): ResolvedParticipantState {
  const intervals = dataset.deathIntervals?.[participantId] ?? [];
  let lastRespawnSec = 0;

  for (const iv of intervals) {
    if (sec >= iv.deathSec && sec < iv.respawnSec) {
      return {
        isAlive: false,
        isDead: true,
        pos: null,
        deathSpot: { x: iv.deathX, y: iv.deathY },
        remainingRespawnSec: Math.max(1, Math.ceil(iv.respawnSec - sec)),
        lastRespawnSec,
      };
    }
    if (iv.respawnSec <= sec) {
      lastRespawnSec = Math.max(lastRespawnSec, iv.respawnSec);
    }
  }

  const track = dataset.participantTracks?.[participantId];
  const trackPos = track && track.length > 0 ? interpolateTrackPoint(track, sec) : null;
  if (trackPos) {
    return {
      isAlive: true,
      isDead: false,
      pos: trackPos,
      deathSpot: null,
      remainingRespawnSec: 0,
      lastRespawnSec,
    };
  }

  const fallback = interpolateParticipantPosition(dataset.frames, participantId, sec);
  return {
    isAlive: fallback !== null,
    isDead: false,
    pos: fallback,
    deathSpot: null,
    remainingRespawnSec: 0,
    lastRespawnSec,
  };
}

/** Samples recent alive movement trail without ever drawing a ghost line across death/respawn */
export function sampleParticipantTrail(
  dataset: VisionAnalysisDataset,
  participantId: number,
  currentSec: number,
  windowSec = 24
): Point2D[] {
  const current = resolveParticipantStateAt(dataset, participantId, currentSec);
  if (!current.isAlive || !current.pos) return [];

  const startSec = Math.max(current.lastRespawnSec, currentSec - windowSec);
  if (currentSec - startSec < 2) return [current.pos];

  const steps = 8;
  let pts: Point2D[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = startSec + ((currentSec - startSec) * i) / steps;
    const st = resolveParticipantStateAt(dataset, participantId, t);
    if (!st.isAlive || !st.pos) continue;
    const prev = pts[pts.length - 1];
    if (prev && distance2D(prev, st.pos) > 3800) {
      pts = [st.pos];
    } else {
      pts.push(st.pos);
    }
  }
  return pts;
}

export function resolveTrackPositionAt(
  participantTracks: Record<number, ParticipantTrackPoint[]>,
  deathIntervals: Record<number, ParticipantDeathInterval[]>,
  frames: VisionFrameSnapshot[],
  pid: number,
  sec: number
): Point2D | null {
  const track = participantTracks[pid];
  if (!track || track.length === 0) return interpolateParticipantPosition(frames, pid, sec);

  for (const iv of deathIntervals[pid] ?? []) {
    if (sec >= iv.deathSec && sec < iv.respawnSec) {
      return { x: iv.deathX, y: iv.deathY };
    }
  }

  return interpolateTrackPoint(track, sec) ?? interpolateParticipantPosition(frames, pid, sec);
}

export function dedupeAndExpandTrack(rawPts: ParticipantTrackPoint[]): ParticipantTrackPoint[] {
  const sorted = [...rawPts].sort(
    (a, b) =>
      a.timestampSec - b.timestampSec || TRACK_POINT_PRIORITY[b.kind] - TRACK_POINT_PRIORITY[a.kind]
  );

  const deduped: ParticipantTrackPoint[] = [];
  for (const pt of sorted) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.timestampSec === pt.timestampSec) {
      if (TRACK_POINT_PRIORITY[pt.kind] > TRACK_POINT_PRIORITY[prev.kind]) {
        deduped[deduped.length - 1] = pt;
      }
    } else {
      deduped.push(pt);
    }
  }
  return expandTrackWithNavPaths(deduped);
}
